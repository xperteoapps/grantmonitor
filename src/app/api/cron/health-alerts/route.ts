import { requireCronSecret } from '@/lib/http/cron-auth';
import { supabaseAdmin } from '@/lib/supabase/admin';
import { serverEnv } from '@/lib/env';
import { alert } from '@/lib/ops';
import { evaluateHealth } from '@/lib/health/evaluate';

// Co godzinę o :10 (po snapshocie pg_cron o :05) — progi z docs/01 §6.
export const maxDuration = 60;

async function handle(request: Request): Promise<Response> {
  const denied = requireCronSecret(request);
  if (denied) return denied;
  const db = supabaseAdmin();
  const now = new Date();
  const recent = await db
    .from('pipeline_health')
    .select('*')
    .gte('captured_at', new Date(now.getTime() - 3 * 3600_000).toISOString())
    .order('captured_at', { ascending: false });
  if (recent.error) {
    await alert({
      key: 'health-read-failed',
      severity: 'critical',
      subject: 'Nie mogę odczytać pipeline_health',
      body: recent.error.message,
    });
    return Response.json({ error: 'read_failed' }, { status: 500 });
  }
  const snap = await db
    .from('source_snapshots')
    .select('captured_at')
    .order('captured_at', { ascending: false })
    .limit(1);
  const alerts = evaluateHealth({
    now,
    recent: recent.data,
    dailyBudgetUsd: serverEnv().AI_DAILY_BUDGET_USD,
    lastSourceSnapshotAt: snap.data?.[0] ? new Date(snap.data[0].captured_at) : null,
  });
  const results = [];
  for (const a of alerts) results.push({ key: a.key, ...(await alert(a)) });
  return Response.json({ checked: recent.data.length, alerts: results });
}

export const GET = handle;
export const POST = handle;
