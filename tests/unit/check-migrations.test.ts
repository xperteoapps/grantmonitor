// Test negatywny i pozytywny strażnika migracji (kryterium odbioru F0).
import { spawnSync } from 'node:child_process';
import { describe, expect, it } from 'vitest';

const run = (dir?: string) =>
  spawnSync('node', ['scripts/check-migrations.mjs', ...(dir ? [dir] : [])], { encoding: 'utf8' });

describe('scripts/check-migrations.mjs', () => {
  it('przepuszcza migracje z repo', () => {
    const r = run();
    expect(r.status, r.stderr).toBe(0);
  });

  it('blokuje celowo zepsutą migrację (każda reguła)', () => {
    const r = run('tests/fixtures/migrations-bad');
    expect(r.status).toBe(1);
    for (const rule of [
      'R1 tabela "oops_no_rls"',
      'R2 funkcja "oops_no_search_path"',
      'R3 SECURITY DEFINER "oops_definer" bez REVOKE ALL ... FROM authenticated',
      'R3 SECURITY DEFINER "oops_definer" bez komentarza',
      'R5 check_interval_minutes = 10080',
      'R6 hurtowe zatwierdzanie',
    ]) {
      expect(r.stderr).toContain(rule);
    }
  });
});
