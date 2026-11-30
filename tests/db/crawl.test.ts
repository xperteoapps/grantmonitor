import { beforeEach, describe, expect, it } from 'vitest';
import type { AlertInput, AlertResult } from '@/lib/alerts';
import { __resetCrawlState } from '@/lib/crawl/fetch';
import { crawlSource, FAILURES_TO_ATTENTION } from '@/lib/crawl/crawl-source';
import { createUser, serviceClient, sql, uniq } from './helpers';

const db = serviceClient();
const lookup = async () => [{ address: '93.184.216.34', family: 4 }];

function page(deadline: string, extra = '') {
  return `<html><head><title>Nabory</title></head><body><nav>menu</nav><main>
    <h2>Nabór FENG.01.01-IP.02-001/26</h2><p>Termin składania wniosków: do ${deadline}</p>
    <a href="/pliki/regulamin.pdf">Regulamin</a>${extra}
    <p>Wygenerowano: ${Math.random()}</p></main></body></html>`;
}

let body = page('28.02.2027');
let status = 200;
const fetchImpl = (async (input: string | URL | Request) => {
  const url = String(input);
  if (url.endsWith('/robots.txt')) return new Response('', { status: 404 });
  if (status !== 200) return new Response('err', { status });
  return new Response(body, { headers: { 'content-type': 'text/html; charset=utf-8' } });
}) as typeof fetch;

const alerts: AlertInput[] = [];
const stored: string[] = [];
const deps = {
  db,
  fetch: { fetchImpl, lookup, sleep: async () => {}, now: () => 0 },
  storeRaw: async (path: string) => (stored.push(path), null),
  alert: async (a: AlertInput): Promise<AlertResult> => (alerts.push(a), { sent: true } as AlertResult),
};

async function newSource(approved = true) {
  const admin = await createUser(['admin']);
  const host = `${uniq('src')}.example.gov.pl`;
  const ins = await db
    .from('sources')
    .insert({
      name: `Test ${host}`,
      url: `https://${host}/nabory`,
      source_kind: 'call_list',
      status: approved ? 'active' : 'draft',
      scope_approved: approved,
      ...(approved ? { approved_by: admin.id, approved_at: new Date().toISOString(), approval_note: 'test: lista naborów' } : {}),
    })
    .select('id')
    .single();
  if (ins.error) throw ins.error;
  return ins.data.id;
}

beforeEach(async () => {
  __resetCrawlState();
  body = page('28.02.2027');
  status = 200;
  alerts.length = 0;
  stored.length = 0;
  await sql(`select pgmq.purge_queue('extract'), pgmq.purge_queue('parse_doc'), pgmq.purge_queue('crawl')`);
});

