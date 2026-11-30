import { describe, expect, it } from 'vitest';
import type { AlertInput, AlertResult } from '@/lib/alerts';
import { embedTexts } from '@/lib/ai/embed';
import { serviceClient, sql } from './helpers';

const db = serviceClient();
const vec = () => Array.from({ length: 1024 }, () => 0.01);

function deps(responses: Array<() => Response>) {
  const alerts: AlertInput[] = [];
  let i = 0;
  return {
    alerts,
    d: {
      apiKey: 'test-key',
      model: 'voyage-3.5',
      db,
      dailyBudgetUsd: 1000,
      sleep: async () => {},
      alert: async (a: AlertInput): Promise<AlertResult> => (alerts.push(a), { sent: true } as AlertResult),
      fetchImpl: (async () => responses[Math.min(i++, responses.length - 1)]!()) as typeof fetch,
    },
  };
}

async function calls(refId: string) {
  return (
    await sql<{ status: string; http_status: number | null; attempt: number; input_tokens: number | null; cost_usd: string | null }>(
      `select status, http_status, attempt, input_tokens, cost_usd::text from public.ai_calls where purpose = 'embed' and ref_id = $1 order by created_at, attempt`,
      [refId],
    )
  ).rows;
}

describe('embedTexts (Voyage)', () => {
  it('429 → retry → ok; każda próba w ai_calls z tokenami i kosztem', async () => {
    const ref = crypto.randomUUID();
    const { d, alerts } = deps([
      () => new Response('rate limited', { status: 429, headers: { 'retry-after': '0' } }),
      () => Response.json({ data: [{ embedding: vec(), index: 1 }, { embedding: vec(), index: 0 }], usage: { total_tokens: 1000 } }),
    ]);
    const v = await embedTexts(d, ['a', 'b'], { table: 'documents', id: ref });
    expect(v).toHaveLength(2);
    expect(alerts).toHaveLength(0);
    expect(await calls(ref)).toEqual([
      { status: 'error', http_status: 429, attempt: 1, input_tokens: null, cost_usd: null },
      { status: 'ok', http_status: 200, attempt: 2, input_tokens: 1000, cost_usd: '0.00006' },
    ]);
  });

  it('401 (zły klucz) → bez retry, alert krytyczny', async () => {
    const ref = crypto.randomUUID();
    const { d, alerts } = deps([() => new Response('{"detail":"invalid key"}', { status: 401 })]);
    await expect(embedTexts(d, ['a'], { table: 'documents', id: ref })).rejects.toMatchObject({ httpStatus: 401, retryable: false });
    expect(alerts.map((a) => [a.key, a.severity])).toEqual([['voyage-http-401', 'critical']]);
    expect((await calls(ref)).map((c) => c.attempt)).toEqual([1]);
  });

  it('zły wymiar wektora → błąd, nie zapis śmieci', async () => {
    const ref = crypto.randomUUID();
    const { d } = deps([() => Response.json({ data: [{ embedding: [1, 2, 3], index: 0 }], usage: { total_tokens: 5 } })]);
    await expect(embedTexts(d, ['a'], { table: 'documents', id: ref })).rejects.toThrow(/1024/);
  });
});
