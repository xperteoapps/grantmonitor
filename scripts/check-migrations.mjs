#!/usr/bin/env node
// Strażnik bezpieczeństwa migracji (CLAUDE.md §3.2, lekcje #3 i #9).
// Uruchamiany w CI: `node scripts/check-migrations.mjs [katalog]`. Kod wyjścia 1 = PR zablokowany.
//
// Reguły:
//  R1  CREATE TABLE public.x            → w tej samej migracji: ALTER TABLE public.x ENABLE ROW LEVEL SECURITY
//  R2  CREATE [OR REPLACE] FUNCTION     → SET search_path (pusty lub jawny)
//  R3  ... SECURITY DEFINER             → REVOKE ALL ON FUNCTION <nazwa> FROM public, anon, authenticated w tej samej migracji
//                                          + komentarz "SECURITY DEFINER:" z uzasadnieniem nad funkcją
//  R4  GRANT ... TO anon na funkcji      → ostrzeżenie (wymaga świadomej decyzji, komentarz "ANON-OK:")
//  R5  check_interval_minutes default/wartości > 720 → błąd
//  R6  UPDATE ... SET scope_approved = true bez WHERE id = → błąd (hurtowe zatwierdzanie)

import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

const dir = process.argv[2] ?? 'supabase/migrations';
const files = readdirSync(dir)
  .filter((f) => f.endsWith('.sql'))
  .sort();
const errors = [];
const warnings = [];

const stripComments = (sql) => sql.replace(/--.*$/gm, '').replace(/\/\*[\s\S]*?\*\//g, '');

for (const file of files) {
  const raw = readFileSync(join(dir, file), 'utf8');
  const sql = stripComments(raw);
  const lower = sql.toLowerCase();

  // R1
  for (const m of lower.matchAll(/create\s+table\s+(?:if\s+not\s+exists\s+)?(public\.)?([a-z0-9_]+)/g)) {
    const table = m[2];
    const re = new RegExp(`alter\\s+table\\s+(public\\.)?${table}\\s+enable\\s+row\\s+level\\s+security`);
    if (!re.test(lower)) errors.push(`${file}: R1 tabela "${table}" bez ENABLE ROW LEVEL SECURITY`);
  }

  // R2 + R3 — dzielimy na definicje funkcji
  const fnRe =
    /create\s+(?:or\s+replace\s+)?function\s+(?:public\.)?([a-z0-9_]+)\s*\(([\s\S]*?)\$\$[\s\S]*?\$\$\s*;/g;
  for (const m of lower.matchAll(fnRe)) {
    const name = m[1];
    const header = m[0].slice(0, m[0].indexOf('$$'));
    if (!/set\s+search_path/.test(header)) errors.push(`${file}: R2 funkcja "${name}" bez SET search_path`);
    if (/security\s+definer/.test(header)) {
      // R3: REVOKE ALL ... FROM public, anon, authenticated (wszystkie trzy — CLAUDE.md §3.2)
      const revokeRe = new RegExp(
        `revoke\\s+all\\s+on\\s+function\\s+(public\\.)?${name}\\s*\\([^)]*\\)\\s+from\\s+([^;]*);`,
        'g',
      );
      const roles = new Set();
      for (const r of lower.matchAll(revokeRe)) for (const role of r[2].split(',')) roles.add(role.trim());
      const missing = ['public', 'anon', 'authenticated'].filter((r) => !roles.has(r));
      if (missing.length)
        errors.push(`${file}: R3 SECURITY DEFINER "${name}" bez REVOKE ALL ... FROM ${missing.join(', ')}`);
      const rawIdx =
        raw.toLowerCase().indexOf(`function public.${name}`) >= 0
          ? raw.toLowerCase().indexOf(`function public.${name}`)
          : raw.toLowerCase().indexOf(`function ${name}`);
      const before = raw.slice(Math.max(0, rawIdx - 400), rawIdx);
      if (!/SECURITY DEFINER:/i.test(before))
        errors.push(
          `${file}: R3 SECURITY DEFINER "${name}" bez komentarza "-- SECURITY DEFINER: <dlaczego>"`,
        );
    }
  }

  // R4
  for (const m of lower.matchAll(
    /grant\s+execute\s+on\s+function\s+(?:public\.)?([a-z0-9_]+)[^;]*\bto\s+[^;]*\banon\b/g,
  )) {
    if (!/ANON-OK:/i.test(raw))
      warnings.push(
        `${file}: R4 GRANT EXECUTE ON FUNCTION "${m[1]}" TO anon — dodaj komentarz "-- ANON-OK: <dlaczego>"`,
      );
  }

  // R5
  for (const m of lower.matchAll(
    /check_interval_minutes\s*(?:int\s+not\s+null\s+default|set\s+default|=|default)\s*(\d+)/g,
  )) {
    if (Number(m[1]) > 720) errors.push(`${file}: R5 check_interval_minutes = ${m[1]} > 720`);
  }

  // R6
  for (const m of lower.matchAll(/update\s+(public\.)?sources\s+set[^;]*scope_approved\s*=\s*true[^;]*;/g)) {
    if (!/where\s+id\s*=/.test(m[0]))
      errors.push(
        `${file}: R6 hurtowe zatwierdzanie źródeł (UPDATE sources SET scope_approved=true bez WHERE id =)`,
      );
  }
}

for (const w of warnings) console.warn(`⚠  ${w}`);
if (errors.length) {
  for (const e of errors) console.error(`✖  ${e}`);
  console.error(`\n${errors.length} błąd(ów) w migracjach. Zobacz CLAUDE.md §3.2.`);
  process.exit(1);
}
console.log(`✔  ${files.length} migracji OK (${warnings.length} ostrzeżeń)`);
