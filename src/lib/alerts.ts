import 'server-only';
import type { SupabaseClient } from '@supabase/supabase-js';
import type { Database } from '@/lib/db/types';
import { sendEmail, type EmailTransport } from '@/lib/email/send';

// Alerty operacyjne do Mata (ALERT_EMAIL_TO) przez Resend, z deduplikacją w alert_log (CLAUDE.md §3.4).
// Ten sam klucz w oknie `windowMinutes` → stłumiony (licznik suppressed_count rośnie).

export type AlertSeverity = 'info' | 'warning' | 'critical';

export type AlertInput = {
  key: string;
  severity: AlertSeverity;
  subject: string;
  body: string;
  windowMinutes?: number;
};

export type AlertDeps = {
  db: SupabaseClient<Database>;
  transport: EmailTransport | null;
  from: string;
  to: string | undefined;
  now?: () => Date;
};

export type AlertResult =
  | { sent: true }
  | { sent: false; reason: 'suppressed' | 'not_configured' | 'send_failed' | 'claim_failed'; error?: string };

const escapeHtml = (s: string) =>
  s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

export async function sendAlert(deps: AlertDeps, input: AlertInput): Promise<AlertResult> {
  const window = input.windowMinutes ?? 60;
  const subject = `[Grant Monitor][${input.severity.toUpperCase()}] ${input.subject}`;

  // Zawsze do logów (Vercel / Sentry) — także gdy e-mail nie wyjdzie
  console.error(`[alert:${input.severity}] ${input.key} — ${input.subject}\n${input.body.slice(0, 1000)}`);

  const claim = await deps.db.rpc('alert_claim', {
    p_key: input.key,
    p_severity: input.severity,
    p_subject: subject,
    p_window_minutes: window,
  });
  if (claim.error) {
    console.error('[alert] alert_claim failed', claim.error.code, claim.error.message);
    return { sent: false, reason: 'claim_failed', error: claim.error.message };
  }
  if (!claim.data) return { sent: false, reason: 'suppressed' };

  if (!deps.transport || !deps.to) {
    const msg = 'ALERT_EMAIL_TO lub RESEND_API_KEY nie ustawione';
    await deps.db.rpc('alert_record_error', { p_key: input.key, p_error: msg });
    return { sent: false, reason: 'not_configured', error: msg };
  }

  const now = (deps.now ?? (() => new Date()))();
  const res = await sendEmail(deps.db, deps.transport, deps.from, {
    kind: 'alert',
    to: deps.to,
    subject,
    text: `${input.body}\n\nKlucz: ${input.key}\nCzas: ${now.toISOString()}`,
    html: `<pre style="font-family:ui-monospace,monospace;white-space:pre-wrap">${escapeHtml(input.body)}</pre><p style="color:#666">Klucz: ${escapeHtml(input.key)} · ${now.toISOString()}</p>`,
    dedupKey: `alert:${input.key}:${now.toISOString().slice(0, 16)}`,
  });
  if (res.status === 'failed') {
    await deps.db.rpc('alert_record_error', { p_key: input.key, p_error: res.error });
    return { sent: false, reason: 'send_failed', error: res.error };
  }
  return { sent: true };
}
