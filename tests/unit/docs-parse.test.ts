import { strToU8, zipSync } from 'fflate';
import { describe, expect, it } from 'vitest';
import { chunkPages } from '@/lib/docs/chunk';
import { docxToText } from '@/lib/docs/docx';
import { pdfToPages } from '@/lib/docs/pdf';
import { guessDocRole } from '@/lib/docs/role';
import { excelSerialToIso, xlsxToText } from '@/lib/docs/xlsx';
import { isPdf, isZip, safeUnzip, ZipLimitError } from '@/lib/docs/zip';

const W = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"';

function docx(body: string) {
  return zipSync({ 'word/document.xml': strToU8(`<?xml version="1.0"?><w:document ${W}><w:body>${body}</w:body></w:document>`) });
}

function xlsx() {
  const NS = 'xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"';
  return zipSync({
    'xl/workbook.xml': strToU8(`<workbook ${NS}><sheets><sheet name="Harmonogram" sheetId="1" r:id="rId1"/><sheet name="Ukryty" sheetId="2" state="hidden" r:id="rId2"/></sheets></workbook>`),
    'xl/_rels/workbook.xml.rels': strToU8(
      `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Target="worksheets/sheet2.xml"/></Relationships>`,
    ),
    'xl/sharedStrings.xml': strToU8(
      `<sst ${NS}><si><t>Nr naboru</t></si><si><t>Planowany termin</t></si><si><r><t>FENG.01.01-</t></r><r><t>IP.02-001/27</t></r><rPh><t>fonetyka</t></rPh></si></sst>`,
    ),
    'xl/styles.xml': strToU8(
      `<styleSheet ${NS}><numFmts><numFmt numFmtId="164" formatCode="dd\\.mm\\.yyyy"/><numFmt numFmtId="165" formatCode="#,##0.00"/></numFmts><cellXfs><xf numFmtId="0"/><xf numFmtId="164"/><xf numFmtId="165"/></cellXfs></styleSheet>`,
    ),
    'xl/worksheets/sheet1.xml': strToU8(
      `<worksheet ${NS}><sheetData>
        <row r="1"><c r="A1" t="s"><v>0</v></c><c r="B1" t="s"><v>1</v></c><c r="D1" t="inlineStr"><is><t>Alokacja</t></is></c></row>
        <row r="2"><c r="A2" t="s"><v>2</v></c><c r="B2" s="1"><v>46447</v></c><c r="D2" s="2"><v>500000000</v></c></row>
        <row r="3"></row>
      </sheetData></worksheet>`,
    ),
    'xl/worksheets/sheet2.xml': strToU8(`<worksheet ${NS}><sheetData><row r="1"><c r="A1" t="inlineStr"><is><t>tajne</t></is></c></row></sheetData></worksheet>`),
  });
}

