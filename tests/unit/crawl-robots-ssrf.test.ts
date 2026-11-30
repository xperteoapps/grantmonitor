import { describe, expect, it } from 'vitest';
import { isAllowedByRobots, parseRobots } from '@/lib/crawl/robots';
import { assertPublicUrl, isPrivateIp } from '@/lib/crawl/ssrf';

describe('robots.txt', () => {
  const txt = `
User-agent: *
Disallow: /admin
Disallow: /szukaj?
Allow: /admin/public

User-agent: BadBot
Disallow: /
`;
  const rules = parseRobots(txt);
  it('stosuje grupę * dla naszego bota', () => {
    expect(isAllowedByRobots(rules, '/nabory')).toBe(true);
    expect(isAllowedByRobots(rules, '/admin/panel')).toBe(false);
    expect(isAllowedByRobots(rules, '/szukaj?q=x')).toBe(false);
  });
  it('najdłuższe dopasowanie wygrywa (Allow)', () => {
    expect(isAllowedByRobots(rules, '/admin/public/a')).toBe(true);
  });
  it('grupa dedykowana botowi ma pierwszeństwo', () => {
    const r = parseRobots('User-agent: *\nDisallow: /\n\nUser-agent: GrantMonitorBot\nDisallow: /tajne');
    expect(isAllowedByRobots(r, '/nabory')).toBe(true);
    expect(isAllowedByRobots(r, '/tajne/x')).toBe(false);
  });
  it('pusty Disallow = wszystko wolno; brak pliku = wszystko wolno', () => {
    expect(isAllowedByRobots(parseRobots('User-agent: *\nDisallow:'), '/x')).toBe(true);
    expect(isAllowedByRobots([], '/x')).toBe(true);
  });
});

describe('SSRF guard', () => {
  it.each(['127.0.0.1', '10.1.2.3', '172.20.0.1', '192.168.1.1', '169.254.169.254', '100.64.0.1', '0.0.0.0', '::1', 'fd00::1', '::ffff:10.0.0.1'])(
    'prywatny: %s',
    (ip) => expect(isPrivateIp(ip)).toBe(true),
  );
  it.each(['8.8.8.8', '151.101.1.1', '2a00:1450::1'])('publiczny: %s', (ip) => expect(isPrivateIp(ip)).toBe(false));

  const lookup = async (host: string) =>
    host === 'internal.example' ? [{ address: '10.0.0.5', family: 4 }] : [{ address: '93.184.216.34', family: 4 }];

  it('blokuje schematy, porty, localhost i hosty rozwiązywane do sieci prywatnej', async () => {
    for (const u of ['file:///etc/passwd', 'ftp://x.pl', 'http://x.pl:8080/', 'http://localhost/', 'http://169.254.169.254/latest', 'https://internal.example/', 'https://u:p@x.pl/']) {
      await expect(assertPublicUrl(u, lookup), u).rejects.toThrow(/zablokowany/);
    }
  });
  it('przepuszcza publiczny https', async () => {
    await expect(assertPublicUrl('https://www.parp.gov.pl/nabory', lookup)).resolves.toBeInstanceOf(URL);
  });
});
