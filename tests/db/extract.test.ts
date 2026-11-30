// Ekstrakcja na prawdziwej bazie z atrapą Claude (bez kosztów): insert, dedup, ręczna korekta → propozycja,
// triage odsiewa, niepoprawny wynik → validation_failed, harmonogram.
import type Anthropic from '@anthropic-ai/sdk';
import { beforeEach, describe, expect, it } from 'vitest';
import type { AiDeps, MessagesApi } from '@/lib/ai/client';
import type { AlertInput, AlertResult } from '@/lib/alerts';
import { extractSnapshot } from '@/lib/extraction/extract-snapshot';
import { serviceClient, sql, uniq } from './helpers';

const db = serviceClient();
const TODAY = '2026-11-30';

function toolMsg(name: string, input: unknown): Anthropic.Message {
  return {
    id: 'msg_t',
    type: 'message',
    role: 'assistant',
    model: 'claude-sonnet-5-5',
    content: [{ type: 'tool_use', id: 'tu_1', name, input }],
    stop_reason: 'tool_use',
    stop_sequence: null,
    usage: { input_tokens: 2000, output_tokens: 500, cache_read_input_tokens: 0, cache_creation_input_tokens: 0 },
  } as unknown as Anthropic.Message;
}

let script: Array<{ name: string; input: unknown }> = [];
const calls: string[] = [];
const ai: AiDeps = {
  messages: {
    create: (async (p: Anthropic.MessageCreateParamsNonStreaming) => {
      calls.push(p.model);
      const next = script.shift();
      if (!next) throw new Error('atrapa: brak odpowiedzi');
      return toolMsg(next.name, next.input);
    }) as MessagesApi['create'],
  },
  db,
  alert: async (_a: AlertInput): Promise<AlertResult> => ({ sent: true }) as AlertResult,
  dailyBudgetUsd: 1000,
  sleep: async () => {},
};
const deps = { db, ai, models: { fast: 'claude-haiku-5-5', extraction: 'claude-sonnet-5-5' }, today: () => TODAY };

const NR = () => `FENG.01.01-IP.02-${String(Math.floor(Math.random() * 9000) + 1000)}/27`;
const page = (nr: string, closes = '30 kwietnia 2027 r.') =>
  `Ogłoszenie o naborze nr ${nr}. Termin składania wniosków: od 2 marca 2027 r. do ${closes} Alokacja: 500 000 000 zł. Nabór dla MŚP.`;

const callJson = (nr: string, closes = '2027-04-30', closesQuote = 'do 30 kwietnia 2027 r.') => ({
  title: 'Ścieżka SMART — moduł B+R',
  call_number: nr,
  status_hint: 'announced',
  selection_mode: 'competitive',
  date_precision: 'exact',
  opens_at: '2027-03-02',
  closes_at: closes,
  budget_amount: 500000000,
  beneficiary_codes: ['mikro', 'male', 'srednie'],
  company_sizes: ['micro', 'small', 'medium'],
  goal_codes: ['br'],
  evidence: [
    { field: 'call_number', quote: `nr ${nr}`, source_ref: 'snapshot' },
    { field: 'opens_at', quote: 'od 2 marca 2027 r.', source_ref: 'snapshot' },
    { field: 'closes_at', quote: closesQuote, source_ref: 'snapshot' },
    { field: 'budget_amount', quote: 'Alokacja: 500 000 000 zł', source_ref: 'snapshot' },
    { field: 'beneficiary_codes', quote: 'Nabór dla MŚP', source_ref: 'snapshot' },
    { field: 'company_sizes', quote: 'Nabór dla MŚP', source_ref: 'snapshot' },
  ],
  confidence: 0.9,
});

