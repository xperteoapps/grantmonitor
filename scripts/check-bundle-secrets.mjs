#!/usr/bin/env node
// Brief F0 / docs/01 §4: SUPABASE_SERVICE_ROLE_KEY (i inne sekrety) nie mogą trafić do bundla klienta.
// Uruchamiane po `next build`: przeszukuje .next/static pod kątem nazw i (jeśli ustawione) wartości sekretów.
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

const root = '.next/static';
const SECRET_ENV = [
  'SUPABASE_SERVICE_ROLE_KEY',
  'ANTHROPIC_API_KEY',
  'RESEND_API_KEY',
  'CRON_SECRET',
  'IP_HASH_SALT',
  'GUS_BIR_API_KEY',
  'CEIDG_API_TOKEN',
  'N8N_WEBHOOK_SECRET',
  'PAYMENTS_API_KEY',
  'PAYMENTS_WEBHOOK_SECRET',
  'META_CAPI_TOKEN',
];
const needles = [
  ...SECRET_ENV.map((n) => ({ label: `nazwa ${n}`, value: n })),
  ...SECRET_ENV.filter((n) => (process.env[n] ?? '').length >= 16).map((n) => ({
    label: `WARTOŚĆ ${n}`,
    value: process.env[n],
  })),
  { label: 'rola service_role w JWT', value: '"role":"service_role"' },
  { label: 'klucz sb_secret_…', re: /sb_secret_[A-Za-z0-9_-]{16,}/ },
];

function* walk(dir) {
  for (const f of readdirSync(dir)) {
    const p = join(dir, f);
    if (statSync(p).isDirectory()) yield* walk(p);
    else if (/\.(js|mjs|css|html|json|map)$/.test(f)) yield p;
  }
}

let files = 0;
const hits = [];
try {
  for (const file of walk(root)) {
    files++;
    const content = readFileSync(file, 'utf8');
    for (const n of needles)
      if (n.re ? n.re.test(content) : content.includes(n.value)) hits.push(`${file}: ${n.label}`);
  }
} catch (e) {
  console.error(`✖  Brak ${root} — uruchom najpierw \`pnpm build\` (${e.message})`);
  process.exit(1);
}
if (files === 0) {
  console.error(`✖  ${root} jest pusty`);
  process.exit(1);
}
if (hits.length) {
  for (const h of hits) console.error(`✖  ${h}`);
  process.exit(1);
}
console.log(`✔  ${files} plików w ${root} bez sekretów (${needles.length} wzorców)`);
