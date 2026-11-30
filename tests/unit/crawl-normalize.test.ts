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

describe('linki do plików bez rozszerzenia w URL', () => {
  it('„Pobierz dokument: XLSX” / atrybut download → FileLink z ext z etykiety albo null', () => {
    const p = extractPage(
      `<main><a href="/documents/123/download">Pobierz dokument: XLSX</a>
       <a href="/api/file?id=9" download>Regulamin</a>
       <a href="/aktualnosci/pobierz-zalaczniki.html">Pobierz załączniki</a>
       <a href="/o-nas">O nas</a></main>`,
      'https://fe.example.gov.pl/harmonogram',
    );
    expect(p.fileLinks).toEqual([
      { url: 'https://fe.example.gov.pl/documents/123/download', text: 'Pobierz dokument: XLSX', ext: 'xlsx' },
      { url: 'https://fe.example.gov.pl/api/file?id=9', text: 'Regulamin', ext: null },
    ]);
  });
});

describe('przyciski pobierania z data-url (portal FE / FERS)', () => {
  it('bierze plik z data-url i nazwę z data-name, bez duplikatów', () => {
    const btn = (u: string, n: string) =>
      `<button type="button" class="download-wrapper"><span class="visually-hidden">Pobierz do pliku</span><span data-url="${u}" data-name="${n}">Pobierz</span></button>`;
    const p = extractPage(
      `<main>${btn('/wp-content/uploads/2026/09/Harmonogram-FERS.xlsx', 'Harmonogram FERS.xlsx')}
       ${btn('/wp-content/uploads/2026/09/Harmonogram-FERS.xlsx', 'Harmonogram FERS.xlsx')}
       <span data-url="/strona-bez-pliku">x</span></main>`,
      'https://rozwojspoleczny.gov.pl/dokumenty/harmonogram/',
    );
    expect(p.fileLinks).toEqual([
      { url: 'https://rozwojspoleczny.gov.pl/wp-content/uploads/2026/09/Harmonogram-FERS.xlsx', text: 'Harmonogram FERS.xlsx', ext: 'xlsx' },
    ]);
  });
});
