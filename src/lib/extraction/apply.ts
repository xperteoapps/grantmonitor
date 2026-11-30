import 'server-only';
import type { SupabaseClient } from '@supabase/supabase-js';
import type { Database } from '@/lib/db/types';
import type { ExtractedCall } from '@/lib/extraction/schema';
import { deriveStatus, slugify, type CallStatus } from '@/lib/extraction/rules';

// Zapis jednego naboru (docs/02, CLAUDE.md §3.8–3.9):
// - dedup: twardy klucz call_number, potem (źródło + tytuł),
// - human_verified lub field_locks → NIE nadpisujemy: call_change_proposals do przeglądu,
// - null z ekstrakcji nie kasuje istniejącej wartości,
// - każde pole z dowodem → field_evidence.

type Db = SupabaseClient<Database>;
type CallRow = Database['public']['Tables']['funding_calls']['Row'];
type CallUpdate = Database['public']['Tables']['funding_calls']['Update'];

export type ApplyCtx = { snapshotId: string; sourceId: string; sourceUrl: string; institutionId: string | null; today: string; promptVersion: string };
export type ApplyResult = { action: 'insert' | 'update' | 'proposal' | 'skip_duplicate'; callId: string; changed: string[]; proposals: number };

const COMPARED: Array<keyof CallUpdate> = [
  'title', 'status', 'selection_mode', 'announced_at', 'opens_at', 'closes_at', 'date_precision', 'budget_amount', 'currency',
  'funding_rate_min', 'funding_rate_max', 'min_project_value', 'max_project_value', 'min_support_amount', 'max_support_amount',
  'own_contribution_min_pct', 'state_aid', 'company_sizes', 'voivodeships', 'summary', 'official_url', 'application_url',
];

function fieldsFrom(call: ExtractedCall, status: CallStatus, ctx: ApplyCtx): CallUpdate {
  return {
    title: call.title,
    status,
    selection_mode: call.selection_mode,
    announced_at: call.announced_at,
    opens_at: call.opens_at,
    closes_at: call.closes_at,
    date_precision: call.date_precision,
    budget_amount: call.budget_amount,
    currency: call.currency,
    funding_rate_min: call.funding_rate_min,
    funding_rate_max: call.funding_rate_max,
    min_project_value: call.min_project_value,
    max_project_value: call.max_project_value,
    min_support_amount: call.min_support_amount,
    max_support_amount: call.max_support_amount,
    own_contribution_min_pct: call.own_contribution_min_pct,
    state_aid: call.state_aid,
    company_sizes: call.company_sizes,
    voivodeships: call.voivodeships,
    summary: call.summary,
    official_url: call.official_url, // adres źródła jako zastępczy — tylko przy insercie (inne źródło ≠ zmiana naboru)
    application_url: call.application_url,
  };
}

const isEmpty = (v: unknown) => v === null || v === undefined || (Array.isArray(v) && v.length === 0) || v === 'unknown';
const same = (a: unknown, b: unknown) => {
  if (Array.isArray(a) || Array.isArray(b)) return JSON.stringify([...((a as unknown[]) ?? [])].sort()) === JSON.stringify([...((b as unknown[]) ?? [])].sort());
  if (typeof a === 'number' || typeof b === 'number') return a !== null && b !== null && Number(a) === Number(b);
  return a === b;
};
const asText = (v: unknown) => (v === null || v === undefined ? null : Array.isArray(v) ? v.join(',') : String(v));

async function findExisting(db: Db, call: ExtractedCall, ctx: ApplyCtx): Promise<CallRow | null> {
  if (call.call_number) {
    const r = await db.from('funding_calls').select('*').eq('call_number', call.call_number).maybeSingle();
    if (r.error) throw new Error(`funding_calls by number: ${r.error.message}`);
    if (r.data) return r.data;
  }
  const r = await db.from('funding_calls').select('*').eq('primary_source_id', ctx.sourceId).ilike('title', call.title.replace(/[%_\\]/g, (c) => `\\${c}`)).limit(1).maybeSingle();
  if (r.error) throw new Error(`funding_calls by title: ${r.error.message}`);
  // bez numeru i z innym terminem → traktujemy jako inny nabór (kolejna edycja)
  if (r.data && !call.call_number && r.data.closes_at && call.closes_at && r.data.closes_at !== call.closes_at) return null;
  return r.data;
}

async function writeEvidence(db: Db, callId: string, call: ExtractedCall, ctx: ApplyCtx) {
  if (!call.evidence.length) return;
  const rec = call as unknown as Record<string, unknown>;
  const r = await db.from('field_evidence').insert(
    call.evidence.map((e) => ({ call_id: callId, field_name: e.field, value_text: asText(rec[e.field]), quote: e.quote, snapshot_id: ctx.snapshotId, url: ctx.sourceUrl })),
  );
  if (r.error) throw new Error(`field_evidence: ${r.error.message}`);
}

