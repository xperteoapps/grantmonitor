import 'server-only';
import { Resend } from 'resend';
import type { SupabaseClient } from '@supabase/supabase-js';
import type { Database } from '@/lib/db/types';

// Wysyłka e-mail przez Resend z logiem w email_deliveries (CLAUDE.md §3.4: status, błąd providera).
// dedup_key jest UNIQUE — drugi raz ta sama wiadomość nie wyjdzie.

export type EmailMessage = {
  kind: string;
  to: string;
  subject: string;
  html: string;
  text: string;
  dedupKey: string;
};

export type EmailResult =
  | { status: 'sent'; providerMessageId: string | null }
  | { status: 'duplicate' }
  | { status: 'failed'; error: string; httpStatus: number | null };

export interface EmailTransport {
  send(
    msg: EmailMessage & { from: string },
  ): Promise<{
    id: string | null;
    error: { message: string; statusCode: number | null; name: string } | null;
  }>;
}

export function resendTransport(apiKey: string): EmailTransport {
  const resend = new Resend(apiKey);
  return {
    async send(msg) {
      const r = await resend.emails.send(
        { from: msg.from, to: msg.to, subject: msg.subject, html: msg.html, text: msg.text },
        { idempotencyKey: msg.dedupKey.slice(0, 256) },
      );
      if (r.error) {
        const e = r.error as { message: string; name: string; statusCode?: number | null };
        return { id: null, error: { message: e.message, name: e.name, statusCode: e.statusCode ?? null } };
      }
      return { id: r.data?.id ?? null, error: null };
    },
  };
}

export async function sendEmail(
  db: SupabaseClient<Database>,
  transport: EmailTransport,
  from: string,
  msg: EmailMessage,
): Promise<EmailResult> {
  const ins = await db
    .from('email_deliveries')
    .insert({ kind: msg.kind, recipient: msg.to, dedup_key: msg.dedupKey, status: 'queued' })
    .select('id')
    .single();
  if (ins.error) {
    if (ins.error.code === '23505') return { status: 'duplicate' };
    throw new Error(`email_deliveries insert failed: ${ins.error.code} ${ins.error.message}`);
  }
  const id = ins.data.id;

  let result: EmailResult;
  try {
    const r = await transport.send({ ...msg, from });
    result = r.error
      ? { status: 'failed', error: `${r.error.name}: ${r.error.message}`, httpStatus: r.error.statusCode }
      : { status: 'sent', providerMessageId: r.id };
  } catch (e) {
    result = { status: 'failed', error: e instanceof Error ? e.message : String(e), httpStatus: null };
  }

  const upd = await db
    .from('email_deliveries')
    .update(
      result.status === 'sent'
        ? { status: 'sent', provider_message_id: result.providerMessageId }
        : {
            status: 'failed',
            error_message:
              `${result.status === 'failed' && result.httpStatus ? `HTTP ${result.httpStatus} ` : ''}${
                result.status === 'failed' ? result.error : ''
              }`.slice(0, 1000),
          },
    )
    .eq('id', id);
  if (upd.error) console.error('[email] email_deliveries update failed', upd.error.code, upd.error.message);
  return result;
}
