// Sanityzacja tekstu przed zapisem (CLAUDE.md §3.11, lekcja #15).
// Usuwa NULL-bajty i znaki sterujące (zostawia \n \r \t), zamienia "undefined"/"null" na null,
// wykrywa binarny PDF i przycina do limitu.

export const MAX_TEXT_LENGTH = 200_000;

export type SanitizeResult =
  | { kind: 'text'; value: string; truncated: boolean }
  | { kind: 'empty'; value: null }
  | { kind: 'binary'; value: null; reason: 'pdf_signature' | 'non_printable_ratio' };

const PLACEHOLDER_STRINGS = new Set(['undefined', 'null', 'nan', '[object object]']);

// Znaki sterujące C0 poza \t \n \r, DEL i C1.
const CONTROL_CHARS = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F-\u009F]/g;

/** Udział znaków niedrukowalnych (sterujące + U+FFFD) w próbce. */
export function nonPrintableRatio(input: string, sampleSize = 4096): number {
  const sample = input.slice(0, sampleSize);
  if (sample.length === 0) return 0;
  let bad = 0;
  for (const ch of sample) {
    const c = ch.codePointAt(0) ?? 0;
    const isControl = (c < 0x20 && c !== 0x09 && c !== 0x0a && c !== 0x0d) || (c >= 0x7f && c <= 0x9f);
    if (isControl || c === 0xfffd) bad++;
  }
  return bad / sample.length;
}

export function looksLikeBinaryPdf(input: string): boolean {
  return input.trimStart().startsWith('%PDF');
}

/**
 * Pełna sanityzacja z diagnozą. `binary` → treść należy do `documents` (plik), nie do kolumny tekstowej.
 */
export function sanitizeText(input: unknown, maxLength = MAX_TEXT_LENGTH): SanitizeResult {
  if (input === null || input === undefined) return { kind: 'empty', value: null };
  if (typeof input !== 'string') {
    if (typeof input === 'number' || typeof input === 'boolean') input = String(input);
    else return { kind: 'empty', value: null };
  }
  const raw = input as string;

  if (looksLikeBinaryPdf(raw)) return { kind: 'binary', value: null, reason: 'pdf_signature' };
  if (raw.length >= 64 && nonPrintableRatio(raw) > 0.05) {
    return { kind: 'binary', value: null, reason: 'non_printable_ratio' };
  }

  let value = raw.replace(CONTROL_CHARS, '').replace(/�/g, '').trim();
  if (value.length === 0 || PLACEHOLDER_STRINGS.has(value.toLowerCase())) {
    return { kind: 'empty', value: null };
  }

  let truncated = false;
  if (value.length > maxLength) {
    // nie przecinamy pary surogatów
    let cut = maxLength;
    const code = value.charCodeAt(cut - 1);
    if (code >= 0xd800 && code <= 0xdbff) cut -= 1;
    value = value.slice(0, cut);
    truncated = true;
  }
  return { kind: 'text', value, truncated };
}

/** Skrót: zwraca bezpieczny string albo null (binarne i puste → null). */
export function sanitize(input: unknown, maxLength = MAX_TEXT_LENGTH): string | null {
  const r = sanitizeText(input, maxLength);
  return r.kind === 'text' ? r.value : null;
}
