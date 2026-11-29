import 'server-only';
import { serverEnv } from '@/lib/env';
import { supabaseAdmin } from '@/lib/supabase/admin';
import { resendTransport } from '@/lib/email/send';
import type { WaitlistDeps } from '@/lib/waitlist/service';

export function defaultWaitlistDeps(): WaitlistDeps {
  const env = serverEnv();
  return {
    db: supabaseAdmin(),
    transport: env.RESEND_API_KEY ? resendTransport(env.RESEND_API_KEY) : null,
    from: env.RESEND_FROM,
    siteUrl: env.NEXT_PUBLIC_SITE_URL.replace(/\/$/, ''),
    maxPerHour: env.RATE_LIMIT_WAITLIST_PER_HOUR,
  };
}
