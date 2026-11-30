import 'server-only';
import type { QueueHandler, QueueName } from '@/lib/queue/worker';
import { crawlSource } from '@/lib/crawl/crawl-source';
import { storageWriter } from '@/lib/crawl/storage';
import { supabaseAdmin } from '@/lib/supabase/admin';
import { alert } from '@/lib/ops';
import { parseDocument } from '@/lib/docs/parse-document';
import { embedTexts } from '@/lib/ai/embed';
import { serverEnv } from '@/lib/env';

// Handlery kolejek. Brak logiki dla danej kolejki → wiadomość wraca (retry), po maxReads archiwum + alert
// — nic nie ginie po cichu.
const notImplemented =
  (queue: QueueName): QueueHandler =>
  async (msg) => {
    console.warn(`[worker:${queue}] brak handlera — msg ${msg.msgId} wróci do kolejki`);
    return 'retry';
  };

const crawl: QueueHandler = async (msg) => {
  const sourceId = (msg.message as { source_id?: unknown } | null)?.source_id;
  if (typeof sourceId !== 'string') {
    console.error(`[worker:crawl] nieprawidłowa wiadomość ${msg.msgId}`);
    return 'fail';
  }
  const db = supabaseAdmin();
  const outcome = await crawlSource({ db, storeRaw: storageWriter(db, 'snapshots'), alert }, sourceId);
  // błąd strony jest zapisany w source_runs i liczony w consecutive_failures — wiadomość kończymy
  console.log(`[worker:crawl] ${sourceId}: ${outcome.kind}`);
  return 'done';
};

const parseDoc: QueueHandler = async (msg) => {
  const documentId = (msg.message as { document_id?: unknown } | null)?.document_id;
  if (typeof documentId !== 'string') {
    console.error(`[worker:parse_doc] nieprawidłowa wiadomość ${msg.msgId}`);
    return 'fail';
  }
  const db = supabaseAdmin();
  const env = serverEnv();
  const embed = env.VOYAGE_API_KEY
    ? (texts: string[], ref: { table: string; id: string }) =>
        embedTexts({ apiKey: env.VOYAGE_API_KEY!, model: env.VOYAGE_MODEL_EMBED, db, alert, dailyBudgetUsd: env.AI_DAILY_BUDGET_USD }, texts, ref)
    : null;
  const outcome = await parseDocument({ db, storeRaw: storageWriter(db, 'documents'), embed, alert }, documentId);
  console.log(`[worker:parse_doc] ${documentId}: ${outcome.kind}${outcome.kind === 'failed' ? ` — ${outcome.error}` : ''}`);
  return outcome.kind === 'failed' && outcome.retry ? 'retry' : 'done';
};

export const HANDLERS: Record<QueueName, QueueHandler> = {
  crawl,
  extract: notImplemented('extract'),
  parse_doc: parseDoc,
  enrich: notImplemented('enrich'),
  notify: notImplemented('notify'),
};