describe('crawlSource', () => {
  it('pomija źródło niezatwierdzone', async () => {
    const id = await newSource(false);
    expect(await crawlSource(deps, id)).toEqual({ kind: 'skipped', reason: 'not_active_or_not_approved' });
  });

  it('changed → snapshot + dokument + kolejki; drugi crawl bez zmian → unchanged; zmiana terminu → nowy snapshot', async () => {
    const id = await newSource();
    const first = await crawlSource(deps, id);
    expect(first).toMatchObject({ kind: 'changed', newDocuments: 1 });
    expect(stored).toHaveLength(1);

    const q1 = await sql<{ q: string; n: string }>(
      `select 'extract' q, count(*)::text n from pgmq.q_extract union all select 'parse_doc', count(*)::text from pgmq.q_parse_doc`,
    );
    expect(Object.fromEntries(q1.rows.map((r) => [r.q, Number(r.n)]))).toEqual({ extract: 1, parse_doc: 1 });

    const snap = await sql<{ extracted_text: string }>(`select extracted_text from public.source_snapshots where source_id = $1`, [id]);
    expect(snap.rows[0]!.extracted_text).toContain('28.02.2027');
    expect(snap.rows[0]!.extracted_text).not.toContain('menu');

    // volatile linia „Wygenerowano” zmienia się przy każdym fetchu — hash nie
    __resetCrawlState();
    expect(await crawlSource(deps, id)).toMatchObject({ kind: 'unchanged' });

    __resetCrawlState();
    body = page('31.03.2027');
    expect(await crawlSource(deps, id)).toMatchObject({ kind: 'changed', newDocuments: 0 });

    const r = await sql<{ snaps: string; runs: string; changed: string; docs: string }>(
      `select (select count(*) from public.source_snapshots where source_id = $1)::text snaps,
              (select count(*) from public.source_runs where source_id = $1)::text runs,
              (select count(*) from public.source_runs where source_id = $1 and changed)::text changed,
              (select count(*) from public.documents where source_id = $1)::text docs`,
      [id],
    );
    expect(r.rows[0]).toEqual({ snaps: '2', runs: '3', changed: '2', docs: '1' });
  });

  it(`błąd HTTP zapisany w source_runs; po ${FAILURES_TO_ATTENTION} z rzędu → needs_attention + alert`, async () => {
    const id = await newSource();
    status = 503;
    let last;
    for (let i = 0; i < FAILURES_TO_ATTENTION; i++) {
      __resetCrawlState();
      last = await crawlSource(deps, id);
    }
    expect(last).toMatchObject({ kind: 'failed', failures: FAILURES_TO_ATTENTION });
    const s = await sql<{ status: string; consecutive_failures: number }>(
      `select status::text, consecutive_failures from public.sources where id = $1`,
      [id],
    );
    expect(s.rows[0]).toEqual({ status: 'needs_attention', consecutive_failures: FAILURES_TO_ATTENTION });
    const runs = await sql<{ error_code: string; http_status: number }>(
      `select error_code, http_status from public.source_runs where source_id = $1 order by started_at desc limit 1`,
      [id],
    );
    expect(runs.rows[0]).toEqual({ error_code: 'http', http_status: 503 });
    expect(alerts.map((a) => a.key)).toEqual([`source-needs-attention-${id}`]);

    // sukces zeruje licznik (status needs_attention zostaje — przywraca człowiek)
    status = 200;
    await sql(`update public.sources set status = 'active' where id = $1`, [id]);
    __resetCrawlState();
    expect(await crawlSource(deps, id)).toMatchObject({ kind: 'changed' });
    const after = await sql<{ consecutive_failures: number }>(`select consecutive_failures from public.sources where id = $1`, [id]);
    expect(after.rows[0]!.consecutive_failures).toBe(0);
  });
});

describe('enqueue_due_sources', () => {
  it('kolejkuje tylko aktywne + zatwierdzone + należne i przesuwa next_check_at', async () => {
    const due = await newSource();
    const draft = await newSource(false);
    await sql(`update public.sources set next_check_at = now() + interval '1 day' where scope_approved and id <> $1`, [due]);
    await sql(`update public.sources set next_check_at = now() - interval '1 minute' where id in ($1, $2)`, [due, draft]);
    const r = await db.rpc('enqueue_due_sources', { p_limit: 50 });
    expect(r.error).toBeNull();
    expect(r.data).toBe(1);
    const msgs = await sql<{ source_id: string }>(`select message->>'source_id' source_id from pgmq.q_crawl`);
    expect(msgs.rows.map((m) => m.source_id)).toEqual([due]);
    const next = await sql<{ later: boolean }>(`select next_check_at > now() + interval '5 hours' later from public.sources where id = $1`, [due]);
    expect(next.rows[0]!.later).toBe(true);
    expect((await db.rpc('enqueue_due_sources', { p_limit: 50 })).data).toBe(0);
  });

  it('anon/authenticated nie mogą wywołać', async () => {
    const r = await sql<{ anon: boolean; auth: boolean }>(
      `select has_function_privilege('anon', 'public.enqueue_due_sources(int)', 'execute') anon,
              has_function_privilege('authenticated', 'public.enqueue_due_sources(int)', 'execute') auth`,
    );
    expect(r.rows[0]).toEqual({ anon: false, auth: false });
  });
});
