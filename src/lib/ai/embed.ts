import 'server-only';
import type { SupabaseClient } from '@supabase/supabase-js';
import type { Database } from '@/lib/db/types';
import type { AlertInput, AlertResult } from '@/lib/alerts';
import { AiBudgetExceededError, AiCallError, backoffMs, isRetryable } from '@/lib/ai/client';
import { embedCostUsd } from '@/lib/ai/pricing';

// Embeddingi Voyage AI (ADR-004: voyage-3.5, 1024 wymiary). Te same zasady co callClaude (CLAUDE.md §3.4):
// każda próba w ai_calls (HTTP, błąd providera, tokeny, koszt), retry 429/5xx z backoffem, 4xx → alert bez retry,
// wspólny dzienny budżet AI.

export const EMBED_DIM = 1024;
export const EMBED_BATCH = 64;
const VOYAGE_URL = 'https://api.voyageai.com/v1/embeddings';

export type EmbedDeps = {
  apiKey: string;
  model: string;
  db: SupabaseClient<Database>;
  alert: (a: AlertInput) => Promise<AlertResult>;
  dailyBudgetUsd: number;
  fetchImpl?: typeof fetch;
  maxAttempts?: number;
  sleep?: (ms: number) => Promise<void>;
};

type VoyageResponse = { data: Array<{ embedding: number[]; index: number }>; usage?: { total_tokens?: number } };

async function log(db: EmbedDeps['db'], row: Database['public']['Tables']['ai_calls']['Insert']) {
  const r = await db.from('ai_calls').insert(row);
  if (r.error) console.error('[embed] ai_calls insert failed', r.error.code, r.error.message);
}

export async function embedTexts(
  deps: EmbedDeps,
  texts: string[],
  ref: { table: string; id: string },
  inputType: 'document' | 'query' = 'document',
): Promise<number[][]> {
  const out: number[][] = [];
  for (let i = 0; i < texts.length; i += EMBED_BATCH) out.push(...(await embedBatch(deps, texts.slice(i, i + EMBED_BATCH), ref, inputType)));
  return out;
}

async function embedBatch(deps: EmbedDeps, input: string[], ref: { table: string; id: string }, inputType: string): Promise<number[][]> {
  const fetchImpl = deps.fetchImpl ?? fetch;
  const sleep = deps.sleep ?? ((ms: number) => new Promise((r) => setTimeout(r, ms)));
  const maxAttempts = deps.maxAttempts ?? 4;
  const base = { purpose: 'embed', model: deps.model, ref_table: ref.table, ref_id: ref.id };

  const spent = await deps.db.rpc('ai_cost_today_usd');
  if (spent.error) throw new Error(`ai_cost_today_usd failed: ${spent.error.message}`);
  if (Number(spent.data ?? 0) >= deps.dailyBudgetUsd) {
    await log(deps.db, { ...base, status: 'budget_blocked', provider_error_message: 'daily budget exceeded' });
    throw new AiBudgetExceededError(Number(spent.data), deps.dailyBudgetUsd);
  }

  for (let attempt = 1; ; attempt++) {
    const started = Date.now();
    let status: number | null = null;
    let errType = 'network';
    let errMsg = '';
    let retryAfter: string | null = null;
    try {
      const res = await fetchImpl(VOYAGE_URL, {
        method: 'POST',
        headers: { authorization: `Bearer ${deps.apiKey}`, 'content-type': 'application/json' },
        body: JSON.stringify({ input, model: deps.model, input_type: inputType, output_dimension: EMBED_DIM }),
        signal: AbortSignal.timeout(60_000),
      });
      status = res.status;
      if (res.ok) {
        const body = (await res.json()) as VoyageResponse;
        const tokens = body.usage?.total_tokens ?? 0;
        const vectors = [...body.data].sort((a, b) => a.index - b.index).map((d) => d.embedding);
        if (vectors.length !== input.length || vectors.some((v) => v.length !== EMBED_DIM)) {
          throw Object.assign(new Error(`Voyage: oczekiwano ${input.length}×${EMBED_DIM}, otrzymano ${vectors.length}×${vectors[0]?.length ?? 0}`), { name: 'invalid_response' });
        }
        await log(deps.db, {
          ...base,
          status: 'ok',
          attempt,
          http_status: status,
          provider_request_id: res.headers.get('x-request-id'),
          input_tokens: tokens,
          output_tokens: 0,
          cost_usd: embedCostUsd(deps.model, tokens),
          latency_ms: Date.now() - started,
        });
        return vectors;
      }
      retryAfter = res.headers.get('retry-after');
      const text = await res.text().catch(() => '');
      errType = `http_${status}`;
      errMsg = text.slice(0, 1000);
    } catch (e) {
      errType = e instanceof Error ? e.name : 'unknown';
      errMsg = e instanceof Error ? e.message : String(e);
      if (errType === 'invalid_response') status = 200;
    }
    await log(deps.db, {
      ...base,
      status: 'error',
      attempt,
      http_status: status,
      provider_error_type: errType,
      provider_error_message: errMsg.slice(0, 2000),
      latency_ms: Date.now() - started,
    });
    const retryable = status !== 200 && isRetryable(status);
    if (retryable && attempt < maxAttempts) {
      await sleep(backoffMs(attempt, retryAfter));
      continue;
    }
    await deps.alert({
      key: `voyage-${retryable ? 'retries-exhausted' : `http-${status ?? 'unknown'}`}`,
      severity: retryable ? 'warning' : 'critical',
      subject: `Voyage AI (embeddingi): ${retryable ? `${maxAttempts} nieudanych prób` : `HTTP ${status}`}`,
      body: `Model: ${deps.model}\nTyp: ${errType}\nKomunikat: ${errMsg}\nRef: ${ref.table}/${ref.id}`,
      windowMinutes: 60,
    });
    throw new AiCallError(errMsg || errType, status, errType, retryable);
  }
}
