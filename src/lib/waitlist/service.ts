import 'server-only';
import { z } from 'zod';
import type { SupabaseClient } from '@supabase/supabase-js';
import type { Database } from '@/lib/db/types';
import { randomToken, sha256Hex } from '@/lib/crypto';
import { sendEmail, type EmailTransport } from '@/lib/email/send';
import { confirmEmail } from '@/lib/waitlist/emails';

// Zapis na listę „Wkrótce” (CLAUDE.md §3.12): honeypot, normalizacja, zgoda (niezaznaczona domyślnie),
// rate-limit + idempotencja + zgoda w jednej transakcji (RPC waitlist_subscribe).

export const waitlistInput = z.object({
  email: z.string().trim().toLowerCase().max(254).pipe(z.email()),
  consent: z.literal(true, { error: 'Zgoda jest wymagana' }),
  consentTextId: z.uuid(),
  idempotencyKey: z.uuid(),
  /** honeypot — pole niewidoczne dla ludzi; boty je wypełniają */
  website: z.string().max(0).optional().default(''),
});

export type WaitlistOutcome =
  | 'pending'
  | 'already_confirmed'
  | 'duplicate'
  | 'rate_limited'
  | 'too_many_attempts'
  | 'invalid_email'
  | 'invalid_consent'
  | 'honeypot';

export type WaitlistDeps = {
  db: SupabaseClient<Database>;
  transport: EmailTransport | null;
  from: string;
  siteUrl: string;
  maxPerHour: number;
};

export async function subscribeToWaitlist(
  deps: WaitlistDeps,
  raw: Record<string, unknown>,
  meta: { ipHash: string; userAgent: string },
): Promise<{ outcome: WaitlistOutcome; emailStatus?: string }> {
  // honeypot najpierw — bez zapisu czegokolwiek
  if (typeof raw.website === 'string' && raw.website.length > 0) return { outcome: 'honeypot' };
  const parsed = waitlistInput.safeParse(raw);
  if (!parsed.success) {
    const path = parsed.error.issues[0]?.path[0];
    return { outcome: path === 'consent' || path === 'consentTextId' ? 'invalid_consent' : 'invalid_email' };
  }
  const input = parsed.data;
  // bez transportu e-mail nie zapisujemy nic (inaczej zapis „pending” bez szansy na potwierdzenie)
  if (!deps.transport) throw new Error('RESEND_API_KEY nie ustawiony — nie mogę wysłać potwierdzenia');
  const token = randomToken();

  const r = await deps.db.rpc('waitlist_subscribe', {
    p_email: input.email,
    p_consent_text_id: input.consentTextId,
    p_token_hash: sha256Hex(token),
    p_ip_hash: meta.ipHash,
    p_user_agent: meta.userAgent,
    p_idempotency_key: input.idempotencyKey,
    p_max_per_hour: deps.maxPerHour,
  });
  if (r.error) throw new Error(`waitlist_subscribe failed: ${r.error.code} ${r.error.message}`);
  const row = r.data[0];
  if (!row) throw new Error('waitlist_subscribe returned no row');
  const outcome = row.status as WaitlistOutcome;

  if (!row.send_email) return { outcome };

  const link = `${deps.siteUrl}/potwierdz?token=${token}`;
  const mail = confirmEmail(link);
  const sent = await sendEmail(deps.db, deps.transport, deps.from, {
    kind: 'waitlist_confirm',
    to: input.email,
    subject: mail.subject,
    html: mail.html,
    text: mail.text,
    dedupKey: `waitlist-confirm:${row.subscription_id}:${sha256Hex(token).slice(0, 16)}`,
  });
  if (sent.status === 'failed') throw new Error(`Wysyłka potwierdzenia nieudana: ${sent.error}`);
  return { outcome, emailStatus: sent.status };
}
