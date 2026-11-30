import 'server-only';
import type { SupabaseClient } from '@supabase/supabase-js';
import type { Database } from '@/lib/db/types';
import { AiBudgetExceededError, AiCallError, type AiDeps } from '@/lib/ai/client';
import { applyCall } from '@/lib/extraction/apply';
import { documentsBlock, signalWindow, type DocPart } from '@/lib/extraction/context';
import { extractCalls, InvalidModelOutputError, triagePage } from '@/lib/extraction/llm';
import { checkCall, decideAction } from '@/lib/extraction/rules';
import { PROMPT_VERSION, type ScheduleEntry } from '@/lib/extraction/schema';
import { guessDocRole } from '@/lib/docs/role';

// Worker extract (docs/03 §5): snapshot → triage (Haiku) → ekstrakcja (Sonnet) → walidacja → reguły → zapis.
// Każdy wynik = wiersz extraction_runs (audyt + metryka błędów > 20%/h → alert z pipeline_health).

type Db = SupabaseClient<Database>;
type RunInsert = Database['public']['Tables']['extraction_runs']['Insert'];

export type ExtractDeps = {
  db: Db;
  ai: AiDeps;
  models: { fast: string; extraction: string };
  today?: () => string;
};

export type ExtractOutcome =
  | { kind: 'already_done' }
  | { kind: 'not_found' }
  | { kind: 'skipped'; reason: string }
  | { kind: 'done'; inserted: number; updated: number; proposals: number; skipped: number; failed: number; scheduleEntries: number }
  | { kind: 'invalid'; error: string }
  | { kind: 'retry'; error: string };

async function run(db: Db, row: RunInsert): Promise<string | null> {
  const r = await db.from('extraction_runs').insert(row).select('id').single();
  if (r.error) {
    console.error('[extract] extraction_runs insert failed', r.error.code, r.error.message);
    return null;
  }
  return r.data.id;
}

async function relevantDocuments(db: Db, sourceId: string, since: string): Promise<DocPart[]> {
  const docs = await db
    .from('documents')
    .select('id, title, url')
    .eq('source_id', sourceId)
    .eq('parse_status', 'done')
    .gte('last_seen_at', since)
    .order('first_seen_at', { ascending: false })
    .limit(8);
  if (docs.error || !docs.data.length) return [];
  const order = ['announcement', 'rules', 'criteria', 'schedule'];
  const withRole = docs.data
    .map((d) => ({ ...d, role: guessDocRole(d.title ?? d.url) }))
    .sort((a, b) => (order.indexOf(a.role) + 99) % 99 - (order.indexOf(b.role) + 99) % 99)
    .slice(0, 5);
  const parts: DocPart[] = [];
  for (const d of withRole) {
    const ch = await db.from('document_chunks').select('content, page_from, page_to').eq('document_id', d.id).order('chunk_index').limit(2);
    for (const c of ch.data ?? []) parts.push({ title: d.title ?? d.url, role: d.role, pageFrom: c.page_from, pageTo: c.page_to, content: c.content });
  }
  return parts;
}

async function writeSchedule(db: Db, sourceId: string, entries: ScheduleEntry[]): Promise<number> {
  if (!entries.length) return 0;
  // nowa wersja harmonogramu zastępuje poprzednie pozycje tego źródła (historia zostaje: is_current=false)
  const off = await db.from('call_schedule_entries').update({ is_current: false }).eq('source_id', sourceId).eq('is_current', true);
  if (off.error) throw new Error(`call_schedule_entries off: ${off.error.message}`);
  const r = await db.from('call_schedule_entries').insert(
    entries.map((e) => ({
      source_id: sourceId,
      measure_code: e.measure_code,
      title: e.title,
      beneficiary_text: e.beneficiary_text,
      planned_opens_at: e.planned_opens_at,
      planned_closes_at: e.planned_closes_at,
      date_precision: e.date_precision,
      budget_amount: e.budget_amount,
      schedule_version_date: e.schedule_version_date,
      is_current: true,
      raw_row: e,
    })),
  );
  if (r.error) throw new Error(`call_schedule_entries insert: ${r.error.message}`);
  return entries.length;
}

