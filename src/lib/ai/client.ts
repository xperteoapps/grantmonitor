import 'server-only';
import Anthropic from '@anthropic-ai/sdk';
import type { SupabaseClient } from '@supabase/supabase-js';
import type { Database } from '@/lib/db/types';
import type { AlertInput, AlertResult } from '@/lib/alerts';
import { costUsd } from '@/lib/ai/pricing';

// Wrapper Claude (CLAUDE.md §3.4, lekcja #5):
// - KAŻDA próba (sukces i błąd) zapisuje wiersz w ai_calls: model, tokeny, koszt, latencja, HTTP status,
//   typ i treść błędu providera, request-id, numer próby;
// - retry 408/409/429/5xx/529 i błędów połączenia z wykładniczym backoffem (+ retry-after);
// - 4xx bez retry → wyjątek + alert natychmiast (np. wyczerpane kredyty = 400 invalid_request_error);
// - dzienny budżet AI_DAILY_BUDGET_USD → po przekroczeniu wyjątek + alert (worker przechodzi w tryb tylko-triage).
// ID modeli wyłącznie z env (ANTHROPIC_MODEL_*), nigdy na sztywno w kodzie wywołującym.

// Wąski interfejs (prawdziwe client.messages spełnia go strukturalnie; testy podają atrapę).
export type MessagesApi = {
  create(params: Anthropic.MessageCreateParamsNonStreaming): Promise<Anthropic.Message>;
};

export type AiDeps = {
  messages: MessagesApi;
  db: SupabaseClient<Database>;
  alert: (input: AlertInput) => Promise<AlertResult>;
  dailyBudgetUsd: number;
  maxAttempts?: number;
  sleep?: (ms: number) => Promise<void>;
  now?: () => number;
};

export type AiCallInput = {
  purpose: string;
  model: string;
  promptVersion?: string;
  refTable?: string;
  refId?: string;
  params: Omit<Anthropic.MessageCreateParamsNonStreaming, 'model' | 'stream'>;
};

export class AiCallError extends Error {
  constructor(
    message: string,
    readonly httpStatus: number | null,
    readonly providerErrorType: string | null,
    readonly retryable: boolean,
  ) {
    super(message);
    this.name = 'AiCallError';
  }
}

export class AiBudgetExceededError extends Error {
  constructor(
    readonly spentUsd: number,
    readonly budgetUsd: number,
  ) {
    super(`Dzienny budżet AI przekroczony: ${spentUsd.toFixed(2)} / ${budgetUsd} USD`);
    this.name = 'AiBudgetExceededError';
  }
}

const RETRYABLE = new Set([408, 409, 429, 500, 502, 503, 504, 529]);

export function isRetryable(status: number | null | undefined): boolean {
  if (status === null || status === undefined) return true; // błąd połączenia / timeout
  return RETRYABLE.has(status) || status >= 500;
}

export function backoffMs(attempt: number, retryAfterHeader: string | null): number {
  if (retryAfterHeader) {
    const sec = Number(retryAfterHeader);
    if (Number.isFinite(sec) && sec >= 0) return Math.min(sec * 1000, 60_000);
  }
  const base = Math.min(500 * 2 ** (attempt - 1), 30_000);
  return base + Math.floor(Math.random() * 250);
}

type AiCallRow = Database['public']['Tables']['ai_calls']['Insert'];

async function logCall(db: SupabaseClient<Database>, row: AiCallRow): Promise<string | null> {
  const r = await db.from('ai_calls').insert(row).select('id').single();
  if (r.error) {
    // brak logu to też awaria — głośno do logów (nie przerywamy odpowiedzi modelu)
    console.error('[ai] ai_calls insert failed', r.error.code, r.error.message);
    return null;
  }
  return r.data.id;
}

export type AiCallResult = { message: Anthropic.Message; aiCallId: string | null; costUsd: number | null };

