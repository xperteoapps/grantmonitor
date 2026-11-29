import { describe, expect, it } from 'vitest';
import { MAX_TEXT_LENGTH, sanitize, sanitizeText } from '@/lib/sanitize';

describe('sanitize (lekcja #15)', () => {
  it('usuwa NULL-bajty i znaki sterujące, zostawia \\n \\r \\t', () => {
    expect(sanitize('a\u0000b\u0007c\td\ne\rf\u007f')).toBe('abc\td\ne\rf');
  });

  it('zamienia "undefined" / "null" / pusty tekst na null', () => {
    for (const v of ['undefined', 'null', 'NULL', ' Undefined ', '', '   ', '[object Object]']) {
      expect(sanitize(v)).toBeNull();
    }
    expect(sanitize(undefined)).toBeNull();
    expect(sanitize(null)).toBeNull();
  });

  it('wykrywa binarny PDF po sygnaturze', () => {
    expect(sanitizeText('%PDF-1.7\n%âãÏÓ\n1 0 obj')).toMatchObject({
      kind: 'binary',
      reason: 'pdf_signature',
    });
  });

  it('wykrywa śmieci binarne po udziale znaków niedrukowalnych', () => {
    const junk = 'abc' + '\u0001\u0002\u0003�'.repeat(40);
    expect(sanitizeText(junk)).toMatchObject({ kind: 'binary', reason: 'non_printable_ratio' });
  });

  it('nie odrzuca polskiego tekstu', () => {
    const pl = 'Zażółć gęślą jaźń — nabór FENG.01.01-IP.02-001/26 dla MŚP. '.repeat(20);
    expect(sanitizeText(pl).kind).toBe('text');
  });

  it('przycina do 200k znaków i zgłasza przycięcie', () => {
    const r = sanitizeText('x'.repeat(MAX_TEXT_LENGTH + 10));
    expect(r.kind).toBe('text');
    if (r.kind === 'text') {
      expect(r.value.length).toBe(MAX_TEXT_LENGTH);
      expect(r.truncated).toBe(true);
    }
  });

  it('nie przecina pary surogatów przy przycinaniu', () => {
    const r = sanitizeText('a'.repeat(9) + '😀', 10);
    expect(r.kind === 'text' && r.value).toBe('a'.repeat(9));
  });

  it('liczby i booleany zamienia na tekst, obiekty na null', () => {
    expect(sanitize(42)).toBe('42');
    expect(sanitize(true)).toBe('true');
    expect(sanitize({ a: 1 })).toBeNull();
  });
});
