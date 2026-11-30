import 'server-only';
import { lookup as dnsLookup } from 'node:dns/promises';
import { isIP } from 'node:net';

// Ochrona przed SSRF: crawler i dry-run pobierają adresy z bazy / od użytkownika.
// Dozwolone tylko http(s) na porty 80/443 i hosty rozwiązywane do adresów publicznych.

export class BlockedUrlError extends Error {
  constructor(reason: string) {
    super(`URL zablokowany: ${reason}`);
    this.name = 'BlockedUrlError';
  }
}

export type LookupFn = (host: string) => Promise<Array<{ address: string; family: number }>>;

const defaultLookup: LookupFn = (host) => dnsLookup(host, { all: true, verbatim: true });

function ipv4ToInt(ip: string): number {
  return ip.split('.').reduce((acc, o) => (acc << 8) + Number(o), 0) >>> 0;
}

const PRIVATE_V4: Array<[string, number]> = [
  ['0.0.0.0', 8],
  ['10.0.0.0', 8],
  ['100.64.0.0', 10],
  ['127.0.0.0', 8],
  ['169.254.0.0', 16],
  ['172.16.0.0', 12],
  ['192.0.0.0', 24],
  ['192.168.0.0', 16],
  ['198.18.0.0', 15],
  ['224.0.0.0', 4],
  ['240.0.0.0', 4],
];

export function isPrivateIp(ip: string): boolean {
  if (isIP(ip) === 4) {
    const n = ipv4ToInt(ip);
    return PRIVATE_V4.some(([base, bits]) => {
      const mask = bits === 0 ? 0 : (~0 << (32 - bits)) >>> 0;
      return (n & mask) === (ipv4ToInt(base) & mask);
    });
  }
  const v6 = ip.toLowerCase();
  if (v6 === '::1' || v6 === '::') return true;
  if (v6.startsWith('fc') || v6.startsWith('fd') || v6.startsWith('fe80')) return true;
  const mapped = /^::ffff:(\d+\.\d+\.\d+\.\d+)$/.exec(v6);
  if (mapped) return isPrivateIp(mapped[1]!);
  return false;
}

export async function assertPublicUrl(raw: string, lookup: LookupFn = defaultLookup): Promise<URL> {
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    throw new BlockedUrlError('nieprawidłowy URL');
  }
  if (url.protocol !== 'https:' && url.protocol !== 'http:') throw new BlockedUrlError('tylko http(s)');
  if (url.port && url.port !== '80' && url.port !== '443') throw new BlockedUrlError('niedozwolony port');
  if (url.username || url.password) throw new BlockedUrlError('dane logowania w URL');
  const host = url.hostname.replace(/^\[|\]$/g, '');
  if (host === 'localhost' || host.endsWith('.localhost') || host.endsWith('.internal') || host.endsWith('.local')) {
    throw new BlockedUrlError('host lokalny');
  }
  const addrs = isIP(host) ? [{ address: host, family: isIP(host) }] : await lookup(host);
  if (addrs.length === 0) throw new BlockedUrlError('host nie rozwiązuje się');
  for (const a of addrs) if (isPrivateIp(a.address)) throw new BlockedUrlError(`adres prywatny ${a.address}`);
  return url;
}
