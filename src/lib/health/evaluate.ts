import type { AlertInput } from '@/lib/alerts';
import type { Database } from '@/lib/db/types';

// Progi alertów zdrowia pipeline'u (docs/01 §6). Czysta funkcja — testowana jednostkowo.
export type HealthRow = Database['public']['Tables']['pipeline_health']['Row'];

export type HealthContext = {
  now: Date;
  /** Snapshoty z ostatnich ~3 h, najnowszy pierwszy. */
  recent: HealthRow[];
  dailyBudgetUsd: number;
  /** Czas ostatniego snapshotu źródła (source_snapshots.captured_at) — null gdy brak. */
  lastSourceSnapshotAt: Date | null;
};

const HOUR = 3600_000;

export function evaluateHealth(ctx: HealthContext): AlertInput[] {
  const out: AlertInput[] = [];
  const latest = ctx.recent[0];

  if (!latest || ctx.now.getTime() - new Date(latest.captured_at).getTime() > 2 * HOUR) {
    out.push({
      key: 'health-snapshot-missing',
      severity: 'critical',
      subject: 'Brak snapshotu pipeline_health od > 2 h (pg_cron nie działa?)',
      body: `Ostatni snapshot: ${latest?.captured_at ?? 'nigdy'}`,
      windowMinutes: 180,
    });
    return out;
  }

  const extrErr = Number(latest.extraction_error_rate_1h ?? 0);
  if (extrErr > 20) {
    out.push({
      key: 'health-extraction-errors',
      severity: 'critical',
      subject: `Błędy ekstrakcji ${extrErr}% w ostatniej godzinie (próg 20%)`,
      body: 'Sprawdź ai_calls (http_status, provider_error_message) i extraction_runs.',
      windowMinutes: 120,
    });
  }

  const extractQueueHigh = ctx.recent.filter(
    (r) =>
      ctx.now.getTime() - new Date(r.captured_at).getTime() <= 2.5 * HOUR && (r.queue_extract ?? 0) > 200,
  );
  if (extractQueueHigh.length >= 2) {
    out.push({
      key: 'health-extract-queue',
      severity: 'warning',
      subject: `Kolejka extract > 200 od ≥ 2 h (teraz ${latest.queue_extract})`,
      body: 'Worker extract nie nadąża albo nie działa.',
      windowMinutes: 240,
    });
  }

  const cost = Number(latest.ai_cost_usd_24h ?? 0);
  if (cost > ctx.dailyBudgetUsd) {
    out.push({
      key: 'health-ai-cost',
      severity: 'warning',
      subject: `Koszt AI 24 h = ${cost.toFixed(2)} USD > budżet ${ctx.dailyBudgetUsd} USD`,
      body: 'Wywołania są blokowane przez budżet dzienny; sprawdź, co zużywa tokeny.',
      windowMinutes: 360,
    });
  }

  if ((latest.sources_active ?? 0) > 0) {
    const last = ctx.lastSourceSnapshotAt;
    if (!last || ctx.now.getTime() - last.getTime() > 12 * HOUR) {
      out.push({
        key: 'health-no-snapshots-12h',
        severity: 'critical',
        subject: '0 nowych snapshotów źródeł w 12 h',
        body: `Aktywne źródła: ${latest.sources_active}. Ostatni snapshot: ${last?.toISOString() ?? 'nigdy'}.`,
        windowMinutes: 360,
      });
    }
  }

  return out;
}
