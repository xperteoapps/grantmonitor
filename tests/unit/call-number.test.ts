import { describe, expect, it } from 'vitest';
import { findCallNumbers, normalizeCallNumber, parseCallNumber } from '@/lib/calls/call-number';

describe('numer naboru (docs/10)', () => {
  it.each([
    ['FENG.01.01-IP.02-001/26', 'FENG', 'FENG.01.01', 'IP', 2026],
    ['FENX.01.05-IW.01-003/25', 'FENX', 'FENX.01.05', 'IW', 2025],
    ['FERC.02.03-IP.01-005/26', 'FERC', 'FERC.02.03', 'IP', 2026],
  ])('parsuje przykład %s', (input, program, measureCode, institution, year) => {
    const p = parseCallNumber(input);
    expect(p).not.toBeNull();
    expect(p).toMatchObject({ normalized: input, program, measureCode, institution, year });
  });

  it('normalizuje wielkość liter, spacje i myślniki typograficzne', () => {
    expect(normalizeCallNumber(' feng.01.01 – ip.02 – 001 / 26 ')).toBe('FENG.01.01-IP.02-001/26');
    expect(normalizeCallNumber('Nr FENG.01.01-IP.02-001/26.')).toBe('FENG.01.01-IP.02-001/26');
    expect(parseCallNumber('feng.01.01—ip.02—001/26')?.normalized).toBe('FENG.01.01-IP.02-001/26');
  });

  it('obsługuje programy regionalne i 4-cyfrową sekwencję', () => {
    expect(parseCallNumber('FEMA.05.01-IZ.01-0001/24')).toMatchObject({
      program: 'FEMA',
      sequence: '0001',
      year: 2024,
    });
    expect(parseCallNumber('FEDS.01.02-IP.01-001/25')?.measureCode).toBe('FEDS.01.02');
  });

  it('obsługuje poddziałanie (4 człony)', () => {
    expect(parseCallNumber('FEPZ.06.01.01-IZ.00-001/25')).toMatchObject({
      measureCode: 'FEPZ.06.01.01',
      measure: '01.01',
    });
  });

  it('zwraca null dla nie-numerów', () => {
    for (const v of ['', null, 'Nabór dla MŚP', 'FENG-01', 'KFS 2026', 'FENG.01.01-IP.02-001/2026']) {
      expect(parseCallNumber(v)).toBeNull();
    }
  });

  it('znajduje numery w tekście bez duplikatów', () => {
    const text =
      'Ogłoszenie o naborze nr FENG.01.01-IP.02-001/26. Zob. też feng.01.01-ip.02-001/26 oraz FERC.02.03 - IP.01 - 005 / 26.';
    expect(findCallNumbers(text)).toEqual(['FENG.01.01-IP.02-001/26', 'FERC.02.03-IP.01-005/26']);
  });
});
