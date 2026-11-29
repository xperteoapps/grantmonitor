// pnpm ai:selftest — kryterium odbioru F0:
//  1) poprawne wywołanie Claude → wiersz w ai_calls z tokenami i kosztem,
//  2) wywołanie z błędnym kluczem → wiersz z HTTP status + błędem providera + alert e-mail.
// Wymaga env: NEXT_PUBLIC_SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, ANTHROPIC_API_KEY, RESEND_API_KEY, ALERT_EMAIL_TO,
// ANTHROPIC_MODEL_FAST. Koszt: ~1 tys. tokenów Haiku (< 0,001 USD).
import Anthropic from '@anthropic-ai/sdk';
import { createClient } from '@supabase/supabase-js';
import type { Database } from '../src/lib/db/types';
import { callClaude, type AiDeps } from '../src/lib/ai/client';
import { sendAlert } from '../src/lib/alerts';
import { resendTransport } from '../src/lib/email/send';

const need = (n: string) => {
  const v = process.env[n];
  if (!v) throw new Error(`Brak zmiennej ${n}`);
  return v;
};

const db = createClient<Database>(need('NEXT_PUBLIC_SUPABASE_URL'), need('SUPABASE_SERVICE_ROLE_KEY'), {
  auth: { persistSession: false },
});
const transport = resendTransport(need('RESEND_API_KEY'));
const alertFn: AiDeps['alert'] = (a) =>
  sendAlert(
    {
      db,
      transport,
      from: process.env.RESEND_FROM ?? 'Grant Monitor <powiadomienia@grantmonitor.pl>',
      to: need('ALERT_EMAIL_TO'),
    },
    a,
  );
const model = need('ANTHROPIC_MODEL_FAST');
const deps = (apiKey: string): AiDeps => ({
  messages: new Anthropic({ apiKey, maxRetries: 0 }).messages,
  db,
  alert: alertFn,
  dailyBudgetUsd: Number(process.env.AI_DAILY_BUDGET_USD ?? 30),
});
const params = {
  max_tokens: 32,
  messages: [{ role: 'user' as const, content: 'Odpowiedz jednym słowem: OK' }],
};

const ok = await callClaude(deps(need('ANTHROPIC_API_KEY')), {
  purpose: 'selftest',
  model,
  promptVersion: 'selftest-v1',
  params,
});
console.log(`✔  sukces: ai_call_id=${ok.aiCallId} koszt=${ok.costUsd} USD`);

try {
  await callClaude(deps('sk-ant-invalid-selftest-key'), { purpose: 'selftest_bad_key', model, params });
  console.error('✖  wywołanie z błędnym kluczem NIE zwróciło błędu');
  process.exit(1);
} catch (e) {
  console.log(`✔  błędny klucz: ${(e as Error).message.slice(0, 120)}`);
}

const rows = await db
  .from('ai_calls')
  .select(
    'purpose, status, http_status, provider_error_type, input_tokens, output_tokens, cost_usd, created_at',
  )
  .in('purpose', ['selftest', 'selftest_bad_key'])
  .order('created_at', { ascending: false })
  .limit(4);
console.table(rows.data);
