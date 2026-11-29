// pnpm smoke:prod — smoke test ŻYWEJ produkcji (CLAUDE.md §3.1; .claude/commands/smoke-prod.md).
// Zakres F0: / 200 · www → 301/308 · cron/worker bez sekretu → 401 · honeypot bez zapisu · zapis na listę działa
// (+ wiersz w consents z consent_text_id, jeśli podano SUPABASE_SERVICE_ROLE_KEY).
// Env: SMOKE_BASE_URL (domyślnie https://grantmonitor.pl), NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_ANON_KEY,
//      opcjonalnie SUPABASE_SERVICE_ROLE_KEY (weryfikacja w bazie + sprzątanie subskrypcji testowej).
import { randomUUID } from 'node:crypto';
import { createClient } from '@supabase/supabase-js';
import type { Database } from '../src/lib/db/types';

const BASE = (process.env.SMOKE_BASE_URL ?? 'https://grantmonitor.pl').replace(/\/$/, '');
type Row = { step: string; ok: boolean; evidence: string };
const results: Row[] = [];
const record = (step: string, ok: boolean, evidence: string) => results.push({ step, ok, evidence });

async function check(step: string, fn: () => Promise<[boolean, string]>) {
  try {
    const [ok, ev] = await fn();
    record(step, ok, ev);
  } catch (e) {
    record(step, false, `wyjątek: ${(e as Error).message}`);
  }
}

await check('GET / → 200', async () => {
  const r = await fetch(`${BASE}/`, { redirect: 'follow' });
  const html = await r.text();
  return [
    r.status === 200 && html.includes('Grant Monitor'),
    `HTTP ${r.status} (${r.url}), ${html.length} B`,
  ];
});

if (/^https:\/\/(www\.)?grantmonitor\.pl$/.test(BASE)) {
  // Jeden host kanoniczny: drugi (apex albo www) przekierowuje na niego stałym przekierowaniem (301/308).
  await check('apex/www → jeden host kanoniczny (stałe przekierowanie)', async () => {
    const [apex, www] = await Promise.all(
      ['https://grantmonitor.pl/', 'https://www.grantmonitor.pl/'].map((u) =>
        fetch(u, { redirect: 'manual' }),
      ),
    );
    const perm = (s: number) => s === 301 || s === 308;
    const apexToWww =
      perm(apex.status) &&
      (apex.headers.get('location') ?? '').startsWith('https://www.grantmonitor.pl') &&
      www.status === 200;
    const wwwToApex =
      perm(www.status) &&
      (www.headers.get('location') ?? '').startsWith('https://grantmonitor.pl') &&
      apex.status === 200;
    return [
      apexToWww || wwwToApex,
      `apex HTTP ${apex.status} → ${apex.headers.get('location') ?? '-'}; www HTTP ${www.status} → ${www.headers.get('location') ?? '-'}`,
    ];
  });
}

for (const [method, path] of [
  ['POST', '/api/cron/schedule-crawl'],
  ['GET', '/api/cron/schedule-crawl'],
  ['POST', '/api/cron/health-alerts'],
  ['POST', '/api/worker/extract'],
  ['GET', '/api/worker/crawl'],
] as const) {
  await check(`${method} ${path} bez sekretu → 401`, async () => {
    const r = await fetch(`${BASE}${path}`, { method });
    return [r.status === 401, `HTTP ${r.status}`];
  });
}
await check('POST /api/worker/notify ze złym sekretem → 401', async () => {
  const r = await fetch(`${BASE}/api/worker/notify`, {
    method: 'POST',
    headers: { authorization: 'Bearer zly-sekret' },
  });
  return [r.status === 401, `HTTP ${r.status}`];
});

const anonUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
const admin =
  anonUrl && serviceKey
    ? createClient<Database>(anonUrl, serviceKey, { auth: { persistSession: false } })
    : null;

let consentTextId: string | null = null;
if (anonUrl && anonKey) {
  const anon = createClient<Database>(anonUrl, anonKey, { auth: { persistSession: false } });
  const ct = await anon
    .from('consent_texts')
    .select('id')
    .eq('consent_type', 'marketing_email')
    .like('version', 'waitlist-%')
    .order('valid_from', { ascending: false })
    .limit(1)
    .single();
  consentTextId = ct.data?.id ?? null;
}

if (!consentTextId) {
  record('zapis na listę', false, 'brak NEXT_PUBLIC_SUPABASE_URL/ANON_KEY albo treści zgody w bazie');
} else {
  const stamp = new Date().toISOString().replace(/\D/g, '').slice(0, 14);
  const botEmail = `delivered+smoke-bot-${stamp}@resend.dev`;
  // Resend: adresy *@resend.dev to oficjalne adresy testowe (bez bounce'ów)
  const humanEmail = `delivered+smoke-${stamp}@resend.dev`;
  const post = (body: object) =>
    fetch(`${BASE}/api/public/waitlist`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'user-agent': 'grantmonitor-smoke/1.0' },
      body: JSON.stringify(body),
    });

  await check('honeypot → 202 bez zapisu', async () => {
    const r = await post({
      email: botEmail,
      consent: true,
      consentTextId,
      idempotencyKey: randomUUID(),
      website: 'http://spam',
    });
    let dbEv = 'bez weryfikacji w bazie (brak service key)';
    let dbOk = true;
    if (admin) {
      const s = await admin.from('alert_subscriptions').select('id').eq('email', botEmail);
      dbOk = (s.data ?? []).length === 0;
      dbEv = `wiersze w alert_subscriptions: ${s.data?.length ?? '?'}`;
    }
    return [r.status === 202 && dbOk, `HTTP ${r.status}; ${dbEv}`];
  });

  await check('zapis na listę → 202 pending (+ consents z consent_text_id)', async () => {
    const r = await post({
      email: humanEmail,
      consent: true,
      consentTextId,
      idempotencyKey: randomUUID(),
      website: '',
    });
    const json = (await r.json()) as { status?: string };
    let ev = `HTTP ${r.status} ${json.status}`;
    let ok = r.status === 202 && json.status === 'pending';
    if (admin) {
      const c = await admin.from('consents').select('consent_text_id, granted').eq('email', humanEmail);
      const d = await admin.from('email_deliveries').select('status').eq('recipient', humanEmail);
      ok = ok && c.data?.[0]?.consent_text_id === consentTextId && d.data?.[0]?.status === 'sent';
      ev += `; consents=${JSON.stringify(c.data)}; email_deliveries=${JSON.stringify(d.data)}`;
      // sprzątanie subskrypcji testowej (zgody zostają — append-only, dowód)
      await admin.from('alert_subscriptions').delete().eq('email', humanEmail);
    }
    return [ok, ev];
  });
}

console.log(`\nSmoke test: ${BASE}  (${new Date().toISOString()})\n`);
console.log('| Krok | Wynik | Dowód |\n|---|---|---|');
for (const r of results)
  console.log(`| ${r.step} | ${r.ok ? '✅' : '❌'} | ${r.evidence.replace(/\|/g, '\\|')} |`);
const failed = results.filter((r) => !r.ok).length;
console.log(`\n${failed === 0 ? '✔  ZIELONY' : `✖  ${failed} krok(ów) nieudanych`}`);
process.exit(failed === 0 ? 0 : 1);
