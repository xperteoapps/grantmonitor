import { requireCronSecret } from '@/lib/http/cron-auth';

// Codziennie 05:30 UTC (vercel.json). F0: szkielet. Digest alertów naborów — F2/F3.
export const maxDuration = 60;

async function handle(request: Request): Promise<Response> {
  const denied = requireCronSecret(request);
  if (denied) return denied;
  return Response.json({ sent: 0, phase: 'F0-skeleton' });
}

export const GET = handle;
export const POST = handle;
