import 'server-only';
import { supabaseAdmin } from '@/lib/supabase/admin';
import { serverEnv } from '@/lib/env';
import { resendTransport } from '@/lib/email/send';
import { sendAlert, type AlertDeps, type AlertInput } from '@/lib/alerts';

// Zależności produkcyjne (fabryki) — testy podają własne.
export function defaultAlertDeps(): AlertDeps {
  const env = serverEnv();
  return {
    db: supabaseAdmin(),
    transport: env.RESEND_API_KEY ? resendTransport(env.RESEND_API_KEY) : null,
    from: env.RESEND_FROM,
    to: env.ALERT_EMAIL_TO,
  };
}

export function alert(input: AlertInput) {
  return sendAlert(defaultAlertDeps(), input);
}
