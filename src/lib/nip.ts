// NIP: normalizacja + suma kontrolna (wagi 6,5,7,2,3,4,5,6,7; mod 11; reszta 10 = NIP nieprawidłowy).

const WEIGHTS = [6, 5, 7, 2, 3, 4, 5, 6, 7] as const;

/** Usuwa prefiks PL, spacje, myślniki, kropki. Zwraca same cyfry albo null, gdy to nie 10 cyfr. */
export function normalizeNip(input: string | null | undefined): string | null {
  if (!input) return null;
  const cleaned = input
    .trim()
    .toUpperCase()
    .replace(/^PL/, '')
    .replace(/[\s\-.]/g, '');
  return /^\d{10}$/.test(cleaned) ? cleaned : null;
}

export function isValidNipChecksum(digits: string): boolean {
  if (!/^\d{10}$/.test(digits)) return false;
  if (/^0{10}$/.test(digits)) return false;
  let sum = 0;
  for (let i = 0; i < 9; i++) sum += Number(digits[i]) * WEIGHTS[i]!;
  const control = sum % 11;
  if (control === 10) return false;
  return control === Number(digits[9]);
}

export type NipResult = { ok: true; nip: string } | { ok: false; error: 'format' | 'checksum' };

export function parseNip(input: string | null | undefined): NipResult {
  const nip = normalizeNip(input);
  if (!nip) return { ok: false, error: 'format' };
  if (!isValidNipChecksum(nip)) return { ok: false, error: 'checksum' };
  return { ok: true, nip };
}
