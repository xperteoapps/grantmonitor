// Wrapper Claude na prawdziwej bazie (ai_calls) z atrapą API — bez kosztów.
// Prawdziwe wywołanie Claude: `pnpm ai:selftest` (scripts/ai-selftest.ts).
import Anthropic from '@anthropic-ai/sdk';
import { randomUUID } from 'node:crypto';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  AiBudgetExceededError,
  AiCallError,
  callClaude,
  type AiDeps,
  type MessagesApi,
} from '@/lib/ai/client';
import type { AlertInput } from '@/lib/alerts';
import { serviceClient, sql } from './helpers';

const db = serviceClient();

function okMessage(): Anthropic.Message {
  return {
    id: 'msg_test',
    type: 'message',
    role: 'assistant',
    model: 'claude-haiku-5-5',
    content: [{ type: 'text', text: 'OK', citations: null }],
    stop_reason: 'end_turn',
    stop_sequence: null,
    usage: {
      input_tokens: 1000,
      output_tokens: 200,
      cache_read_input_tokens: 0,
      cache_creation_input_tokens: 0,
    },
    _request_id: 'req_test_ok',
  } as unknown as Anthropic.Message;
}

const apiError = (status: number, type: string, message: string, headers: Record<string, string> = {}) =>
  Anthropic.APIError.generate(
    status,
    { type: 'error', error: { type, message } },
    message,
    new Headers({ 'request-id': `req_${status}`, ...headers }),
  );

let purpose: string;
let alerts: AlertInput[];

function deps(create: MessagesApi['create'], over: Partial<AiDeps> = {}): AiDeps {
  return {
    messages: { create } as MessagesApi,
    db,
    alert: async (a) => {
      alerts.push(a);
      return { sent: true };
    },
    dailyBudgetUsd: 1_000_000,
    sleep: async () => {},
    ...over,
  };
}

const params = { max_tokens: 16, messages: [{ role: 'user' as const, content: 'ping' }] };
const rows = () =>
  db
    .from('ai_calls')
    .select(
      'status, attempt, http_status, provider_error_type, provider_error_message, provider_request_id, input_tokens, output_tokens, cost_usd',
    )
    .eq('purpose', purpose)
    .order('created_at');

beforeEach(() => {
  purpose = `test-${randomUUID().slice(0, 8)}`;
  alerts = [];
});

describe('callClaude → ai_calls', () => {
  it('sukces zapisuje tokeny, koszt i request-id', async () => {
    const r = await callClaude(
      deps(async () => okMessage()),
      { purpose, model: 'claude-haiku-5-5', params },
    );
    // 1000 × 0,10 + 200 × 0,50 = 200 / 1e6 = 0,0002 USD
    expect(r.costUsd).toBe(0.0002);
    const { data } = await rows();
    expect(data).toEqual([
      {
        status: 'ok',
        attempt: 1,
        http_status: 200,
        provider_error_type: null,
        provider_error_message: null,
        provider_request_id: 'req_test_ok',
        input_tokens: 1000,
        output_tokens: 200,
        cost_usd: 0.0002,
      },
    ]);
    expect(alerts).toEqual([]);
  });

  it('401 (błędny klucz) → wiersz z HTTP status i błędem providera + alert, bez retry', async () => {
    const create = vi.fn(async () => {
      throw apiError(401, 'authentication_error', 'invalid x-api-key');
    });
    await expect(
      callClaude(deps(create), { purpose, model: 'claude-haiku-5-5', params }),
    ).rejects.toBeInstanceOf(AiCallError);
    expect(create).toHaveBeenCalledTimes(1);
    const { data } = await rows();
    expect(data).toMatchObject([
      {
        status: 'error',
        http_status: 401,
        provider_error_type: 'authentication_error',
        provider_request_id: 'req_401',
      },
    ]);
    expect(data![0]!.provider_error_message).toContain('invalid x-api-key');
    expect(alerts).toHaveLength(1);
    expect(alerts[0]).toMatchObject({ severity: 'critical', key: 'ai-http-401-authentication_error' });
  });

  it('wyczerpane kredyty (400) → alert natychmiast (lekcja #5)', async () => {
    const create = async () => {
      throw apiError(
        400,
        'invalid_request_error',
        'Your credit balance is too low to access the Anthropic API.',
      );
    };
    await expect(callClaude(deps(create), { purpose, model: 'claude-haiku-5-5', params })).rejects.toThrow(
      /credit/,
    );
    expect(alerts[0]?.subject).toContain('HTTP 400');
  });

  it('429 → retry z backoffem, każda próba ma wiersz, potem sukces', async () => {
    let n = 0;
    const sleeps: number[] = [];
    const create = async () => {
      n++;
      if (n < 3) throw apiError(429, 'rate_limit_error', 'slow down', { 'retry-after': '2' });
      return okMessage();
    };
    await callClaude(deps(create, { sleep: async (ms) => void sleeps.push(ms) }), {
      purpose,
      model: 'claude-haiku-5-5',
      params,
    });
    const { data } = await rows();
    expect(data!.map((r) => [r.status, r.attempt, r.http_status])).toEqual([
      ['error', 1, 429],
      ['error', 2, 429],
      ['ok', 3, 200],
    ]);
    expect(sleeps).toEqual([2000, 2000]);
    expect(alerts).toEqual([]);
  });

  it('529 do wyczerpania prób → wyjątek + alert warning', async () => {
    const create = async () => {
      throw apiError(529, 'overloaded_error', 'Overloaded');
    };
    await expect(
      callClaude(deps(create, { maxAttempts: 3 }), { purpose, model: 'claude-haiku-5-5', params }),
    ).rejects.toMatchObject({ retryable: true, httpStatus: 529 });
    expect((await rows()).data).toHaveLength(3);
    expect(alerts[0]).toMatchObject({ severity: 'warning', key: 'ai-retries-exhausted-529' });
  });

  it('przekroczony budżet dzienny → blokada, wiersz budget_blocked, alert', async () => {
    await sql(
      `insert into public.ai_calls (purpose, model, status, cost_usd) values ($1, 'claude-haiku-5-5', 'ok', 0.5)`,
      [`${purpose}-seed`],
    );
    const create = vi.fn(async () => okMessage());
    await expect(
      callClaude(deps(create, { dailyBudgetUsd: 0.000001 }), { purpose, model: 'claude-haiku-5-5', params }),
    ).rejects.toBeInstanceOf(AiBudgetExceededError);
    expect(create).not.toHaveBeenCalled();
    expect((await rows()).data).toMatchObject([{ status: 'budget_blocked' }]);
    expect(alerts[0]).toMatchObject({ key: 'ai-daily-budget-exceeded', severity: 'critical' });
  });
});
