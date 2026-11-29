import { describe, expect, it } from 'vitest';
import { isValidNipChecksum, normalizeNip, parseNip } from '@/lib/nip';

describe('NIP', () => {
  it('normalizuje prefiks PL, spacje, myślniki i kropki', () => {
    expect(normalizeNip('PL 123-456-32-18')).toBe('1234563218');
    expect(normalizeNip(' 123.456.32.18 ')).toBe('1234563218');
    expect(normalizeNip('pl1234563218')).toBe('1234563218');
  });

  it('odrzuca zły format', () => {
    expect(normalizeNip('123456321')).toBeNull();
    expect(normalizeNip('12345632189')).toBeNull();
    expect(normalizeNip('12345A3218')).toBeNull();
    expect(normalizeNip('')).toBeNull();
    expect(normalizeNip(null)).toBeNull();
  });

  it('sprawdza sumę kontrolną', () => {
    expect(isValidNipChecksum('1234563218')).toBe(true);
    expect(isValidNipChecksum('5213017228')).toBe(true);
    expect(isValidNipChecksum('1234563219')).toBe(false);
    expect(isValidNipChecksum('0000000000')).toBe(false);
  });

  it('odrzuca NIP z resztą 10', () => {
    // 0,2,0,… → 2·5 = 10 → 10 mod 11 = 10 → taki NIP nie istnieje niezależnie od cyfry kontrolnej
    expect(isValidNipChecksum('0200000000')).toBe(false);
    expect(isValidNipChecksum('0200000001')).toBe(false);
  });

  it('parseNip zwraca typ błędu', () => {
    expect(parseNip('PL1234563218')).toEqual({ ok: true, nip: '1234563218' });
    expect(parseNip('1234563219')).toEqual({ ok: false, error: 'checksum' });
    expect(parseNip('abc')).toEqual({ ok: false, error: 'format' });
  });
});
