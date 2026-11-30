import { beforeEach, describe, expect, it } from 'vitest';
import { __resetCrawlState, CrawlFetchError, decodeBody, politeFetch, USER_AGENT } from '@/lib/crawl/fetch';

const lookup = async () => [{ address: '93.184.216.34', family: 4 }];
const sleeps: number[] = [];
let clock = 0;

function fakeFetch(routes: Record<string, () => Response>) {
  const calls: Array<{ url: string; ua: string | null }> = [];
  const impl = (async (input: string | URL | Request, init?: RequestInit) => {
    const url = String(input);
    calls.push({ url, ua: new Headers(init?.headers).get('user-agent') });
    const r = routes[url];
    return r ? r() : new Response('not found', { status: 404 });
  }) as typeof fetch;
  return { impl, calls };
}

beforeEach(() => {
  __resetCrawlState();
  sleeps.length = 0;
  clock = 0;
});

const deps = (impl: typeof fetch) => ({
  fetchImpl: impl,
  lookup,
  sleep: async (ms: number) => {
    sleeps.push(ms);
    clock += ms;
  },
  now: () => clock,
});

describe('politeFetch', () => {
  it('wysyła UA bota, podąża za przekierowaniem i respektuje robots.txt', async () => {
    const { impl, calls } = fakeFetch({
      'https://a.gov.pl/robots.txt': () => new Response('User-agent: *\nDisallow: /tajne'),
      'https://a.gov.pl/stara': () => new Response(null, { status: 301, headers: { location: '/nowa' } }),
      'https://a.gov.pl/nowa': () => new Response('<html>ok</html>', { headers: { 'content-type': 'text/html; charset=utf-8' } }),
    });
    const r = await politeFetch('https://a.gov.pl/stara', deps(impl));
    expect(r).toMatchObject({ status: 200, finalUrl: 'https://a.gov.pl/nowa', contentType: 'text/html; charset=utf-8' });
    expect(calls.every((c) => c.ua === USER_AGENT)).toBe(true);
    await expect(politeFetch('https://a.gov.pl/tajne/x', deps(impl))).rejects.toMatchObject({ code: 'robots' });
  });

  it('odstęp ≥ 1 s między żądaniami do tej samej domeny', async () => {
    const { impl } = fakeFetch({
      'https://b.gov.pl/robots.txt': () => new Response(''),
      'https://b.gov.pl/1': () => new Response('a'),
      'https://b.gov.pl/2': () => new Response('b'),
    });
    await politeFetch('https://b.gov.pl/1', deps(impl));
    await politeFetch('https://b.gov.pl/2', deps(impl));
    expect(sleeps.length).toBeGreaterThanOrEqual(1);
    expect(sleeps.every((s) => s <= 1000)).toBe(true);
  });

  it('blokuje przekierowanie do sieci prywatnej', async () => {
    const { impl } = fakeFetch({
      'https://c.gov.pl/robots.txt': () => new Response(''),
      'https://c.gov.pl/x': () => new Response(null, { status: 302, headers: { location: 'http://169.254.169.254/' } }),
    });
    await expect(politeFetch('https://c.gov.pl/x', deps(impl))).rejects.toBeInstanceOf(CrawlFetchError);
  });

  it('timeout → CrawlFetchError code=timeout', async () => {
    const impl = (async () => {
      const e = new Error('timed out');
      e.name = 'TimeoutError';
      throw e;
    }) as typeof fetch;
    await expect(politeFetch('https://d.gov.pl/x', { ...deps(impl), ignoreRobots: true })).rejects.toMatchObject({ code: 'timeout' });
  });
});

describe('decodeBody', () => {
  it('dekoduje windows-1250 z nagłówka i meta', () => {
    const bytes = new Uint8Array([0x9c, 0xb9, 0xe6]); // ś ą ć w cp1250
    expect(decodeBody(bytes, 'text/html; charset=windows-1250')).toBe('śąć');
    const meta = new TextEncoder().encode('<meta charset="iso-8859-2">');
    expect(decodeBody(meta, 'text/html')).toContain('meta');
  });
});

describe('klasyfikacja błędów', () => {
  it('błąd DNS → code=dns (nie blocked)', async () => {
    const failing = async () => {
      throw Object.assign(new Error('getaddrinfo ENOTFOUND nie-ma.example'), { code: 'ENOTFOUND' });
    };
    await expect(politeFetch('https://nie-ma.example/', { ...deps(fakeFetch({}).impl), lookup: failing })).rejects.toMatchObject({ code: 'dns' });
  });
});
