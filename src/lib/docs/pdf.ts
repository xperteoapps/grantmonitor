import { extractText, getDocumentProxy } from 'unpdf';

// PDF z warstwą tekstową → tekst per strona. Skan (mało tekstu na stronę) → needs_ocr (Claude czyta obraz, krok 4b).
export const MIN_CHARS_PER_PAGE = 80;

export async function pdfToPages(bytes: Uint8Array): Promise<{ pages: string[]; needsOcr: boolean }> {
  const pdf = await getDocumentProxy(new Uint8Array(bytes));
  const { text } = await extractText(pdf, { mergePages: false });
  const pages = (Array.isArray(text) ? text : [text]).map((p) => p.replace(/[ \t]+\n/g, '\n').trim());
  const chars = pages.reduce((n, p) => n + p.replace(/\s/g, '').length, 0);
  return { pages, needsOcr: pages.length > 0 && chars / pages.length < MIN_CHARS_PER_PAGE };
}
