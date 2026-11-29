import { clientIp, hashIp } from '@/lib/crypto';
import { serverEnv } from '@/lib/env';
import { alert } from '@/lib/ops';
import { subscribeToWaitlist, type WaitlistOutcome } from '@/lib/waitlist/service';
import { defaultWaitlistDeps } from '@/lib/waitlist/default';

// POST /api/public/waitlist — JSON. Honeypot → 202 bez zapisu (bot nie dostaje sygnału).
const STATUS: Record<WaitlistOutcome, number> = {
  pending: 202,
  already_confirmed: 202,
  duplicate: 202,
  honeypot: 202,
  rate_limited: 429,
  too_many_attempts: 429,
  invalid_email: 400,
  invalid_consent: 400,
};

export async function POST(request: Request): Promise<Response> {
  let body: Record<string, unknown>;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return Response.json({ status: 'invalid_email' }, { status: 400 });
  }
  try {
    const env = serverEnv();
    const ipHash = hashIp(clientIp(request.headers), env.IP_HASH_SALT);
    const r = await subscribeToWaitlist(defaultWaitlistDeps(), body, {
      ipHash,
      userAgent: request.headers.get('user-agent') ?? '',
    });
    // honeypot udaje sukces
    const status = r.outcome === 'honeypot' ? 'pending' : r.outcome;
    return Response.json({ status }, { status: STATUS[r.outcome] });
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    console.error('[waitlist] failed:', msg);
    await alert({
      key: 'waitlist-failed',
      severity: 'critical',
      subject: 'Zapis na listę nie działa',
      body: msg,
    }).catch(() => {});
    return Response.json({ status: 'error' }, { status: 500 });
  }
}