export async function extractSnapshot(deps: ExtractDeps, snapshotId: string): Promise<ExtractOutcome> {
  const { db } = deps;
  const today = (deps.today ?? (() => new Date().toISOString().slice(0, 10)))();

  const done = await db.from('extraction_runs').select('id').eq('snapshot_id', snapshotId).eq('prompt_version', PROMPT_VERSION).in('status', ['ok', 'skipped']).limit(1);
  if (done.data?.length) return { kind: 'already_done' };

  const snap = await db.from('source_snapshots').select('id, source_id, url, captured_at, extracted_text').eq('id', snapshotId).maybeSingle();
  if (snap.error) throw new Error(`source_snapshots: ${snap.error.message}`);
  if (!snap.data) return { kind: 'not_found' };
  const src = await db.from('sources').select('id, name, url, source_kind, institution_id').eq('id', snap.data.source_id).single();
  if (src.error) throw new Error(`sources: ${src.error.message}`);
  const text = snap.data.extracted_text ?? '';
  const label = `${src.data.name} (${src.data.url}), typ źródła: ${src.data.source_kind}`;

  if (src.data.source_kind === 'control_aggregator') {
    await run(db, { snapshot_id: snapshotId, prompt_version: PROMPT_VERSION, status: 'skipped', action: 'skip_general', validation_errors: ['lista kontrolna — nie tworzy naborów (docs/10)'] });
    return { kind: 'skipped', reason: 'control_aggregator' };
  }

  try {
    const window = signalWindow(text);
    const t = await triagePage(deps.ai, deps.models.fast, { sourceLabel: label, text: window, refId: snapshotId });
    if (!t.triage.needs_extraction && (t.triage.page_type === 'irrelevant' || t.triage.page_type === 'general_info')) {
      await run(db, {
        snapshot_id: snapshotId,
        ai_call_id: t.aiCallId,
        prompt_version: PROMPT_VERSION,
        status: 'skipped',
        action: 'skip_general',
        result: { triage: t.triage },
      });
      return { kind: 'skipped', reason: `triage: ${t.triage.page_type}` };
    }

    const since = new Date(Date.parse(snap.data.captured_at) - 86400000).toISOString();
    const docs = documentsBlock(await relevantDocuments(db, src.data.id, since));
    const userPrompt = [
      `Dzisiejsza data: ${today}`,
      `Źródło: ${label}`,
      '',
      '=== TEKST STRONY (okno wokół sygnałów naboru) ===',
      window,
      '',
      '=== DOKUMENTY ===',
      docs || '(brak)',
    ].join('\n');

    const { extraction, aiCallId } = await extractCalls(deps.ai, deps.models.extraction, { userPrompt, refId: snapshotId });
    const sourceForQuotes = `${window}\n${docs}`;
    const ctx = { snapshotId, sourceId: src.data.id, sourceUrl: snap.data.url, institutionId: src.data.institution_id, today, promptVersion: PROMPT_VERSION };
    const out = { inserted: 0, updated: 0, proposals: 0, skipped: 0, failed: 0, scheduleEntries: 0 };

    for (const c of extraction.calls) {
      const checked = checkCall(c, sourceForQuotes);
      if (checked.errors.length) {
        out.failed += 1;
        await run(db, { snapshot_id: snapshotId, ai_call_id: aiCallId, prompt_version: PROMPT_VERSION, status: 'validation_failed', validation_errors: [...checked.errors, ...checked.warnings], result: c });
        continue;
      }
      const action = decideAction(extraction.page_type, checked.call, today);
      if (action !== 'insert_candidate') {
        out.skipped += 1;
        await run(db, { snapshot_id: snapshotId, ai_call_id: aiCallId, prompt_version: PROMPT_VERSION, status: 'ok', action, validation_errors: checked.warnings, result: checked.call });
        continue;
      }
      const runId = crypto.randomUUID();
      const applied = await applyCall(db, checked.call, ctx, runId);
      out.inserted += applied.action === 'insert' ? 1 : 0;
      out.updated += applied.action === 'update' ? 1 : 0;
      out.proposals += applied.proposals;
      out.skipped += applied.action === 'skip_duplicate' ? 1 : 0;
      await run(db, {
        id: runId,
        snapshot_id: snapshotId,
        ai_call_id: aiCallId,
        prompt_version: PROMPT_VERSION,
        status: 'ok',
        action: applied.action,
        call_id: applied.callId,
        validation_errors: checked.warnings.length ? checked.warnings : null,
        result: checked.call,
      });
    }

    out.scheduleEntries = await writeSchedule(db, src.data.id, extraction.schedule_entries);
    if (out.scheduleEntries || !extraction.calls.length) {
      await run(db, {
        snapshot_id: snapshotId,
        ai_call_id: aiCallId,
        prompt_version: PROMPT_VERSION,
        status: 'ok',
        action: out.scheduleEntries ? 'schedule_entries' : 'skip_general',
        result: { page_type: extraction.page_type, schedule_entries: out.scheduleEntries },
      });
    }
    return { kind: 'done', ...out };
  } catch (e) {
    if (e instanceof InvalidModelOutputError) {
      await run(db, { snapshot_id: snapshotId, ai_call_id: e.aiCallId, prompt_version: PROMPT_VERSION, status: e.kind, validation_errors: [e.message.slice(0, 2000)], result: (e.raw ?? null) as never });
      return { kind: 'invalid', error: e.message };
    }
    if (e instanceof AiCallError || e instanceof AiBudgetExceededError) {
      // błąd providera / budżet — alert już wysłany w callClaude; wiadomość wraca do kolejki (reextract odtworzy resztę)
      await run(db, { snapshot_id: snapshotId, prompt_version: PROMPT_VERSION, status: 'provider_error', validation_errors: [e.message.slice(0, 2000)] });
      return { kind: 'retry', error: e.message };
    }
    throw e;
  }
}