// Minimalny PDF z warstwą tekstową (2 strony)
function pdf(pages: string[]) {
  const objs: string[] = [];
  const kids = pages.map((_, i) => `${4 + i * 2} 0 R`).join(' ');
  objs.push('<< /Type /Catalog /Pages 2 0 R >>');
  objs.push(`<< /Type /Pages /Kids [${kids}] /Count ${pages.length} >>`);
  objs.push('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>');
  pages.forEach((t, i) => {
    const stream = `BT /F1 12 Tf 50 750 Td (${t}) Tj ET`;
    objs.push(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 3 0 R >> >> /Contents ${5 + i * 2} 0 R >>`);
    objs.push(`<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`);
  });
  let out = '%PDF-1.4\n';
  const offsets: number[] = [];
  objs.forEach((o, i) => {
    offsets.push(out.length);
    out += `${i + 1} 0 obj\n${o}\nendobj\n`;
  });
  const xref = out.length;
  out += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n${offsets.map((o) => `${String(o).padStart(10, '0')} 00000 n \n`).join('')}`;
  out += `trailer\n<< /Size ${objs.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`;
  return new TextEncoder().encode(out);
}

describe('DOCX', () => {
  it('akapity, nagłówki, tabele', () => {
    const t = docxToText(
      docx(`<w:p><w:pPr><w:pStyle w:val="Heading1"/></w:pPr><w:r><w:t>Regulamin naboru</w:t></w:r></w:p>
            <w:p><w:r><w:t xml:space="preserve">Termin: </w:t></w:r><w:r><w:t>31.03.2027</w:t></w:r></w:p>
            <w:tbl><w:tr><w:tc><w:p><w:r><w:t>Kryterium</w:t></w:r></w:p></w:tc><w:tc><w:p><w:r><w:t>Punkty</w:t></w:r></w:p></w:tc></w:tr></w:tbl>`),
    );
    expect(t).toBe('## Regulamin naboru\nTermin: 31.03.2027\nKryterium | Punkty');
  });
});

describe('XLSX', () => {
  it('shared strings (bez fonetyki), daty z formatu, kolumny z luką, pomija ukryte arkusze i puste wiersze', () => {
    const { text, sheets } = xlsxToText(xlsx());
    expect(text).toBe(
      ['### Arkusz: Harmonogram', 'Nr naboru | Planowany termin |  | Alokacja', 'FENG.01.01-IP.02-001/27 | 2027-03-01 |  | 500000000'].join('\n'),
    );
    expect(sheets).toEqual([{ name: 'Harmonogram', rows: 2, truncated: false }]);
  });
  it('serial Excela → data', () => {
    expect(excelSerialToIso(1)).toBe('1900-01-01');
    expect(excelSerialToIso(59)).toBe('1900-02-28');
    expect(excelSerialToIso(61)).toBe('1900-03-01');
    expect(excelSerialToIso(46447)).toBe('2027-03-01');
    expect(excelSerialToIso(-5)).toBeNull();
  });
});

describe('PDF', () => {
  it('tekst per strona; mało tekstu → needs_ocr', async () => {
    const long = 'Nabor FENG.01.01 termin skladania wnioskow do 31.03.2027 alokacja 500 mln zl dla MSP w calej Polsce i wiecej';
    const r = await pdfToPages(pdf([long, long]));
    expect(r.pages).toHaveLength(2);
    expect(r.pages[0]).toContain('FENG.01.01');
    expect(r.needsOcr).toBe(false);
    expect((await pdfToPages(pdf(['x', '']))).needsOcr).toBe(true);
    expect(isPdf(pdf(['a']))).toBe(true);
  });
});

describe('ZIP', () => {
  it('limit rozmiaru po rozpakowaniu (zip-bomba) i liczby plików; ścieżki ../ pomijane', () => {
    const big = zipSync({ 'a.txt': new Uint8Array(3 * 1024 * 1024) }, { level: 9 });
    expect(isZip(big)).toBe(true);
    expect(() => safeUnzip(big, { maxTotalBytes: 1024 * 1024 })).toThrow(ZipLimitError);
    const many = zipSync(Object.fromEntries(Array.from({ length: 30 }, (_, i) => [`f${i}.txt`, strToU8('x')])));
    expect(() => safeUnzip(many, { maxEntries: 20 })).toThrow(/za dużo/);
    const evil = zipSync({ '../../etc/passwd': strToU8('x'), 'ok.txt': strToU8('y') });
    expect(Object.keys(safeUnzip(evil))).toEqual(['ok.txt']);
  });
});

describe('chunkPages', () => {
  it('dzieli po akapitach, trzyma nagłówek i zakres stron, z zakładką', () => {
    const para = (n: number) => `Akapit ${n} `.repeat(60).trim();
    const pages = [`## Rozdział 1\n\n${para(1)}\n\n${para(2)}`, `${para(3)}\n\n## Rozdział 2\n\n${para(4)}`];
    const chunks = chunkPages(pages, { size: 1500, overlap: 200 });
    expect(chunks.length).toBeGreaterThanOrEqual(3);
    expect(chunks[0]).toMatchObject({ index: 0, heading: 'Rozdział 1', pageFrom: 1 });
    expect(chunks.at(-1)!.pageTo).toBe(2);
    expect(chunks.at(-1)!.content).toContain('Akapit 4');
    expect(chunks.every((c) => c.content.length <= 1500 + 700)).toBe(true);
  });
  it('jeden dokument bez stron → page null, krótki tekst = 1 fragment', () => {
    expect(chunkPages(['krótki tekst'])).toEqual([{ index: 0, content: 'krótki tekst', heading: null, pageFrom: null, pageTo: null }]);
  });
});

describe('guessDocRole', () => {
  it.each([
    ['Regulamin wyboru projektów FENG.01.01.pdf', 'rules'],
    ['Załącznik 3 - Kryteria wyboru projektów.docx', 'criteria'],
    ['Wzór wniosku o dofinansowanie.docx', 'application_template'],
    ['XXI_aktualizacja_harmonogramu_naborow_FENG.xlsx', 'schedule'],
    ['Lista projektów wybranych do dofinansowania.pdf', 'results'],
    ['FAQ.pdf', 'faq'],
    ['zalacznik_7.pdf', 'attachment'],
  ])('%s → %s', (name, role) => expect(guessDocRole(name)).toBe(role));
  it('z treści, gdy nazwa nic nie mówi', () => expect(guessDocRole('dok_123.pdf', 'REGULAMIN WYBORU PROJEKTÓW')).toBe('rules'));
});
