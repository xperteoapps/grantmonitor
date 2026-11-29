import { requireCronSecret } from '@/lib/http/cron-auth';

// Co 15 min (vercel.json). F0: szkielet. F1: wybór źródeł z next_check_at <= now() → queue_send('crawl').
export const maxDuration = 60;

async function handle(request: Request): Promise<Response> {
  const denied = requireCronSecret(request);
  if (denied) return denied;
  return Response.json({ enqueued: 0, phase: 'F0-skeleton' });
}

export const GET = handle;
export const POST = handle;