async function writeChildren(db: Db, callId: string, call: ExtractedCall, ctx: ApplyCtx, replace: boolean) {
  if (replace) {
    await db.from('call_beneficiary_types').delete().eq('call_id', callId);
    await db.from('call_project_goals').delete().eq('call_id', callId);
  }
  if (call.beneficiary_codes.length) {
    const r = await db.from('call_beneficiary_types').upsert(call.beneficiary_codes.map((c) => ({ call_id: callId, beneficiary_code: c })), { ignoreDuplicates: true });
    if (r.error) throw new Error(`call_beneficiary_types: ${r.error.message}`);
  }
  if (call.goal_codes.length) {
    const r = await db.from('call_project_goals').upsert(call.goal_codes.map((c) => ({ call_id: callId, goal_code: c })), { ignoreDuplicates: true });
    if (r.error) throw new Error(`call_project_goals: ${r.error.message}`);
  }
  if (call.requirements.length) {
    if (replace) await db.from('call_requirements').delete().eq('call_id', callId);
    const r = await db.from('call_requirements').insert(call.requirements.map((q, i) => ({ call_id: callId, kind: q.kind, text: q.text, evidence_quote: q.evidence_quote, sort_order: i })));
    if (r.error) throw new Error(`call_requirements: ${r.error.message}`);
  }
  if (call.evaluation_criteria.length) {
    if (replace) await db.from('call_evaluation_criteria').delete().eq('call_id', callId);
    const r = await db.from('call_evaluation_criteria').insert(call.evaluation_criteria.map((c) => ({ call_id: callId, code: c.code, name: c.name, kind: c.kind, max_points: c.max_points, min_points_required: c.min_points_required })));
    if (r.error) throw new Error(`call_evaluation_criteria: ${r.error.message}`);
  }
  await writeEvidence(db, callId, call, ctx);
}

export async function applyCall(db: Db, call: ExtractedCall, ctx: ApplyCtx, extractionRunId: string | null): Promise<ApplyResult> {
  const status = deriveStatus(call, ctx.today);
  const next = fieldsFrom(call, status, ctx);
  const existing = await findExisting(db, call, ctx);

  if (!existing) {
    const id = crypto.randomUUID();
    const ins = await db
      .from('funding_calls')
      .insert({
        ...next,
        id,
        title: call.title,
        slug: slugify(call.title, id.slice(0, 8)),
        call_number: call.call_number,
        official_url: call.official_url ?? ctx.sourceUrl,
        institution_id: ctx.institutionId,
        primary_source_id: ctx.sourceId,
        verification_status: 'ai_extracted',
        extraction_confidence: Math.round(call.confidence * 100) / 100,
        prompt_version: ctx.promptVersion,
      })
      .select('id')
      .single();
    if (ins.error) {
      // równoległy zapis tego samego numeru → traktujemy jak istniejący
      if (ins.error.code === '23505' && call.call_number) return applyCall(db, call, ctx, extractionRunId);
      throw new Error(`funding_calls insert: ${ins.error.message}`);
    }
    await writeChildren(db, ins.data.id, call, ctx, false);
    return { action: 'insert', callId: ins.data.id, changed: [], proposals: 0 };
  }

  const locks = await db.from('field_locks').select('field_name').eq('call_id', existing.id);
  if (locks.error) throw new Error(`field_locks: ${locks.error.message}`);
  const locked = new Set(locks.data.map((l) => l.field_name));
  const human = existing.verification_status === 'human_verified';
  const cur = existing as unknown as Record<string, unknown>;
  const nxt = next as Record<string, unknown>;

  const update: Record<string, unknown> = {};
  const proposals: Database['public']['Tables']['call_change_proposals']['Insert'][] = [];
  for (const f of COMPARED) {
    const v = nxt[f];
    if (isEmpty(v) || same(cur[f], v)) continue; // null nie kasuje danych
    if (human || locked.has(f)) {
      const quote = call.evidence.find((e) => e.field === f)?.quote ?? null;
      proposals.push({ call_id: existing.id, field_name: f, current_value: asText(cur[f]), proposed_value: asText(v), evidence_quote: quote, extraction_run_id: extractionRunId });
    } else update[f] = v;
  }
  if (!existing.call_number && call.call_number && !human && !locked.has('call_number')) update.call_number = call.call_number;

  let created = 0;
  for (const p of proposals) {
    // ta sama propozycja już czeka → nie dublujemy
    const dup = await db.from('call_change_proposals').select('id').eq('call_id', p.call_id).eq('field_name', p.field_name).eq('status', 'pending').eq('proposed_value', p.proposed_value ?? '').maybeSingle();
    if (dup.data) continue;
    const r = await db.from('call_change_proposals').insert(p);
    if (r.error) throw new Error(`call_change_proposals: ${r.error.message}`);
    created += 1;
  }

  const changed = Object.keys(update);
  if (changed.length) {
    const r = await db
      .from('funding_calls')
      .update({ ...(update as CallUpdate), extraction_confidence: Math.round(call.confidence * 100) / 100, prompt_version: ctx.promptVersion })
      .eq('id', existing.id);
    if (r.error) throw new Error(`funding_calls update: ${r.error.message}`);
  }
  // dane zweryfikowane przez człowieka (beneficjenci, wymagania, kryteria) nie są ruszane — tylko dowody do propozycji
  if (changed.length && !human) await writeChildren(db, existing.id, call, ctx, true);
  else if (created) await writeEvidence(db, existing.id, call, ctx);
  return {
    action: created ? 'proposal' : changed.length ? 'update' : 'skip_duplicate',
    callId: existing.id,
    changed,
    proposals: created,
  };
}
