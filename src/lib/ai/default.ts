import 'server-only';
import Anthropic from '@anthropic-ai/sdk';
import { serverEnv } from '@/lib/env';
import { supabaseAdmin } from '@/lib/supabase/admin';
import { alert } from '@/lib/ops';
import type { AiDeps } from '@/lib/ai/client';

export function defaultAiDeps(apiKeyOverride?: string): AiDeps {
  const env = serverEnv();
  const apiKey = apiKeyOverride ?? env.ANTHROPIC_API_KEY;
  if (!apiKey) throw new Error('ANTHROPIC_API_KEY nie ustawiony');
  // maxRetries: 0 — ponawiamy sami, żeby każda próba miała wiersz w ai_calls
  const client = new Anthropic({ apiKey, maxRetries: 0, timeout: 120_000 });
  return { messages: client.messages, db: supabaseAdmin(), alert, dailyBudgetUsd: env.AI_DAILY_BUDGET_USD };
}
