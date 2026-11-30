import { load } from 'cheerio';
import { safeUnzip } from '@/lib/docs/zip';

// XLSX → tekst bez SheetJS z npm (0.18.5 ma znane podatności, CVE-2023-30533 — ADR-017).
// Arkusz po arkuszu, wiersz = „a | b | c”, daty Excela (serial + format daty) → YYYY-MM-DD.

const dec = new TextDecoder('utf-8');
export const MAX_ROWS_PER_SHEET = 5000;

const BUILTIN_DATE_FORMATS = new Set([14, 15, 16, 17, 22, 27, 30, 36, 45, 46, 47, 50, 57]);

export function excelSerialToIso(serial: number): string | null {
  if (!Number.isFinite(serial) || serial < 1 || serial > 2958465) return null;
  // System 1900 z celowym błędem Excela (29.02.1900 istnieje): od 61 epoka 1899-12-30, wcześniej 1899-12-31
  const epoch = serial >= 61 ? Date.UTC(1899, 11, 30) : Date.UTC(1899, 11, 31);
  return new Date(epoch + Math.floor(serial) * 86400000).toISOString().slice(0, 10);
}

function colIndex(ref: string): number {
  const letters = /^[A-Z]+/.exec(ref)?.[0] ?? 'A';
  let n = 0;
  for (const ch of letters) n = n * 26 + (ch.charCodeAt(0) - 64);
  return n - 1;
}

export type SheetText = { name: string; rows: number; truncated: boolean };

export function xlsxToText(bytes: Uint8Array): { text: string; sheets: SheetText[] } {
  const files = safeUnzip(bytes, { filter: (n) => n.startsWith('xl/') && (n.endsWith('.xml') || n.endsWith('.rels')) });
  const read = (n: string) => (files[n] ? load(dec.decode(files[n]), { xml: true }) : null);

  const shared: string[] = [];
  const ss = read('xl/sharedStrings.xml');
  ss?.('si').each((_, si) => {
    // bez fonetyki (rPh) — tylko właściwy tekst
    shared.push(ss(si).find('t').filter((__, t) => ss(t).closest('rPh').length === 0).map((__, t) => ss(t).text()).get().join(''));
  });

  // Style: które indeksy cellXfs są datami
  const dateStyles = new Set<number>();
  const styles = read('xl/styles.xml');
  if (styles) {
    const custom = new Map<number, string>();
    styles('numFmts numFmt').each((_, f) => {
      custom.set(Number(styles(f).attr('numFmtId')), styles(f).attr('formatCode') ?? '');
    });
    styles('cellXfs > xf').each((i, xf) => {
      const id = Number(styles(xf).attr('numFmtId') ?? 0);
      const code = (custom.get(id) ?? '').replace(/"[^"]*"|\[[^\]]*\]/g, '');
      if (BUILTIN_DATE_FORMATS.has(id) || (/[dy]/i.test(code) && !/^[#0.,%\s]+$/.test(code))) dateStyles.add(i);
    });
  }

  // Kolejność i nazwy arkuszy z workbook.xml + rels
  const rels = new Map<string, string>();
  const relDoc = read('xl/_rels/workbook.xml.rels');
  relDoc?.('Relationship').each((_, r) => {
    const target = relDoc(r).attr('Target') ?? '';
    rels.set(relDoc(r).attr('Id') ?? '', target.startsWith('/') ? target.slice(1) : `xl/${target}`);
  });
  const wb = read('xl/workbook.xml');
  const sheetList: Array<{ name: string; path: string }> = [];
  wb?.('sheets > sheet').each((_, s) => {
    const rid = wb(s).attr('r:id') ?? '';
    const path = rels.get(rid);
    if (path) sheetList.push({ name: wb(s).attr('name') ?? path, path });
  });

  const out: string[] = [];
  const sheets: SheetText[] = [];
  for (const sh of sheetList) {
    const $ = read(sh.path);
    if (!$) continue;
    if ((wb?.(`sheets > sheet[name="${sh.name.replace(/"/g, '\\"')}"]`).attr('state') ?? '') === 'hidden') continue;
    const lines: string[] = [];
    let truncated = false;
    $('sheetData > row').each((_, row) => {
      if (lines.length >= MAX_ROWS_PER_SHEET) {
        truncated = true;
        return false;
      }
      const cells: string[] = [];
      $(row)
        .children('c')
        .each((__, c) => {
          const cell = $(c);
          const t = cell.attr('t');
          const v = cell.children('v').text();
          let val: string;
          if (t === 's') val = shared[Number(v)] ?? '';
          else if (t === 'inlineStr') val = cell.find('t').text();
          else if (t === 'b') val = v === '1' ? 'TAK' : 'NIE';
          else if (t === 'str' || t === 'e') val = v;
          else if (v !== '' && dateStyles.has(Number(cell.attr('s') ?? -1))) val = excelSerialToIso(Number(v)) ?? v;
          else val = v;
          cells[colIndex(cell.attr('r') ?? 'A1')] = val.replace(/\s+/g, ' ').trim();
        });
      const line = Array.from(cells, (x) => x ?? '').join(' | ').replace(/(\s\|\s)+$/, '');
      if (line.replace(/[|\s]/g, '')) lines.push(line);
      return undefined;
    });
    sheets.push({ name: sh.name, rows: lines.length, truncated });
    if (lines.length) out.push(`### Arkusz: ${sh.name}`, ...lines);
  }
  return { text: out.join('\n'), sheets };
}
