import { load } from 'cheerio';
import { safeUnzip } from '@/lib/docs/zip';

// DOCX → tekst: word/document.xml, akapity, tabele jako wiersze „a | b | c”, nagłówki jako „## …”.

const dec = new TextDecoder('utf-8');

export function docxToText(bytes: Uint8Array): string {
  const files = safeUnzip(bytes, { filter: (n) => n === 'word/document.xml' });
  const xml = files['word/document.xml'];
  if (!xml) throw new Error('DOCX bez word/document.xml');
  const $ = load(dec.decode(xml), { xml: true });
  const out: string[] = [];
  const paraText = (p: ReturnType<typeof $>) => {
    let t = '';
    p.find('w\\:t, w\\:tab, w\\:br, w\\:cr').each((_, el) => {
      const name = (el as { name?: string }).name;
      t += name === 'w:t' ? $(el).text() : name === 'w:tab' ? '\t' : '\n';
    });
    return t.trim();
  };
  $('w\\:body').children().each((_, el) => {
    const node = $(el);
    const name = (el as { name?: string }).name;
    if (name === 'w:p') {
      const t = paraText(node);
      if (!t) return;
      const style = node.find('w\\:pStyle').attr('w:val') ?? '';
      out.push(/heading|nag[lł][oó]wek|^tytu/i.test(style) ? `## ${t}` : t);
    } else if (name === 'w:tbl') {
      node.find('w\\:tr').each((_, tr) => {
        const cells = $(tr)
          .find('w\\:tc')
          .map((__, tc) => paraText($(tc)).replace(/\s+/g, ' '))
          .get();
        if (cells.some(Boolean)) out.push(cells.join(' | '));
      });
    }
  });
  return out.join('\n');
}
