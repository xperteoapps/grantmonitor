import { requireCronSecret } from '@/lib/http/cron-auth';
import { runWorker, QUEUES, type QueueName } from '@/lib/queue/worker';
import { HANDLERS } from '@/lib/queue/handlers';
import { supabaseAdmin } from '@/lib/supabase/admin';
import { serverEnv } from '@/lib/env';
import { alert } from '@/lib/ops';

// /api/worker/{crawl|parse-doc|extract|enrich|notify} — konsumenci pgmq wywoływani przez Vercel Cron.
export const maxDuration = 300;

function queueFromSlug(slug: string): QueueName | null {
  const q = slug.replace(/-/g, '_');
  return (QUEUES as readonly string[]).includes(q) ? (q as QueueName) : null;
}

async function handle(request: Request, ctx: RouteContext<'/api/worker/[queue]'>): Promise<Response> {
  const denied = requireCronSecret(request);
  if (denied) return denied;
  const { queue: slug } = await ctx.params;
  const queue = queueFromSlug(slug);
  if (!queue) return Response.json({ error: 'unknown_queue' }, { status: 404 });

  const env = serverEnv();
  try {
    const report = await runWorker({
      db: supabaseAdmin(),
      queue,
      handler: HANDLERS[queue],
      budgetMs: env.WORKER_BATCH_SECONDS * 1000,
      jobTimeoutMs: env.WORKER_JOB_TIMEOUT_SECONDS * 1000,
      alert,
    });
    return Response.json(report);
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    await alert({
      key: `worker-crash-${queue}`,
      severity: 'critical',
      subject: `Worker ${queue} nie działa`,
      body: msg,
      windowMinutes: 60,
    });
    return Response.json({ error: 'worker_failed', queue }, { status: 500 });
  }
}

export const GET = handle;
export const POST = handle;
