import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { signalWindow, documentsBlock } from '@/lib/extraction/context';
import { EXTRACTION_SYSTEM_V1, TRIAGE_SYSTEM_V1 } from '@/lib/extraction/prompts';
import { checkCall, decideAction, deriveStatus, quoteFoundIn, normalizeForQuote, slugify } from '@/lib/extraction/rules';
import { CallSchema, ExtractionSchema, BENEFICIARY_CODES, GOAL_CODES, PAGE_TYPES } from '@/lib/extraction/schema';

const SRC = `Ogłoszenie o naborze nr FENG.01.01-IP.02-001/27. Termin składania wniosków: od 2 marca 2027 r. do 30 kwietnia 2027 r.
Alokacja: 500 000 000 zł. Wsparcie dla MŚP — poziom dofinansowania do 70% kosztów kwalifikowalnych.`;

const base = () =>
  CallSchema.parse({
    title: 'Ścieżka SMART — nabór dla MŚP',
    call_number: 'feng.01.01-ip.02-001/27',
    status_hint: 'announced',
    date_precision: 'exact',
    opens_at: '2027-03-02',
    closes_at: '2027-04-30',
    budget_amount: 500000000,
    funding_rate_max: 70,
    beneficiary_codes: ['mikro', 'male', 'srednie'],
    evidence: [
      { field: 'call_number', quote: 'nr FENG.01.01-IP.02-001/27', source_ref: 'snapshot' },
      { field: 'closes_at', quote: 'do 30 kwietnia 2027 r.', source_ref: 'snapshot' },
      { field: 'opens_at', quote: 'od 2 marca 2027 r.', source_ref: 'snapshot' },
      { field: 'budget_amount', quote: 'Alokacja: 500 000 000 zł', source_ref: 'snapshot' },
      { field: 'funding_rate_max', quote: 'dofinansowania do 70% kosztów — TEGO NIE MA W ŹRÓDLE', source_ref: 'snapshot' },
      { field: 'beneficiary_codes', quote: 'Wsparcie dla MŚP', source_ref: 'snapshot' },
    ],
  });

describe('checkCall — dowody muszą być w źródle', () => {
  it('pole kluczowe ze zmyślonym cytatem → wyzerowane; numer znormalizowany', () => {
    const r = checkCall(base(), SRC);
    expect(r.errors).toEqual([]);
    expect(r.invalidQuotes).toBe(1);
    expect(r.droppedFields).toEqual(['funding_rate_max']);
    expect(r.call.funding_rate_max).toBeNull();
    expect(r.call.call_number).toBe('FENG.01.01-IP.02-001/27');
    expect(r.call.budget_amount).toBe(500000000);
  });
  it('błędy twarde: opens > closes (oba z dowodem); brak żadnego prawdziwego dowodu', () => {
    const swapped = { ...base(), opens_at: '2027-04-30', closes_at: '2027-03-02' };
    expect(checkCall(swapped, SRC).errors).toEqual(['opens_at 2027-04-30 > closes_at 2027-03-02']);
    const noEvidence = { ...base(), evidence: [{ field: 'title', quote: 'zmyślony cytat', source_ref: 'x' }] };
    expect(checkCall(noEvidence, SRC).errors).toEqual(['brak jakiegokolwiek dowodu obecnego w źródle']);
  });
  it('normalizacja cytatu: cudzysłowy, myślniki, spacje, wielkość liter, wielokropek', () => {
    const src = normalizeForQuote('Termin  składania „wniosków” – do 30.04.2027 r., godz. 16:00');
    expect(quoteFoundIn('termin składania "wniosków" - do 30.04.2027', src)).toBe(true);
    expect(quoteFoundIn('Termin składania … do 30.04.2027 r.', src)).toBe(true);
    expect(quoteFoundIn('do 31.04.2027', src)).toBe(false);
  });
});

