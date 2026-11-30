// Kontekst dla modelu (docs/03 §5): okno ~55k znaków wokół sygnałów naboru + fragmenty dokumentów z [plik: …].

export const WINDOW_CHARS = 55_000;
export const DOCS_CHARS = 40_000;

const SIGNAL_RE = /nab[oó]r wniosk[oó]w|termin (?:składania|naboru)|alokacj|nr naboru|numer naboru|harmonogram|ogłasza nab[oó]r|[A-Z]{3,6}\.\d{1,2}\.\d{1,2}[^\s]*-[A-Z]{2,4}\.\d/gi;

/** Okno: jeśli tekst się mieści — cały; inaczej łączymy przedziały ±8k wokół sygnałów, aż do limitu. */
export function signalWindow(text: string, limit = WINDOW_CHARS): string {
  if (text.length <= limit) return text;
  const hits = [...text.matchAll(SIGNAL_RE)].map((m) => m.index ?? 0);
  if (!hits.length) return text.slice(0, limit);
  const R = 8000;
  const ranges: Array<[number, number]> = [];
  for (const h of hits) {
    const s = Math.max(0, h - R);
    const e = Math.min(text.length, h + R);
    const last = ranges.at(-1);
    if (last && s <= last[1]) last[1] = Math.max(last[1], e);
    else ranges.push([s, e]);
  }
  const out: string[] = [];
  let used = 0;
  for (const [s, e] of ranges) {
    if (used >= limit) break;
    const piece = text.slice(s, Math.min(e, s + (limit - used)));
    out.push(piece);
    used += piece.length;
  }
  return out.join('\n[…]\n');
}

export type DocPart = { title: string; role: string; pageFrom: number | null; pageTo: number | null; content: string };

export function documentsBlock(parts: DocPart[], limit = DOCS_CHARS): string {
  const out: string[] = [];
  let used = 0;
  for (const p of parts) {
    const head = `[plik: ${p.title} | rola: ${p.role}${p.pageFrom ? ` | strony ${p.pageFrom}–${p.pageTo ?? p.pageFrom}` : ''}]`;
    const room = limit - used - head.length - 2;
    if (room < 500) break;
    const body = p.content.slice(0, room);
    out.push(`${head}\n${body}`);
    used += head.length + body.length + 2;
  }
  return out.join('\n\n');
}