export async function callClaude(deps: AiDeps, input: AiCallInput): Promise<AiCallResult> {
  const maxAttempts = deps.maxAttempts ?? 4;
  const sleep = deps.sleep ?? ((ms: number) => new Promise((r) => setTimeout(r, ms)));
  const now = deps.now ?? (() => Date.now());
  const base: AiCallRow = {
    purpose: input.purpose,
    model: input.model,
    prompt_version: input.promptVersion ?? null,
    ref_table: input.refTable ?? null,
    ref_id: input.refId ?? null,
  };

  // Budżet dzienny
  const spent = await deps.db.rpc('ai_cost_today_usd');
  if (spent.error) throw new Error(`ai_cost_today_usd failed: ${spent.error.message}`);
  const spentUsd = Number(spent.data ?? 0);
  if (spentUsd >= deps.dailyBudgetUsd) {
    await logCall(deps.db, {
      ...base,
      status: 'budget_blocked',
      provider_error_message: 'daily budget exceeded',
    });
    await deps.alert({
      key: 'ai-daily-budget-exceeded',
      severity: 'critical',
      subject: `Przekroczony dzienny budżet AI (${spentUsd.toFixed(2)} / ${deps.dailyBudgetUsd} USD)`,
      body: `Wywołania Claude są blokowane do końca doby UTC.\nCel: ${input.purpose}, model: ${input.model}.`,
      windowMinutes: 360,
    });
    throw new AiBudgetExceededError(spentUsd, deps.dailyBudgetUsd);
  }

  for (let attempt = 1; ; attempt++) {
    const started = now();
    try {
      const message = await deps.messages.create({ ...input.params, model: input.model, stream: false });
      const latency = now() - started;
      const usage = message.usage;
      const cost = costUsd(input.model, usage);
      if (cost === null)
        console.warn(`[ai] brak ceny dla modelu ${input.model} — uzupełnij src/lib/ai/pricing.ts`);
      const id = await logCall(deps.db, {
        ...base,
        status: 'ok',
        attempt,
        http_status: 200,
        provider_request_id: (message as { _request_id?: string | null })._request_id ?? null,
        input_tokens: usage.input_tokens,
        output_tokens: usage.output_tokens,
        cache_read_tokens: usage.cache_read_input_tokens ?? 0,
        cache_write_tokens: usage.cache_creation_input_tokens ?? 0,
        cost_usd: cost,
        latency_ms: latency,
      });
      return { message, aiCallId: id, costUsd: cost };
    } catch (err) {
      const latency = now() - started;
      const isApi = err instanceof Anthropic.APIError;
      const status = isApi ? ((err.status as number | undefined) ?? null) : null;
      const type = isApi ? (err.type ?? err.name) : err instanceof Error ? err.name : 'unknown';
      const message = err instanceof Error ? err.message : String(err);
      const requestId = isApi ? (err.requestID ?? null) : null;
      await logCall(deps.db, {
        ...base,
        status: 'error',
        attempt,
        http_status: status,
        provider_error_type: type,
        provider_error_message: message.slice(0, 2000),
        provider_request_id: requestId,
        latency_ms: latency,
      });

      const retryable = isRetryable(status);
      if (retryable && attempt < maxAttempts) {
        const retryAfter = isApi && err.headers ? err.headers.get('retry-after') : null;
        await sleep(backoffMs(attempt, retryAfter));
        continue;
      }

      if (!retryable) {
        await deps.alert({
          key: `ai-http-${status ?? 'unknown'}-${type}`,
          severity: 'critical',
          subject: `Claude API: HTTP ${status} ${type}`,
          body: `Wywołanie Claude zakończone błędem bez ponawiania.\nCel: ${input.purpose}\nModel: ${input.model}\nHTTP: ${status}\nTyp: ${type}\nKomunikat: ${message}\nRequest-ID: ${requestId ?? '-'}`,
          windowMinutes: 60,
        });
      } else {
        await deps.alert({
          key: `ai-retries-exhausted-${status ?? 'network'}`,
          severity: 'warning',
          subject: `Claude API: ${maxAttempts} nieudanych prób (HTTP ${status ?? 'brak'})`,
          body: `Cel: ${input.purpose}\nModel: ${input.model}\nOstatni błąd: ${type}: ${message}`,
          windowMinutes: 60,
        });
      }
      throw new AiCallError(message, status, type, retryable);
    }
  }
}
