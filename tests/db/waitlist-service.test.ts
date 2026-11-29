// Pełny tor zapisu na listę (serwis + RPC + email_deliveries) z atrapą transportu Resend.
import { randomUUID } from 'node:crypto';
import { beforeAll, describe, expect, it } from 'vitest';
import { subscribeToWaitlist, type WaitlistDeps } from '@/lib/waitlist/service';
import type { EmailTransport } from '@/lib/email/send';
import { serviceClient } from './helpers';

const db = serviceClient();
let consentTextId: string;
const sent: Array<{ to: string; text: string }> = [];
const transport: EmailTransport = {
  async send(m) {
    sent.push({ to: m.to, text: m.text });
    return { id: `re_${randomUUID()}`, error: null };
  },
};
const deps = (t: EmailTransport | null = transport): WaitlistDeps => ({
  db,
  transport: t,
  from: 'test@example.test',
  siteUrl: 'https://grantmonitor.pl',
  maxPerHour: 50,
});
const meta = () => ({ ipHash: randomUUID().replace(/-/g, '') + 'aa', userAgent: 'vitest' });

beforeAll(async () => {
  const r = await db.from('consent_texts').select('id').eq('version', 'waitlist-2026-12-v1').single();
  consentTextId = r.data!.id;
});

describe('subscribeToWaitlist', () => {
  it('pending → e-mail z linkiem /potwierdz?token=…, log w email_deliveries', async () => {
    const email = `ws+${randomUUID()}@example.test`;
    const r = await subscribeToWaitlist(
      deps(),
      { email, consent: true, consentTextId, idempotencyKey: randomUUID() },
      meta(),
    );
    expect(r).toEqual({ outcome: 'pending', emailStatus: 'sent' });
    const mail = sent.find((s) => s.to === email)!;
    expect(mail.text).toMatch(/https:\/\/grantmonitor\.pl\/potwierdz\?token=[0-9a-f]{64}/);
    const d = await db.from('email_deliveries').select('kind, status').eq('recipient', email).single();
    expect(d.data).toEqual({ kind: 'waitlist_confirm', status: 'sent' });
  });

  it('honeypot → bez zapisu i bez e-maila', async () => {
    const email = `ws+${randomUUID()}@example.test`;
    const before = sent.length;
    const r = await subscribeToWaitlist(
      deps(),
      { email, consent: true, consentTextId, idempotencyKey: randomUUID(), website: 'x' },
      meta(),
    );
    expect(r.outcome).toBe('honeypot');
    expect(sent.length).toBe(before);
    expect((await db.from('consents').select('id').eq('email', email)).data).toEqual([]);
  });

  it('brak zgody → invalid_consent, bez zapisu', async () => {
    const email = `ws+${randomUUID()}@example.test`;
    const r = await subscribeToWaitlist(
      deps(),
      { email, consent: false, consentTextId, idempotencyKey: randomUUID() },
      meta(),
    );
    expect(r.outcome).toBe('invalid_consent');
    expect((await db.from('consents').select('id').eq('email', email)).data).toEqual([]);
  });

  it('brak transportu e-mail → wyjątek PRZED zapisem', async () => {
    const email = `ws+${randomUUID()}@example.test`;
    await expect(
      subscribeToWaitlist(
        deps(null),
        { email, consent: true, consentTextId, idempotencyKey: randomUUID() },
        meta(),
      ),
    ).rejects.toThrow(/RESEND_API_KEY/);
    expect((await db.from('consents').select('id').eq('email', email)).data).toEqual([]);
  });
});
