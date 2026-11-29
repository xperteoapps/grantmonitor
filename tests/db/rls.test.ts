// Testy RLS i grantów (brief F0 §3). Uruchamiane na lokalnym stosie Supabase: `pnpm db:start && pnpm test:db`.
// Przypadki: anon · authenticated bez roli · sdr · verifier · admin · członek org A vs B.
import { beforeAll, describe, expect, it } from 'vitest';
import { anonClient, createUser, serviceClient, sql, uniq, type TestUser } from './helpers';

const svc = serviceClient();
const anon = anonClient();

let noRole: TestUser;
let sdr: TestUser;
let verifier: TestUser;
let admin: TestUser;
let memberA: TestUser;
let memberB: TestUser;
let orgA: string;
let orgB: string;
let visibleCallSlug: string;
let hiddenCallSlug: string;
let docUrl: string;
let leadId: string;

beforeAll(async () => {
  [noRole, sdr, verifier, admin, memberA, memberB] = await Promise.all([
    createUser(),
    createUser(['sdr']),
    createUser(['verifier']),
    createUser(['admin']),
    createUser(),
    createUser(),
  ]);

  visibleCallSlug = uniq('call-visible');
  hiddenCallSlug = uniq('call-hidden');
  const calls = await svc.from('funding_calls').insert([
    { slug: visibleCallSlug, title: 'Nabór testowy widoczny', verification_status: 'ai_extracted' },
    { slug: hiddenCallSlug, title: 'Nabór testowy ukryty', verification_status: 'unverified' },
  ]);
  expect(calls.error).toBeNull();

  docUrl = `https://example.test/${uniq('doc')}.pdf`;
  const doc = await svc
    .from('documents')
    .insert({ url: docUrl, file_type: 'pdf', parsed_text: 'TAJNY TEKST REGULAMINU' });
  expect(doc.error).toBeNull();

  const company = await svc
    .from('companies')
    .insert({ nip: String(Math.floor(1e9 + Math.random() * 8e9)) })
    .select('id')
    .single();
  expect(company.error).toBeNull();
  const lead = await svc
    .from('leads')
    .insert({ company_id: company.data!.id, origin: 'manual', idempotency_key: uniq('idem') })
    .select('id')
    .single();
  expect(lead.error).toBeNull();
  leadId = lead.data!.id;

  const orgs = await svc
    .from('organizations')
    .insert([{ name: uniq('Org A') }, { name: uniq('Org B') }])
    .select('id, name');
  expect(orgs.error).toBeNull();
  orgA = orgs.data![0]!.id;
  orgB = orgs.data![1]!.id;
  const members = await svc.from('organization_members').insert([
    { org_id: orgA, user_id: memberA.id, role: 'owner' },
    { org_id: orgB, user_id: memberB.id, role: 'owner' },
  ]);
  expect(members.error).toBeNull();
  const points = await svc.from('point_transactions').insert([
    { org_id: orgA, delta: 100, reason: 'package_purchase', idempotency_key: uniq('pt') },
    { org_id: orgB, delta: 50, reason: 'package_purchase', idempotency_key: uniq('pt') },
  ]);
  expect(points.error).toBeNull();

  const ct = await svc
    .from('consent_texts')
    .select('id')
    .eq('consent_type', 'marketing_email')
    .limit(1)
    .single();
  const cons = await svc
    .from('consents')
    .insert({
      email: 'rls@example.test',
      consent_type: 'marketing_email',
      consent_text_id: ct.data!.id,
      granted: true,
    });
  expect(cons.error).toBeNull();

  const health = await svc.rpc('pipeline_health_snapshot');
  expect(health.error).toBeNull();
});

describe('schemat: RLS i funkcje', () => {
  it('każda tabela w public ma włączone RLS (kryterium odbioru F0)', async () => {
    const r = await sql<{ n: string }>(
      `select count(*)::text as n from pg_tables where schemaname='public' and not rowsecurity`,
    );
    expect(r.rows[0]!.n).toBe('0');
  });

  it('każda funkcja w public ma ustawiony search_path', async () => {
    const r = await sql<{ proname: string }>(
      `select p.proname from pg_proc p join pg_namespace n on n.oid = p.pronamespace
        where n.nspname = 'public' and p.prokind = 'f'
          and not exists (select 1 from unnest(coalesce(p.proconfig, '{}')) c where c like 'search_path=%')`,
    );
    expect(r.rows.map((x) => x.proname)).toEqual([]);
  });

  it('anon nie ma EXECUTE na żadnej funkcji SECURITY DEFINER', async () => {
    const r = await sql<{ proname: string }>(
      `select p.proname from pg_proc p join pg_namespace n on n.oid = p.pronamespace
        where n.nspname = 'public' and p.prosecdef and has_function_privilege('anon', p.oid, 'execute')`,
    );
    expect(r.rows.map((x) => x.proname)).toEqual([]);
  });

  it('authenticated wykonuje tylko jawnie dopuszczone funkcje SECURITY DEFINER', async () => {
    const r = await sql<{ proname: string }>(
      `select p.proname from pg_proc p join pg_namespace n on n.oid = p.pronamespace
        where n.nspname = 'public' and p.prosecdef and has_function_privilege('authenticated', p.oid, 'execute')
        order by 1`,
    );
    expect(r.rows.map((x) => x.proname)).toEqual(['has_platform_role', 'is_org_member']);
  });

  it('anon/authenticated nie mają TRUNCATE na żadnej tabeli', async () => {
    const r = await sql<{ tablename: string }>(
      `select c.relname as tablename from pg_class c join pg_namespace n on n.oid = c.relnamespace
        where n.nspname = 'public' and c.relkind = 'r'
          and (has_table_privilege('anon', c.oid, 'truncate') or has_table_privilege('authenticated', c.oid, 'truncate'))`,
    );
    expect(r.rows).toEqual([]);
  });
});

