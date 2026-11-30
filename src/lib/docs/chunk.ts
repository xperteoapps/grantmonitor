// Fragmenty ~1500 tokenów (≈ 6000 znaków PL) z nagłówkiem sekcji i zakresem stron (docs/03 §4, Grant Advisor F5).
export const CHUNK_CHARS = 6000;
export const CHUNK_OVERLAP = 400;

export type Chunk = { index: number; content: string; heading: string | null; pageFrom: number | null; pageTo: number | null };

export function chunkPages(pages: string[], opts: { size?: number; overlap?: number } = {}): Chunk[] {
  const size = opts.size ?? CHUNK_CHARS;
  const overlap = Math.min(opts.overlap ?? CHUNK_OVERLAP, Math.floor(size / 4));
  const paras: Array<{ text: string; page: number | null }> = [];
  pages.forEach((p, i) => {
    for (const t of p.split(/\n{2,}|\n(?=## |### )/)) {
      const s = t.trim();
      if (s) paras.push({ text: s, page: pages.length > 1 ? i + 1 : null });
    }
  });

  const chunks: Chunk[] = [];
  let buf: typeof paras = [];
  let len = 0;
  let heading: string | null = null;
  let bufHeading: string | null = null;

  const flush = () => {
    if (!buf.length) return;
    const pagesIn = buf.map((b) => b.page).filter((x): x is number => x !== null);
    chunks.push({
      index: chunks.length,
      content: buf.map((b) => b.text).join('\n\n'),
      heading: bufHeading,
      pageFrom: pagesIn.length ? Math.min(...pagesIn) : null,
      pageTo: pagesIn.length ? Math.max(...pagesIn) : null,
    });
    // zakładka: ostatnie akapity do ~overlap znaków
    const tail: typeof paras = [];
    let t = 0;
    for (let i = buf.length - 1; i >= 0 && t < overlap; i--) {
      tail.unshift(buf[i]!);
      t += buf[i]!.text.length;
    }
    buf = t < size / 2 ? tail : [];
    len = buf.reduce((n, b) => n + b.text.length, 0);
    bufHeading = heading;
  };

  for (const p of paras) {
    const h = /^(#{2,3}) (.+)/.exec(p.text);
    if (h) heading = h[2]!.slice(0, 200);
    // za długi akapit (np. tabela bez pustych linii) — tniemy po liniach
    const pieces = p.text.length > size ? p.text.match(new RegExp(`[\\s\\S]{1,${size}}(?=\\n|$)|[\\s\\S]{1,${size}}`, 'g')) ?? [p.text] : [p.text];
    for (const piece of pieces) {
      if (len + piece.length > size && buf.length) flush();
      if (!buf.length) bufHeading = heading;
      buf.push({ text: piece, page: p.page });
      len += piece.length;
    }
  }
  if (buf.length && !(chunks.length && buf.every((b) => chunks.at(-1)!.content.includes(b.text)))) flush();
  return chunks;
}
