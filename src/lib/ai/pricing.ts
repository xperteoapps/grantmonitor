// Cennik Anthropic (USD za 1M tokenów), stan z 2026-11-03 (skill claude-api / docs.claude.com).
// Zmiana cennika = zmiana tego pliku + test. Cache write (5 min) = 1,25 × input.
// Haiku 5.5: cena dla promptów ≤ 100K tokenów; cache read przyjęty jako 0,1 × input — DO WERYFIKACJI w cenniku.

export type ModelPrice = { input: number; output: number; cacheRead: number; cacheWrite: number };

const p = (input: number, output: number, cacheRead: number): ModelPrice => ({
  input,
  output,
  cacheRead,
  cacheWrite: input * 1.25,
});

export const MODEL_PRICES: Record<string, ModelPrice> = {
  'claude-opus-5-5': p(4, 20, 0.2),
  'claude-sonnet-5-5': p(2, 10, 0.1),
  'claude-haiku-5-5': p(0.1, 0.5, 0.01),
  'claude-fable-5-2': p(8, 40, 0.2),
};

export type UsageLike = {
  input_tokens: number;
  output_tokens: number;
  cache_read_input_tokens?: number | null;
  cache_creation_input_tokens?: number | null;
};

/** Koszt w USD zaokrąglony do 5 miejsc (kolumna numeric(10,5)); null dla nieznanego modelu. */
export function costUsd(model: string, usage: UsageLike): number | null {
  const price = MODEL_PRICES[model];
  if (!price) return null;
  const cost =
    (usage.input_tokens * price.input +
      usage.output_tokens * price.output +
      (usage.cache_read_input_tokens ?? 0) * price.cacheRead +
      (usage.cache_creation_input_tokens ?? 0) * price.cacheWrite) /
    1_000_000;
  return Math.round(cost * 100_000) / 100_000;
}

// Embeddingi Voyage AI (ADR-004): USD za 1M tokenów wejścia. DO WERYFIKACJI w cenniku Voyage przed pilotażem.
export const EMBED_PRICES: Record<string, number> = {
  'voyage-3.5': 0.06,
  'voyage-3.5-lite': 0.02,
};

export function embedCostUsd(model: string, tokens: number): number | null {
  const price = EMBED_PRICES[model];
  if (price === undefined) return null;
  return Math.round(((tokens * price) / 1_000_000) * 100_000) / 100_000;
}