describe('anon', () => {
  it('widzi tylko nabory ai_extracted/human_verified', async () => {
    const r = await anon.from('funding_calls').select('slug').in('slug', [visibleCallSlug, hiddenCallSlug]);
    expect(r.error).toBeNull();
    expect(r.data!.map((x) => x.slug)).toEqual([visibleCallSlug]);
  });

  it('nie zapisze naboru', async () => {
    const r = await anon.from('funding_calls').insert({ slug: uniq('x'), title: 'x' });
    expect(r.error?.code).toBe('42501');
  });

  it('czyta metadane dokumentu, ale NIE parsed_text', async () => {
    const meta = await anon.from('documents').select('id, url, title, file_type').eq('url', docUrl);
    expect(meta.error).toBeNull();
    expect(meta.data).toHaveLength(1);
    const text = await anon.from('documents').select('parsed_text').eq('url', docUrl);
    expect(text.error?.code).toBe('42501');
    expect(text.data).toBeNull();
    const star = await anon.from('documents').select('*').eq('url', docUrl);
    expect(star.error?.code).toBe('42501');
  });

  it('nie wykona has_platform_role ani is_org_member', async () => {
    const r1 = await anon.rpc('has_platform_role', { p_role: 'admin' });
    expect(r1.error?.code).toBe('42501');
    const r2 = await anon.rpc('is_org_member', { p_org: orgA });
    expect(r2.error?.code).toBe('42501');
  });

  it('nie wykona RPC serwerowych (kolejki, lista oczekujących, utrzymanie)', async () => {
    for (const [fn, args] of [
      ['queue_send', { p_queue: 'crawl', p_message: {} }],
      ['queue_read', { p_queue: 'crawl', p_vt_seconds: 30, p_qty: 1 }],
      ['queue_lengths', {}],
      ['pipeline_health_snapshot', {}],
      ['waitlist_confirm', { p_token_hash: 'x' }],
    ] as const) {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const r = await anon.rpc(fn as any, args as any);
      expect(r.error?.code, fn).toBe('42501');
    }
  });

  it('nie widzi leadów, zgód, logów, zdrowia pipeline’u', async () => {
    for (const t of [
      'leads',
      'companies',
      'contacts',
      'consents',
      'ai_calls',
      'pipeline_health',
      'sources',
    ] as const) {
      const r = await anon.from(t).select('*').limit(5);
      // brak polityki → 0 wierszy (albo brak uprawnień) — nigdy dane
      expect(r.data ?? [], t).toEqual([]);
    }
  });

  it('nie doda zgody bezpośrednio', async () => {
    const ct = await anon.from('consent_texts').select('id').limit(1).single();
    expect(ct.error).toBeNull();
    const r = await anon
      .from('consents')
      .insert({
        email: 'x@example.test',
        consent_type: 'marketing_email',
        consent_text_id: ct.data!.id,
        granted: true,
      });
    expect(r.error?.code).toBe('42501');
  });
});

describe('authenticated bez roli', () => {
  it('nie widzi leadów, źródeł, zgód ani logów AI', async () => {
    for (const t of [
      'leads',
      'companies',
      'sources',
      'consents',
      'ai_calls',
      'pipeline_health',
      'alert_log',
    ] as const) {
      const r = await noRole.client.from(t).select('*').limit(5);
      expect(r.data ?? [], t).toEqual([]);
    }
  });

  it('nie czyta documents.parsed_text (M1)', async () => {
    const meta = await noRole.client.from('documents').select('id, url').eq('url', docUrl);
    expect(meta.data).toHaveLength(1);
    const text = await noRole.client.from('documents').select('parsed_text').eq('url', docUrl);
    expect(text.error?.code).toBe('42501');
  });

  it('has_platform_role zwraca false', async () => {
    const r = await noRole.client.rpc('has_platform_role', { p_role: 'admin' });
    expect(r.error).toBeNull();
    expect(r.data).toBe(false);
  });

  it('nie nada sobie roli', async () => {
    const r = await noRole.client.from('platform_roles').insert({ user_id: noRole.id, role: 'admin' });
    expect(r.error?.code).toBe('42501');
  });

  it('nie zapisze źródła', async () => {
    const r = await noRole.client
      .from('sources')
      .insert({ name: 'x', url: `https://x.test/${uniq('s')}`, source_kind: 'call_list' });
    expect(r.error?.code).toBe('42501');
  });
});