describe('status, akcje, slug', () => {
  const today = '2026-11-30';
  it('status z dat ma pierwszeństwo przed podpowiedzią modelu', () => {
    expect(deriveStatus({ ...base(), status_hint: 'open', opens_at: '2027-03-02' }, today)).toBe('announced');
    expect(deriveStatus({ ...base(), opens_at: '2026-11-01', closes_at: '2026-12-15' }, today)).toBe('open');
    expect(deriveStatus({ ...base(), status_hint: 'open', opens_at: '2026-01-01', closes_at: '2026-02-01' }, today)).toBe('closed');
    expect(deriveStatus({ ...base(), status_hint: 'planned', opens_at: '2027-06-01' }, today)).toBe('planned');
    expect(deriveStatus({ ...base(), status_hint: 'cancelled' }, today)).toBe('cancelled');
    expect(deriveStatus({ ...base(), opens_at: null, closes_at: null, selection_mode: 'continuous', status_hint: 'announced' }, today)).toBe('open');
  });
  it('general_info bez terminu → skip_general; zamknięty > 90 dni → skip_expired; ciągły zostaje', () => {
    const none = { ...base(), call_number: null, opens_at: null, closes_at: null };
    expect(decideAction('general_info', none, today)).toBe('skip_general');
    expect(decideAction('call_list', { ...base(), closes_at: '2026-07-01', opens_at: '2026-05-01' }, today)).toBe('skip_expired');
    expect(decideAction('call_list', { ...base(), closes_at: '2026-10-01', opens_at: '2026-09-01' }, today)).toBe('insert_candidate');
    expect(decideAction('call_list', { ...base(), selection_mode: 'continuous', closes_at: '2026-01-01', opens_at: '2025-01-01' }, today)).toBe('insert_candidate');
  });
  it('slug bez polskich znaków', () => expect(slugify('Ścieżka SMART — Łódź 2027!', 'ab12cd34')).toBe('sciezka-smart-lodz-2027-ab12cd34'));
});

describe('schemat i prompty — jedno źródło', () => {
  const json = JSON.parse(readFileSync('prompts/extraction.schema.json', 'utf8'));
  const callProps = json.properties.calls.items.properties;
  it('enumy w pliku JSON = enumy w Zod', () => {
    expect(json.properties.page_type.enum).toEqual([...PAGE_TYPES]);
    expect(callProps.beneficiary_codes.items.enum).toEqual([...BENEFICIARY_CODES]);
    expect(callProps.goal_codes.items.enum).toEqual([...GOAL_CODES]);
    expect(Object.keys(callProps).sort()).toEqual(Object.keys(CallSchema.shape).sort());
  });
  it('prompty w kodzie = prompty w prompts/*.md', () => {
    expect(readFileSync('prompts/extraction.v1.md', 'utf8')).toContain(EXTRACTION_SYSTEM_V1);
    expect(readFileSync('prompts/triage.v1.md', 'utf8')).toContain(TRIAGE_SYSTEM_V1);
  });
  it('wynik z mieszanymi typami odrzucony (§3.10)', () => {
    expect(ExtractionSchema.safeParse({ page_type: 'call_list', calls: [{ ...base(), budget_amount: '500 mln' }], schedule_entries: [] }).success).toBe(false);
    expect(ExtractionSchema.safeParse({ page_type: 'call_list', calls: [{ ...base(), opens_at: '2027-02-30' }], schedule_entries: [] }).success).toBe(false);
  });
});

describe('okno kontekstu', () => {
  it('krótki tekst w całości; długi — wycinki wokół sygnałów, w limicie', () => {
    expect(signalWindow('abc', 100)).toBe('abc');
    const long = `${'x '.repeat(40000)}Termin składania wniosków: 31.03.2027${' y'.repeat(40000)}`;
    const w = signalWindow(long, 20000);
    expect(w.length).toBeLessThanOrEqual(20000 + 20);
    expect(w).toContain('Termin składania wniosków: 31.03.2027');
  });
  it('dokumenty z nagłówkiem [plik: …] i limitem', () => {
    const b = documentsBlock([{ title: 'Regulamin.pdf', role: 'rules', pageFrom: 3, pageTo: 4, content: 'a'.repeat(5000) }], 2000);
    expect(b.startsWith('[plik: Regulamin.pdf | rola: rules | strony 3–4]')).toBe(true);
    expect(b.length).toBeLessThanOrEqual(2000);
  });
});
