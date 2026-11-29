// Parser i normalizator numeru naboru 2021–2027 (docs/10, docs/02 §2.2 — twardy klucz dedup).
// Format: {PROGRAM}.{PRIORYTET}.{DZIAŁANIE}-{INSTYTUCJA}.{NR}-{SEKW}/{RR}
// np. FENG.01.01-IP.02-001/26, FENX.01.05-IW.01-003/25, FERC.02.03-IP.01-005/26
// Regionalne mają kod programu FE + skrót regionu, np. FEDS.01.02-IP.01-001/25, FEMA.05.01-IZ.01-0001/24.

export type ParsedCallNumber = {
  normalized: string;
  program: string;
  priority: string;
  measure: string;
  /** Kod działania w formacie programu, np. FENG.01.01 */
  measureCode: string;
  institution: string;
  institutionNo: string;
  sequence: string;
  year: number;
};

const CALL_NUMBER_RE =
  /^([A-Z]{3,6})\.(\d{1,2})\.(\d{1,2})(?:\.(\d{1,2}))?-([A-Z]{2,4})\.(\d{1,2})-(\d{1,4})\/(\d{2})$/;

/**
 * Normalizacja: wielkie litery, bez białych znaków, ujednolicone myślniki, `/` zachowany.
 * Nie zmienia struktury (nie dopełnia zer) — numer to identyfikator nadany przez instytucję.
 */
export function normalizeCallNumber(input: string | null | undefined): string | null {
  if (!input) return null;
  const s = input
    .normalize('NFKC')
    .toUpperCase()
    .replace(/[‐-―−]/g, '-') // różne myślniki → '-'
    .replace(/\s+/g, '')
    .replace(/^NR\.?/, '')
    .replace(/[.,;:]+$/, '');
  return s.length > 0 ? s : null;
}

export function parseCallNumber(input: string | null | undefined): ParsedCallNumber | null {
  const normalized = normalizeCallNumber(input);
  if (!normalized) return null;
  const m = CALL_NUMBER_RE.exec(normalized);
  if (!m) return null;
  const [, program, priority, measure, sub, institution, institutionNo, sequence, yy] = m;
  const measureCode = sub ? `${program}.${priority}.${measure}.${sub}` : `${program}.${priority}.${measure}`;
  return {
    normalized,
    program: program!,
    priority: priority!,
    measure: sub ? `${measure}.${sub}` : measure!,
    measureCode,
    institution: institution!,
    institutionNo: institutionNo!,
    sequence: sequence!,
    year: 2000 + Number(yy),
  };
}

/** Wyszukuje numery naborów w dowolnym tekście (np. treść ogłoszenia). */
export function findCallNumbers(text: string): string[] {
  const re =
    /\b[A-Z]{3,6}\.\d{1,2}\.\d{1,2}(?:\.\d{1,2})?\s*[-‐-―]\s*[A-Z]{2,4}\.\d{1,2}\s*[-‐-―]\s*\d{1,4}\s*\/\s*\d{2}\b/g;
  const out = new Set<string>();
  for (const m of text.toUpperCase().matchAll(re)) {
    const parsed = parseCallNumber(m[0]);
    if (parsed) out.add(parsed.normalized);
  }
  return [...out];
}
