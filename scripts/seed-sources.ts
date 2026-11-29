// pnpm seed:sources [--apply]
// F0: walidacja data/sources.seed.json (lekcje #4, #8, #9). Bez --apply nic nie zapisuje.
// --apply: wstawia źródła jako status='draft', scope_approved=false (zatwierdza człowiek, per źródło — CLAUDE.md §3.7).
import { readFileSync } from 'node:fs';
import { createClient } from '@supabase/supabase-js';
import { z } from 'zod';
import type { Database } from '../src/lib/db/types';

const KINDS = [
  'call_list',
  'call_page',
  'schedule_document',
  'schedule_page',
  'news_list',
  'control_aggregator',
] as const;
const source = z.object({
  key: z.string().min(3),
  name: z.string().min(3),
  url: z.url().refine((u) => u.startsWith('https://'), 'URL musi być https'),
  source_kind: z.enum(KINDS),
  check_interval_minutes: z.number().int().min(30).max(720),
  program_code: z.string().nullable().optional(),
  note: z.string().optional(),
});
const file = z.object({ sources: z.array(source) });

const data = file.parse(JSON.parse(readFileSync('data/sources.seed.json', 'utf8')));
const urls = new Set<string>();
for (const s of data.sources) {
  if (urls.has(s.url)) throw new Error(`Zduplikowany URL: ${s.url}`);
  urls.add(s.url);
}
console.log(`✔  ${data.sources.length} źródeł poprawnych (interwał ≤ 720 min, https, unikalne URL-e)`);

if (process.argv.includes('--apply')) {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) throw new Error('Ustaw NEXT_PUBLIC_SUPABASE_URL i SUPABASE_SERVICE_ROLE_KEY');
  const db = createClient<Database>(url, key, { auth: { persistSession: false } });
  const rows = data.sources.map((s) => ({
    name: s.name,
    url: s.url,
    source_kind: s.source_kind,
    check_interval_minutes: s.check_interval_minutes,
    status: 'draft' as const,
    scope_approved: false,
    notes: [s.key, s.program_code, s.note].filter(Boolean).join(' · '),
  }));
  const r = await db.from('sources').upsert(rows, { onConflict: 'url', ignoreDuplicates: true }).select('id');
  if (r.error) throw new Error(`${r.error.code} ${r.error.message}`);
  console.log(`✔  wstawiono ${r.data.length} nowych źródeł jako draft (do zatwierdzenia per źródło)`);
}