async function snapshot(text: string, kind = 'call_list') {
  const host = `${uniq('s')}.example.gov.pl`;
  const s = await db.from('sources').insert({ name: `Źródło ${host}`, url: `https://${host}/nabory`, source_kind: kind as never }).select('id').single();
  if (s.error) throw s.error;
  const sn = await db
    .from('source_snapshots')
    .insert({ source_id: s.data.id, url: `https://${host}/nabory`, content_hash: uniq('h'), extracted_text: text })
    .select('id')
    .single();
  if (sn.error) throw sn.error;
  return { sourceId: s.data.id, snapshotId: sn.data.id };
}

const triage = (page_type = 'call_list', needs = true) => ({ name: 'classify_page', input: { page_type, needs_extraction: needs, reason: 'test' } });

beforeEach(() => {
  script = [];
  calls.length = 0;
});

describe('extractSnapshot', () => {
  it('nowy nabór: insert + dowody + beneficjenci + extraction_runs; ten sam snapshot drugi raz → already_done', async () => {
    const nr = NR();
    const { snapshotId } = await snapshot(page(nr));
    script = [triage(), { name: 'record_extraction', input: { page_type: 'call_list', calls: [callJson(nr)], schedule_entries: [] } }];
    expect(await extractSnapshot(deps, snapshotId)).toMatchObject({ kind: 'done', inserted: 1, failed: 0 });
    expect(calls).toEqual(['claude-haiku-5-5', 'claude-sonnet-5-5']);

    const c = await sql<{ status: string; closes_at: string; verification_status: string; ev: string; ben: string }>(
      `select c.status::text, c.closes_at::text, c.verification_status::text,
              (select count(*) from public.field_evidence e where e.call_id = c.id)::text ev,
              (select string_agg(beneficiary_code, ',' order by beneficiary_code) from public.call_beneficiary_types b where b.call_id = c.id) ben
         from public.funding_calls c where c.call_number = $1`,
      [nr],
    );
    expect(c.rows[0]).toEqual({ status: 'announced', closes_at: '2027-04-30', verification_status: 'ai_extracted', ev: '6', ben: 'male,mikro,srednie' });
    const runs = await sql<{ status: string; action: string }>(`select status, action from public.extraction_runs where snapshot_id = $1`, [snapshotId]);
    expect(runs.rows).toEqual([{ status: 'ok', action: 'insert' }]);

    expect(await extractSnapshot(deps, snapshotId)).toEqual({ kind: 'already_done' });
    expect(calls).toHaveLength(2); // bez drugiego kosztu
  });

  it('zmiana terminu na naborze zweryfikowanym przez człowieka → propozycja, bez nadpisania (§3.9)', async () => {
    const nr = NR();
    const first = await snapshot(page(nr));
    script = [triage(), { name: 'record_extraction', input: { page_type: 'call_list', calls: [callJson(nr)], schedule_entries: [] } }];
    await extractSnapshot(deps, first.snapshotId);
    await sql(`update public.funding_calls set verification_status = 'human_verified' where call_number = $1`, [nr]);

    const second = await snapshot(page(nr, '31 maja 2027 r.'));
    script = [triage(), { name: 'record_extraction', input: { page_type: 'call_list', calls: [callJson(nr, '2027-05-31', 'do 31 maja 2027 r.')], schedule_entries: [] } }];
    expect(await extractSnapshot(deps, second.snapshotId)).toMatchObject({ kind: 'done', inserted: 0, updated: 0, proposals: 1 });

    const r = await sql<{ closes_at: string; field_name: string; current_value: string; proposed_value: string; evidence_quote: string }>(
      `select c.closes_at::text, p.field_name, p.current_value, p.proposed_value, p.evidence_quote
         from public.funding_calls c join public.call_change_proposals p on p.call_id = c.id where c.call_number = $1`,
      [nr],
    );
    expect(r.rows).toEqual([{ closes_at: '2027-04-30', field_name: 'closes_at', current_value: '2027-04-30', proposed_value: '2027-05-31', evidence_quote: 'do 31 maja 2027 r.' }]);
  });

  it('bez weryfikacji człowieka zmiana terminu aktualizuje nabór; null nie kasuje istniejących danych', async () => {
    const nr = NR();
    const a = await snapshot(page(nr));
    script = [triage(), { name: 'record_extraction', input: { page_type: 'call_list', calls: [callJson(nr)], schedule_entries: [] } }];
    await extractSnapshot(deps, a.snapshotId);
    const b = await snapshot(page(nr, '31 maja 2027 r.'));
    const changed = { ...callJson(nr, '2027-05-31', 'do 31 maja 2027 r.'), budget_amount: null };
    changed.evidence = changed.evidence.filter((e) => e.field !== 'budget_amount');
    script = [triage(), { name: 'record_extraction', input: { page_type: 'call_list', calls: [changed], schedule_entries: [] } }];
    expect(await extractSnapshot(deps, b.snapshotId)).toMatchObject({ kind: 'done', updated: 1 });
    const r = await sql<{ closes_at: string; budget_amount: string }>(`select closes_at::text, budget_amount::text from public.funding_calls where call_number = $1`, [nr]);
    expect(r.rows[0]).toEqual({ closes_at: '2027-05-31', budget_amount: '500000000.00' });
  });

  it('triage: strona bez naboru → skipped bez drogiej ekstrakcji', async () => {
    const { snapshotId } = await snapshot('Aktualności: konferencja o funduszach europejskich w Lublinie.');
    script = [triage('general_info', false)];
    expect(await extractSnapshot(deps, snapshotId)).toEqual({ kind: 'skipped', reason: 'triage: general_info' });
    expect(calls).toEqual(['claude-haiku-5-5']);
  });

  it('niepoprawny wynik modelu → validation_failed z listą błędów, nic nie zapisane', async () => {
    const nr = NR();
    const { snapshotId } = await snapshot(page(nr));
    script = [triage(), { name: 'record_extraction', input: { page_type: 'call_list', calls: [{ ...callJson(nr), budget_amount: '500 mln zł' }], schedule_entries: [] } }];
    expect(await extractSnapshot(deps, snapshotId)).toMatchObject({ kind: 'invalid' });
    const r = await sql<{ status: string; errs: string }>(`select status, array_to_string(validation_errors, ';') errs from public.extraction_runs where snapshot_id = $1`, [snapshotId]);
    expect(r.rows[0]!.status).toBe('validation_failed');
    expect(r.rows[0]!.errs).toContain('budget_amount');
    expect((await sql(`select 1 from public.funding_calls where call_number = $1`, [nr])).rowCount).toBe(0);
  });

  it('harmonogram: pozycje w call_schedule_entries, nowa wersja wyłącza poprzednią', async () => {
    const { snapshotId, sourceId } = await snapshot('Harmonogram naborów FENG 2027: SMART II kwartał 2027, alokacja 300 mln zł', 'schedule_page');
    const entry = (t: string) => ({ title: t, measure_code: 'FENG.01.01', planned_opens_at: '2027-04-01', date_precision: 'quarter', budget_amount: 300000000, schedule_version_date: '2026-11-09' });
    script = [triage('schedule'), { name: 'record_extraction', input: { page_type: 'schedule', calls: [], schedule_entries: [entry('SMART'), entry('STEP')] } }];
    expect(await extractSnapshot(deps, snapshotId)).toMatchObject({ kind: 'done', scheduleEntries: 2 });
    const s2 = await db.from('source_snapshots').insert({ source_id: sourceId, url: 'https://x', content_hash: uniq('h'), extracted_text: 'Harmonogram v2 SMART' }).select('id').single();
    script = [triage('schedule'), { name: 'record_extraction', input: { page_type: 'schedule', calls: [], schedule_entries: [entry('SMART v2')] } }];
    await extractSnapshot(deps, s2.data!.id);
    const r = await sql<{ title: string; is_current: boolean }>(`select title, is_current from public.call_schedule_entries where source_id = $1 order by created_at, title`, [sourceId]);
    expect(r.rows).toEqual([
      { title: 'SMART', is_current: false },
      { title: 'STEP', is_current: false },
      { title: 'SMART v2', is_current: true },
    ]);
  });
});
