import { load } from 'cheerio';
import { createHash } from 'node:crypto';

// Normalizacja HTML przed hashem (docs/03 §3, pułapka z briefu F1): bez skryptów, nawigacji, stopek,
// tokenów CSRF i liczników — inaczej każda wizyta to „zmiana” i koszt AI rośnie.

export const FILE_EXTENSIONS = ['pdf', 'docx', 'doc', 'xlsx', 'xls', 'odt', 'ods', 'zip'] as const;
export type FileExt = (typeof FILE_EXTENSIONS)[number];
export const MAX_FILE_LINKS = 15;

export type FileLink = { url: string; text: string; ext: FileExt };
export type ExtractedPage = {
  title: string | null;
  text: string;
  fileLinks: FileLink[];
  nextPageUrl: string | null;
};

const REMOVE_SELECTORS = [
  'script',
  'style',
  'noscript',
  'template',
  'svg',
  'iframe',
  'nav',
  'footer',
  'header',
  'form',
  'aside',
  '[role="navigation"]',
  '[role="banner"]',
  '[role="contentinfo"]',
  '[aria-hidden="true"]',
  '[class*="cookie" i]',
  '[id*="cookie" i]',
  '[class*="breadcrumb" i]',
  '[class*="share" i]',
  '[class*="social" i]',
].join(',');

const BLOCK_TAGS = 'p,div,li,tr,h1,h2,h3,h4,h5,h6,section,article,br,dd,dt,table,ul,ol,blockquote';

// Linie zmieniające się przy każdej wizycie
const VOLATILE_LINE =
  /^(wygenerowano|data wygenerowania|strona wygenerowana|ostatnia aktualizacja strony|liczba (wyświetleń|odwiedzin|odsłon)|odsłon|wyświetleń|czas generowania|copyright|©)/i;
const LONG_TOKEN = /\b[A-Za-z0-9+/_-]{40,}={0,2}\b/g; // tokeny CSRF / sesyjne / hashe w treści

export function fileExtOf(url: URL): FileExt | null {
  const m = /\.([a-z0-9]{2,4})$/i.exec(url.pathname);
  const ext = m?.[1]?.toLowerCase();
  return ext && (FILE_EXTENSIONS as readonly string[]).includes(ext) ? (ext as FileExt) : null;
}

export function extractPage(html: string, baseUrl: string): ExtractedPage {
  const $ = load(html);
  const title = $('title').first().text().trim() || $('h1').first().text().trim() || null;

  // Linki (przed usunięciem nawigacji — paginacja często w <nav>)
  const base = new URL(baseUrl);
  const seen = new Set<string>();
  const fileLinks: FileLink[] = [];
  let nextPageUrl: string | null = null;
  $('a[href]').each((_, el) => {
    const href = $(el).attr('href') ?? '';
    if (!href || href.startsWith('#') || href.startsWith('mailto:') || href.startsWith('javascript:')) return;
    let url: URL;
    try {
      url = new URL(href, base);
    } catch {
      return;
    }
    if (url.protocol !== 'https:' && url.protocol !== 'http:') return;
    url.hash = '';
    const text = $(el).text().replace(/\s+/g, ' ').trim();
    const ext = fileExtOf(url);
    if (ext && fileLinks.length < MAX_FILE_LINKS && !seen.has(url.href)) {
      seen.add(url.href);
      fileLinks.push({ url: url.href, text: text.slice(0, 300), ext });
      return;
    }
    if (!nextPageUrl && url.host === base.host && url.href !== base.href) {
      const rel = ($(el).attr('rel') ?? '').toLowerCase();
      const label = `${text} ${$(el).attr('aria-label') ?? ''} ${$(el).attr('title') ?? ''}`.toLowerCase();
      if (rel.split(/\s+/).includes('next') || /^(następna|nastepna|dalej|next|›|»|>)\b|następna strona|next page/.test(label.trim())) {
        nextPageUrl = url.href;
      }
    }
  });
  const linkNext = $('link[rel="next"]').attr('href');
  if (!nextPageUrl && linkNext) {
    try {
      const u = new URL(linkNext, base);
      if (u.host === base.host) nextPageUrl = u.href;
    } catch {
      /* ignore */
    }
  }

  $(REMOVE_SELECTORS).remove();
  $('*')
    .contents()
    .filter((_, n) => n.type === 'comment')
    .remove();
  $(BLOCK_TAGS).each((_, el) => {
    $(el).prepend('\n');
    $(el).append('\n');
  });
  const raw = $('main').length ? $('main').text() : $('body').length ? $('body').text() : $.root().text();

  const text = raw
    .replace(/ /g, ' ')
    .split('\n')
    .map((l) => l.replace(/[ \t]+/g, ' ').trim())
    .filter((l) => l.length > 0 && !VOLATILE_LINE.test(l))
    .map((l) => l.replace(LONG_TOKEN, ''))
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();

  return { title, text, fileLinks, nextPageUrl };
}

export function contentHash(text: string): string {
  return createHash('sha256').update(text).digest('hex');
}

// Sygnały naboru dla dry-run i triage (docs/03 §5)
const SIGNALS = [
  /nab[oó]r wniosk[oó]w/i,
  /termin (składania|naboru)/i,
  /alokacj/i,
  /nr naboru|numer naboru/i,
  /harmonogram/i,
  /regulamin/i,
  /dofinansowani/i,
];
export function signalCounts(text: string): Record<string, number> {
  const out: Record<string, number> = {};
  for (const re of SIGNALS) out[re.source] = (text.match(new RegExp(re.source, 'gi')) ?? []).length;
  return out;
}
