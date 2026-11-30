import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { contentHash, extractPage, fileExtOf, signalCounts } from '@/lib/crawl/normalize';

const html = readFileSync('tests/fixtures/crawl/lista-naborow.html', 'utf8');
const BASE = 'https://instytucja.example.gov.pl/nabory';

describe('extractPage (normalizacja przed hashem)', () => {
  const page = extractPage(html, BASE);

  it('zostawia treść naborów', () => {
    expect(page.title).toBe('Nabory wniosków — Instytucja Przykładowa');
    expect(page.text).toContain('FENG.01.01-IP.02-001/26');
    expect(page.text).toContain('Termin składania wniosków: 15.01.2027 – 28.02.2027');
  });

  it('usuwa skrypty, nawigację, stopkę, cookies, liczniki i „wygenerowano”', () => {
    for (const s of ['csrf', 'O nas', 'cookies', 'Wygenerowano', 'Liczba odwiedzin', '© 2026']) {
      expect(page.text, s).not.toContain(s);
    }
  });

  it('linki do plików: bezwzględne, bez duplikatów, z rozszerzeniem', () => {
    expect(page.fileLinks).toEqual([
      { url: 'https://instytucja.example.gov.pl/files/regulamin.pdf', text: 'Regulamin naboru (PDF)', ext: 'pdf' },
      { url: 'https://cdn.example.gov.pl/zal/kryteria.docx', text: 'Kryteria wyboru', ext: 'docx' },
    ]);
  });

  it('wykrywa następną stronę paginacji (ten sam host)', () => {
    expect(page.nextPageUrl).toBe('https://instytucja.example.gov.pl/nabory?page=2');
  });

  it('hash nie zmienia się, gdy zmieniają się tylko volatile elementy strony', () => {
    const variant = html
      .replace('30.11.2026 08:01:12', '01.12.2026 10:00:00')
      .replace('12345', '12399')
      .replace('a8f7d6e5c4b3a29180f7e6d5c4b3a2918f7e6d5c4b3a2918f', 'ffffffffffffffffffffffffffffffffffffffffffffffff');
    expect(contentHash(extractPage(variant, BASE).text)).toBe(contentHash(page.text));
  });

  it('hash zmienia się, gdy zmienia się termin naboru', () => {
    const variant = html.replace('28.02.2027', '31.03.2027');
    expect(contentHash(extractPage(variant, BASE).text)).not.toBe(contentHash(page.text));
  });

  it('sygnały naboru', () => {
    const s = signalCounts(page.text);
    expect(s['termin (składania|naboru)']).toBe(1);
    expect(s['alokacj']).toBe(1);
  });

  it('fileExtOf rozpoznaje tylko dozwolone rozszerzenia', () => {
    expect(fileExtOf(new URL('https://x.pl/a/B.PDF'))).toBe('pdf');
    expect(fileExtOf(new URL('https://x.pl/a/b.html'))).toBeNull();
    expect(fileExtOf(new URL('https://x.pl/download?id=1'))).toBeNull();
  });
});
