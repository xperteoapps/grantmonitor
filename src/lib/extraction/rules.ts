import { normalizeCallNumber, parseCallNumber } from '@/lib/calls/call-number';
import { KEY_FIELDS, type ExtractedCall } from '@/lib/extraction/schema';

// Reguły po ekstrakcji (docs/03 §5) — czyste funkcje, testowane w tests/unit/extraction-rules.test.ts.

export type CallStatus = 'planned' | 'announced' | 'open' | 'suspended' | 'closed' | 'results' | 'cancelled' | 'archived';

/** Porównanie cytatu z tekstem źródła po normalizacji (wielkość liter, białe znaki, myślniki, cudzysłowy). */
export function normalizeForQuote(s: string): string {
  return s
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[‐-―−]/g, '-')
    .replace(/[„”"«»'’‘`]/g, '"')
    .replace(/ /g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function quoteFoundIn(quote: string, normalizedSource: string): boolean {
  const q = normalizeForQuote(quote).replace(/^\.{3}|\.{3}$|…/g, '').trim();
  if (q.length < 4) return false;
  if (normalizedSource.includes(q)) return true;
  // cytat z wielokropkiem w środku — każdy fragment ≥ 8 znaków musi wystąpić
  const parts = q.split(/\s*(?:\.\.\.|…)\s*/).filter((p) => p.length >= 8);
  return parts.length > 1 && parts.every((p) => normalizedSource.includes(p));
}

export type CheckedCall = {
  call: ExtractedCall;
  /** pola zerowane, bo nie miały prawdziwego dowodu */
  droppedFields: string[];
  /** cytaty, których nie ma w źródle (halucynacje) */
  invalidQuotes: number;
  errors: string[];
  warnings: string[];
};

/**
 * Walidacja jednego naboru:
 * - dowody: cytat musi występować w tekście źródła; pole kluczowe bez prawdziwego dowodu → null (+ ostrzeżenie),
 * - numer naboru: normalizacja; nieparsowalny → zostaje, ale ostrzeżenie,
 * - błędy twarde → validation_failed: % > 100 (schemat), min > max, opens > closes.
 */
export function checkCall(input: ExtractedCall, sourceText: string): CheckedCall {
  const src = normalizeForQuote(sourceText);
  const call: ExtractedCall = { ...input, evidence: [] };
  const warnings: string[] = [];
  const errors: string[] = [];
  let invalidQuotes = 0;
  for (const ev of input.evidence) {
    if (quoteFoundIn(ev.quote, src)) call.evidence.push(ev);
    else invalidQuotes += 1;
  }
  const evidenced = new Set(call.evidence.map((e) => e.field));
  const droppedFields: string[] = [];
  const rec = call as unknown as Record<string, unknown>;
  for (const f of KEY_FIELDS) {
    const v = rec[f];
    const has = Array.isArray(v) ? v.length > 0 : v !== null && v !== undefined;
    if (has && !evidenced.has(f)) {
      rec[f] = Array.isArray(v) ? [] : null;
      droppedFields.push(f);
    }
  }
  if (droppedFields.length) warnings.push(`pola bez dowodu wyzerowane: ${droppedFields.join(', ')}`);
  if (invalidQuotes) warnings.push(`cytaty nieobecne w źródle: ${invalidQuotes}`);

  if (call.call_number) {
    const parsed = parseCallNumber(call.call_number);
    call.call_number = parsed?.normalized ?? normalizeCallNumber(call.call_number);
    if (!parsed) warnings.push(`numer naboru w nietypowym formacie: ${call.call_number}`);
  }
  if (call.funding_rate_min !== null && call.funding_rate_max !== null && call.funding_rate_min > call.funding_rate_max) {
    errors.push(`funding_rate_min ${call.funding_rate_min} > funding_rate_max ${call.funding_rate_max}`);
  }
  if (call.opens_at && call.closes_at && call.opens_at > call.closes_at) errors.push(`opens_at ${call.opens_at} > closes_at ${call.closes_at}`);
  if (call.min_project_value !== null && call.max_project_value !== null && call.min_project_value > call.max_project_value) {
    errors.push('min_project_value > max_project_value');
  }
  if (call.evidence.length === 0) errors.push('brak jakiegokolwiek dowodu obecnego w źródle');
  return { call, droppedFields, invalidQuotes, errors, warnings };
}

/** Status w bazie z dat (dat ze źródła ufamy bardziej niż podpowiedzi modelu). today = YYYY-MM-DD. */
export function deriveStatus(call: ExtractedCall, today: string): CallStatus {
  if (call.status_hint === 'cancelled' || call.status_hint === 'suspended' || call.status_hint === 'results') return call.status_hint;
  if (call.closes_at && call.closes_at < today) return 'closed';
  if (call.opens_at && call.opens_at > today) return call.status_hint === 'planned' ? 'planned' : 'announced';
  if (call.opens_at && call.opens_at <= today && (!call.closes_at || call.closes_at >= today)) return 'open';
  if (call.selection_mode === 'continuous' && call.status_hint !== 'closed') return 'open';
  return call.status_hint;
}

export type CallAction = 'insert_candidate' | 'skip_general' | 'skip_expired';

/**
 * docs/03 §5: general_info bez terminu → skip_general; zamknięty > 90 dni przed dziś przy pierwszym wykryciu → skip_expired
 * (historia nie zaśmieca kolejki weryfikacji; ciągłe zostają).
 */
export function decideAction(pageType: string, call: ExtractedCall, today: string): CallAction {
  if (pageType === 'general_info' && !call.closes_at && !call.opens_at && !call.call_number) return 'skip_general';
  if (call.selection_mode !== 'continuous' && call.closes_at) {
    const cutoff = new Date(Date.parse(`${today}T00:00:00Z`) - 90 * 86400000).toISOString().slice(0, 10);
    if (call.closes_at < cutoff) return 'skip_expired';
  }
  return 'insert_candidate';
}

export function slugify(title: string, suffix: string): string {
  const base = title
    .normalize('NFKD')
    .replace(/ł/g, 'l')
    .replace(/Ł/g, 'L')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80)
    .replace(/-+$/g, '');
  return `${base || 'nabor'}-${suffix}`;
}
