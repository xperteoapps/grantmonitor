import { requireCronSecret } from '@/lib/http/cron-auth';
import { supabaseAdmin } from '@/lib/supabase/admin';
import { alert } from '@/lib/ops';

// Co 15 min (vercel.json): należne źródła (active + scope_approved + next_check_at <= now) → kolejka crawl.
export const maxDuration = 60;

async function handle(request: Request): Promise<Response> {
  const denied = requireCronSecret(request);
  if (denied) return denied;
  const r = await supabaseAdmin().rpc('enqueue_due_sources', { p_limit: 50 });
  if (r.error) {
    await alert({ key: 'schedule-crawl-failed', severity: 'critical', subject: 'Planowanie crawla nie działa', body: r.error.message });
    return Response.json({ error: 'enqueue_failed' }, { status: 500 });
  }
  return Response.json({ enqueued: r.data });
}

export const GET = handle;
export const POST = handle;