describe('rola sdr', () => {
  it('widzi leady', async () => {
    const r = await sdr.client.from('leads').select('id').eq('id', leadId);
    expect(r.data).toHaveLength(1);
  });

  it('nie widzi źródeł (verifier) ani zgód (admin)', async () => {
    expect((await sdr.client.from('sources').select('id').limit(1)).data).toEqual([]);
    expect((await sdr.client.from('consents').select('id').limit(1)).data).toEqual([]);
  });
});

describe('rola verifier', () => {
  it('aktualizuje nabór, a trigger zapisuje historię (M2)', async () => {
    const upd = await verifier.client
      .from('funding_calls')
      .update({ closes_at: '2027-01-31', budget_amount: 1_000_000 })
      .eq('slug', visibleCallSlug)
      .select('id');
    expect(upd.error).toBeNull();
    expect(upd.data).toHaveLength(1);
    const ev = await anon
      .from('funding_call_events')
      .select('event_type')
      .eq('call_id', upd.data![0]!.id)
      .order('occurred_at');
    expect(ev.data!.map((e) => e.event_type).sort()).toEqual([
      'budget_changed',
      'created',
      'deadline_changed',
    ]);
  });

  it('nie dopisze zdarzenia ręcznie', async () => {
    const call = await anon.from('funding_calls').select('id').eq('slug', visibleCallSlug).single();
    const r = await verifier.client
      .from('funding_call_events')
      .insert({ call_id: call.data!.id, event_type: 'corrected' });
    expect(r.error?.code).toBe('42501');
  });

  it('czyta pipeline_health, nie widzi leadów', async () => {
    const h = await verifier.client.from('pipeline_health').select('captured_at').limit(1);
    expect(h.data!.length).toBeGreaterThan(0);
    expect((await verifier.client.from('leads').select('id').limit(1)).data).toEqual([]);
  });

  it('zatwierdzenie źródła wymaga approved_by, approved_at i notatki ≥ 10 znaków (lekcja #9)', async () => {
    const r = await verifier.client
      .from('sources')
      .insert({
        name: 'x',
        url: `https://x.test/${uniq('s')}`,
        source_kind: 'call_list',
        scope_approved: true,
      });
    expect(r.error?.code).toBe('23514');
  });

  it('interwał > 720 min jest odrzucany (lekcja #4)', async () => {
    const r = await verifier.client.from('sources').insert({
      name: 'x',
      url: `https://x.test/${uniq('s')}`,
      source_kind: 'call_list',
      check_interval_minutes: 10080,
    });
    expect(r.error?.code).toBe('23514');
  });
});

describe('rola admin', () => {
  it('czyta zgody i logi AI', async () => {
    const c = await admin.client.from('consents').select('id').limit(1);
    expect(c.data!.length).toBeGreaterThan(0);
    const a = await admin.client.from('ai_calls').select('id').limit(1);
    expect(a.error).toBeNull();
  });
});

describe('organizacje: członek A vs B', () => {
  it('członek A widzi tylko swoją organizację i jej transakcje', async () => {
    const o = await memberA.client.from('organizations').select('id').in('id', [orgA, orgB]);
    expect(o.data!.map((x) => x.id)).toEqual([orgA]);
    const p = await memberA.client
      .from('point_transactions')
      .select('org_id, delta')
      .in('org_id', [orgA, orgB]);
    expect(p.data).toEqual([{ org_id: orgA, delta: 100 }]);
  });

  it('członek B nie widzi transakcji A', async () => {
    const p = await memberB.client.from('point_transactions').select('org_id').eq('org_id', orgA);
    expect(p.data).toEqual([]);
  });

  it('członek nie dopisze sobie punktów', async () => {
    const r = await memberA.client
      .from('point_transactions')
      .insert({ org_id: orgA, delta: 1000, reason: 'adjustment', idempotency_key: uniq('pt') });
    expect(r.error?.code).toBe('42501');
  });
});

describe('consents: append-only (M3)', () => {
  it('UPDATE i DELETE są blokowane nawet dla service_role', async () => {
    const u = await svc.from('consents').update({ granted: false }).eq('email', 'rls@example.test');
    expect(u.error?.message).toMatch(/append-only/);
    const d = await svc.from('consents').delete().eq('email', 'rls@example.test');
    expect(d.error?.message).toMatch(/append-only/);
  });

  it('TRUNCATE jest blokowany (także dla superusera)', async () => {
    await expect(sql('truncate public.consents')).rejects.toThrow(/append-only/);
  });

  it('admin nie zmieni zgody', async () => {
    const r = await admin.client
      .from('consents')
      .update({ granted: false })
      .eq('email', 'rls@example.test')
      .select();
    expect(r.error?.code ?? 'no-rows').toMatch(/42501|no-rows/);
    const still = await svc.from('consents').select('granted').eq('email', 'rls@example.test');
    expect(still.data!.every((c) => c.granted)).toBe(true);
  });
});
