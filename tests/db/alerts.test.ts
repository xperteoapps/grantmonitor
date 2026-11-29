// Alerty: deduplikacja w alert_log + log wysyłki w email_deliveries (atrapa transportu Resend).
import { randomUUID } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { sendAlert, type AlertDeps } from '@/lib/alerts';
import type { EmailTransport } from '@/lib/email/send';
import { serviceClient } from './helpers';

const db = serviceClient();

function transport(fail = false) {
  const sent: string[] = [];
  const t: EmailTransport = {
    async send(msg) {
      sent.push(msg.subject);
      return fail
        ? { id: null, error: { name: 'validation_error', message: 'domain not verified', statusCode: 403 } }
        : { id: `re_${randomUUID()}`, error: null };
    },
  };
  return { t, sent };
}

const deps = (t: EmailTransport | null, to: string | undefined = 'ops@example.test'): AlertDeps => ({
  db,
  transport: t,
  from: 'Grant Monitor <test@example.test>',
  to,
});

describe('sendAlert', () => {
  it('wysyła pierwszy, tłumi powtórki w oknie i liczy je', async () => {
    const key = `test-${randomUUID()}`;
    const { t, sent } = transport();
    const a = { key, severity: 'critical' as const, subject: 'Test', body: 'treść <b>', windowMinutes: 60 };
    expect(await sendAlert(deps(t), a)).toEqual({ sent: true });
    expect(await sendAlert(deps(t), a)).toEqual({ sent: false, reason: 'suppressed' });
    expect(await sendAlert(deps(t), a)).toEqual({ sent: false, reason: 'suppressed' });
    expect(sent).toEqual(['[Grant Monitor][CRITICAL] Test']);
    const log = await db.from('alert_log').select('suppressed_count').eq('dedup_key', key).single();
    expect(log.data!.suppressed_count).toBe(2);
    const del = await db.from('email_deliveries').select('status, kind').like('dedup_key', `alert:${key}:%`);
    expect(del.data).toEqual([{ status: 'sent', kind: 'alert' }]);
  });

  it('błąd Resend → zapis błędu (HTTP + komunikat), wynik send_failed', async () => {
    const key = `test-${randomUUID()}`;
    const { t } = transport(true);
    const r = await sendAlert(deps(t), { key, severity: 'warning', subject: 'X', body: 'Y' });
    expect(r).toMatchObject({ sent: false, reason: 'send_failed' });
    const del = await db
      .from('email_deliveries')
      .select('status, error_message')
      .like('dedup_key', `alert:${key}:%`)
      .single();
    expect(del.data).toEqual({
      status: 'failed',
      error_message: 'HTTP 403 validation_error: domain not verified',
    });
    const log = await db.from('alert_log').select('last_error').eq('dedup_key', key).single();
    expect(log.data!.last_error).toContain('domain not verified');
  });

  it('brak konfiguracji → not_configured (głośno, nie cicho)', async () => {
    const r = await sendAlert(deps(null, undefined), {
      key: `test-${randomUUID()}`,
      severity: 'info',
      subject: 'a',
      body: 'b',
    });
    expect(r).toMatchObject({ sent: false, reason: 'not_configured' });
  });
});
