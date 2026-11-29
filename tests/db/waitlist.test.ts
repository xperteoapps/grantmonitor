// RPC listy oczekujących (migracja 0003): jedna transakcja, zgoda z wersją, idempotencja, rate-limit.
import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { beforeAll, describe, expect, it } from 'vitest';
import { serviceClient } from './helpers';

const svc = serviceClient();
const sha = (s: string) => createHash('sha256').update(s).digest('hex');
let consentTextId: string;

beforeAll(async () => {
  const r = await svc
    .from('consent_texts')
    .select('id')
    .eq('consent_type', 'marketing_email')
    .eq('version', 'waitlist-2026-12-v1')
    .single();
  expect(r.error).toBeNull();
  consentTextId = r.data!.id;
});

function args(over: Partial<Record<string, unknown>> = {}) {
  return {
    p_email: `Waitlist+${randomUUID()}@Example.TEST`,
    p_consent_text_id: consentTextId,
    p_token_hash: sha(randomBytes(32).toString('hex')),
    p_ip_hash: sha(randomUUID()),
    p_user_agent: 'vitest',
    p_idempotency_key: randomUUID(),
    ...over,
  } as {
    p_email: string;
    p_consent_text_id: string;
    p_token_hash: string;
    p_ip_hash: string;
    p_user_agent: string;
    p_idempotency_key: string;
    p_max_per_hour?: number;
  };
}

describe('waitlist_subscribe', () => {
  it('zapisuje subskrypcję (e-mail znormalizowany) i zgodę z consent_text_id', async () => {
    const a = args();
    const r = await svc.rpc('waitlist_subscribe', a);
    expect(r.error).toBeNull();
    expect(r.data![0]).toMatchObject({ status: 'pending', send_email: true });
    const email = a.p_email.toLowerCase();
    const sub = await svc
      .from('alert_subscriptions')
      .select('email, source, confirmed_at')
      .eq('email', email)
      .single();
    expect(sub.data).toEqual({ email, source: 'waitlist', confirmed_at: null });
    const c = await svc.from('consents').select('consent_text_id, granted, ip_hash').eq('email', email);
    expect(c.data).toEqual([{ consent_text_id: consentTextId, granted: true, ip_hash: a.p_ip_hash }]);
  });

  it('ten sam klucz idempotencji → duplicate, bez drugiej zgody', async () => {
    const a = args();
    await svc.rpc('waitlist_subscribe', a);
    const r = await svc.rpc('waitlist_subscribe', a);
    expect(r.data![0]!.status).toBe('duplicate');
    const c = await svc.from('consents').select('id').eq('email', a.p_email.toLowerCase());
    expect(c.data).toHaveLength(1);
  });

  it('rate-limit per IP-hash', async () => {
    const ip = sha(randomUUID());
    const statuses: string[] = [];
    for (let i = 0; i < 4; i++) {
      const r = await svc.rpc('waitlist_subscribe', args({ p_ip_hash: ip, p_max_per_hour: 3 }));
      statuses.push(r.data![0]!.status);
    }
    expect(statuses).toEqual(['pending', 'pending', 'pending', 'rate_limited']);
  });

  it('odrzuca zły e-mail i zgodę innego typu', async () => {
    expect((await svc.rpc('waitlist_subscribe', args({ p_email: 'nie-email' }))).data![0]!.status).toBe(
      'invalid_email',
    );
    const other = await svc
      .from('consent_texts')
      .insert({ consent_type: 'data_processing', version: `t-${randomUUID()}`, body: 'test' })
      .select('id')
      .single();
    expect(
      (await svc.rpc('waitlist_subscribe', args({ p_consent_text_id: other.data!.id }))).data![0]!.status,
    ).toBe('invalid_consent');
  });
});

describe('waitlist_confirm / waitlist_unsubscribe', () => {
  it('potwierdza tokenem, drugi raz → already_confirmed, ponowny zapis nie wysyła e-maila', async () => {
    const token = randomBytes(32).toString('hex');
    const a = args({ p_token_hash: sha(token) });
    await svc.rpc('waitlist_subscribe', a);
    expect((await svc.rpc('waitlist_confirm', { p_token_hash: sha(token) })).data).toBe('confirmed');
    expect((await svc.rpc('waitlist_confirm', { p_token_hash: sha(token) })).data).toBe('invalid');
    const again = await svc.rpc('waitlist_subscribe', args({ p_email: a.p_email }));
    expect(again.data![0]).toMatchObject({ status: 'already_confirmed', send_email: false });
  });

  it('wygasły token → expired', async () => {
    const token = randomBytes(32).toString('hex');
    const a = args({ p_token_hash: sha(token) });
    await svc.rpc('waitlist_subscribe', a);
    await svc
      .from('alert_subscriptions')
      .update({ confirm_expires_at: new Date(Date.now() - 1000).toISOString() })
      .eq('email', a.p_email.toLowerCase());
    expect((await svc.rpc('waitlist_confirm', { p_token_hash: sha(token) })).data).toBe('expired');
  });

  it('wypisanie dopisuje zgodę granted=false (append-only)', async () => {
    const a = args();
    await svc.rpc('waitlist_subscribe', a);
    const email = a.p_email.toLowerCase();
    const sub = await svc.from('alert_subscriptions').select('unsubscribe_token').eq('email', email).single();
    expect(
      (await svc.rpc('waitlist_unsubscribe', { p_unsubscribe_token: sub.data!.unsubscribe_token })).data,
    ).toBe('unsubscribed');
    const c = await svc.from('consents').select('granted').eq('email', email).order('created_at');
    expect(c.data!.map((x) => x.granted)).toEqual([true, false]);
  });
});
