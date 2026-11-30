import 'server-only';
import { assertPublicUrl, BlockedUrlError, type LookupFn } from '@/lib/crawl/ssrf';
import { BOT_UA_TOKEN, isAllowedByRobots, parseRobots } from '@/lib/crawl/robots';

// Uprzejmy fetch crawlera (docs/03 §3): timeout 20 s, UA bota, robots.txt, ≤ 1 żądanie/s na domenę,
// ręczne redirecty (każdy krok przez SSRF guard), limit rozmiaru.

// Odmowa SSRF guarda = 'blocked'; błąd rozwiązywania nazwy (ENOTFOUND, EBUSY…) = 'dns' — inna diagnoza dla człowieka
function guardError(e: unknown): never {
  if (e instanceof BlockedUrlError) throw new CrawlFetchError(e.message, 'blocked');
  throw new CrawlFetchError(`DNS: ${e instanceof Error ? e.message : String(e)}`, 'dns');
}

export const USER_AGENT = `${BOT_UA_TOKEN}/1.0 (+https://grantmonitor.pl/bot)`;
export const DEFAULT_TIMEOUT_MS = 20_000;
export const MAX_BYTES = 15 * 1024 * 1024;
const MAX_REDIRECTS = 5;
const PER_HOST_INTERVAL_MS = 1_000;

export type FetchResult = {
  requestedUrl: string;
  finalUrl: string;
  status: number;
  contentType: string;
  bytes: Uint8Array;
  truncated: boolean;
};

export class CrawlFetchError extends Error {
  constructor(
    message: string,
    readonly code: 'timeout' | 'blocked' | 'dns' | 'robots' | 'network' | 'too_many_redirects' | 'http',
    readonly status: number | null = null,
  ) {
    super(message);
    this.name = 'CrawlFetchError';
  }
}

export type FetchDeps = {
  fetchImpl?: typeof fetch;
  lookup?: LookupFn;
  sleep?: (ms: number) => Promise<void>;
  now?: () => number;
  ignoreRobots?: boolean;
};

// Stan na jedno wywołanie funkcji (serverless) — wystarcza dla limitu per domena w obrębie partii.
const lastHit = new Map<string, number>();
const robotsCache = new Map<string, ReturnType<typeof parseRobots>>();

async function politeWait(host: string, deps: FetchDeps) {
  const now = deps.now ?? Date.now;
  const sleep = deps.sleep ?? ((ms: number) => new Promise((r) => setTimeout(r, ms)));
  const last = lastHit.get(host);
  if (last !== undefined) {
    const wait = PER_HOST_INTERVAL_MS - (now() - last);
    if (wait > 0) await sleep(wait);
  }
  lastHit.set(host, now());
}

async function readLimited(res: Response, maxBytes: number): Promise<{ bytes: Uint8Array; truncated: boolean }> {
  if (!res.body) return { bytes: new Uint8Array(), truncated: false };
  const reader = res.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > maxBytes) {
      await reader.cancel();
      chunks.push(value.slice(0, value.byteLength - (total - maxBytes)));
      return { bytes: concat(chunks), truncated: true };
    }
    chunks.push(value);
  }
  return { bytes: concat(chunks), truncated: false };
}

function concat(chunks: Uint8Array[]): Uint8Array {
  const out = new Uint8Array(chunks.reduce((n, c) => n + c.byteLength, 0));
  let off = 0;
  for (const c of chunks) {
    out.set(c, off);
    off += c.byteLength;
  }
  return out;
}

async function robotsAllows(url: URL, deps: FetchDeps): Promise<boolean> {
  if (deps.ignoreRobots) return true;
  const key = url.origin;
  let rules = robotsCache.get(key);
  if (!rules) {
    try {
      const res = await rawGet(new URL('/robots.txt', url.origin), deps, 5_000);
      rules = res.status === 200 ? parseRobots(new TextDecoder().decode(res.bytes)) : [];
    } catch {
      rules = []; // brak robots.txt / błąd = brak ograniczeń
    }
    robotsCache.set(key, rules);
  }
  return isAllowedByRobots(rules, url.pathname + url.search);
}

async function rawGet(url: URL, deps: FetchDeps, timeoutMs: number): Promise<FetchResult> {
  const fetchImpl = deps.fetchImpl ?? fetch;
  let current = url;
  for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
    await assertPublicUrl(current.href, deps.lookup).catch(guardError);
    await politeWait(current.host, deps);
    let res: Response;
    try {
      res = await fetchImpl(current.href, {
        redirect: 'manual',
        signal: AbortSignal.timeout(timeoutMs),
        headers: {
          'user-agent': USER_AGENT,
          accept: 'text/html,application/xhtml+xml,application/pdf,*/*;q=0.8',
          'accept-language': 'pl-PL,pl;q=0.9,en;q=0.5',
        },
      });
    } catch (e) {
      const err = e as Error;
      if (err.name === 'TimeoutError' || err.name === 'AbortError') {
        throw new CrawlFetchError(`timeout ${timeoutMs} ms: ${current.href}`, 'timeout');
      }
      throw new CrawlFetchError(`${err.name}: ${err.message}`, 'network');
    }
    if (res.status >= 300 && res.status < 400 && res.headers.get('location')) {
      current = new URL(res.headers.get('location')!, current);
      continue;
    }
    const { bytes, truncated } = await readLimited(res, MAX_BYTES);
    return {
      requestedUrl: url.href,
      finalUrl: current.href,
      status: res.status,
      contentType: (res.headers.get('content-type') ?? '').toLowerCase(),
      bytes,
      truncated,
    };
  }
  throw new CrawlFetchError(`więcej niż ${MAX_REDIRECTS} przekierowań: ${url.href}`, 'too_many_redirects');
}

export async function politeFetch(rawUrl: string, deps: FetchDeps = {}, timeoutMs = DEFAULT_TIMEOUT_MS) {
  const url = await assertPublicUrl(rawUrl, deps.lookup).catch(guardError);
  if (!(await robotsAllows(url, deps))) {
    throw new CrawlFetchError(`robots.txt nie pozwala: ${url.href}`, 'robots');
  }
  return rawGet(url, deps, timeoutMs);
}

export function isHtml(contentType: string): boolean {
  return contentType.includes('text/html') || contentType.includes('application/xhtml');
}

/** Dekodowanie z uwzględnieniem charset z nagłówka (polskie strony: utf-8 / iso-8859-2 / windows-1250). */
export function decodeBody(bytes: Uint8Array, contentType: string): string {
  const m = /charset=([\w-]+)/i.exec(contentType);
  let charset = m?.[1]?.toLowerCase() ?? 'utf-8';
  if (!m) {
    const head = new TextDecoder('latin1').decode(bytes.slice(0, 2048));
    const meta = /<meta[^>]+charset=["']?([\w-]+)/i.exec(head);
    if (meta?.[1]) charset = meta[1].toLowerCase();
  }
  try {
    return new TextDecoder(charset).decode(bytes);
  } catch {
    return new TextDecoder('utf-8').decode(bytes);
  }
}

/** Tylko do testów. */
export function __resetCrawlState() {
  lastHit.clear();
  robotsCache.clear();
}
