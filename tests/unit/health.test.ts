import { describe, expect, it } from 'vitest';
import { evaluateHealth, type HealthRow } from '@/lib/health/evaluate';

const now = new Date('2026-12-01T12:10:00Z');
const row = (minutesAgo: number, over: Partial<HealthRow> = {}): HealthRow => ({
  captured_at: new Date(now.getTime() - minutesAgo * 60_000).toISOString(),
  sources_active: 0,
  sources_checked_24h: 0,
  sources_needs_attention: 0,
  crawl_error_rate_24h: 0,
  extraction_error_rate_1h: 0,
  snapshots_unextracted_6h: 0,
  queue_crawl: 0,
  queue_extract: 0,
  queue_parse_doc: 0,
  new_calls_24h: 0,
  new_documents_24h: 0,
  ai_cost_usd_24h: 0,
  ...over,
});
const keys = (recent: HealthRow[], extra: Partial<Parameters<typeof evaluateHealth>[0]> = {}) =>
  evaluateHealth({ now, recent, dailyBudgetUsd: 30, lastSourceSnapshotAt: null, ...extra }).map((a) => a.key);

describe('evaluateHealth (progi docs/01 §6)', () => {
  it('F0 — zera, brak źródeł → brak alertów', () => {
    expect(keys([row(5)])).toEqual([]);
  });
  it('brak snapshotu > 2 h → critical', () => {
    expect(keys([])).toEqual(['health-snapshot-missing']);
    expect(keys([row(130)])).toEqual(['health-snapshot-missing']);
  });
  it('błędy ekstrakcji > 20% → alert; równo 20% → brak', () => {
    expect(keys([row(5, { extraction_error_rate_1h: 21 })])).toEqual(['health-extraction-errors']);
    expect(keys([row(5, { extraction_error_rate_1h: 20 })])).toEqual([]);
  });
  it('kolejka extract > 200 przez 2 snapshoty → alert; jeden → brak', () => {
    expect(keys([row(5, { queue_extract: 250 }), row(65, { queue_extract: 230 })])).toEqual([
      'health-extract-queue',
    ]);
    expect(keys([row(5, { queue_extract: 250 }), row(65, { queue_extract: 10 })])).toEqual([]);
  });
  it('koszt AI ponad budżet → alert', () => {
    expect(keys([row(5, { ai_cost_usd_24h: 31 })])).toEqual(['health-ai-cost']);
  });
  it('aktywne źródła i 0 snapshotów w 12 h → alert', () => {
    expect(keys([row(5, { sources_active: 3 })])).toEqual(['health-no-snapshots-12h']);
    expect(
      keys([row(5, { sources_active: 3 })], { lastSourceSnapshotAt: new Date(now.getTime() - 3600_000) }),
    ).toEqual([]);
  });
});
