import 'server-only';
import type { QueueHandler, QueueName } from '@/lib/queue/worker';
import { crawlSource } from '@/lib/crawl/crawl-source';
import { storageWriter } from '@/lib/crawl/storage';
import { supabaseAdmin } from '@/lib/supabase/admin';
import { alert } from '@/lib/ops';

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

export const HANDLERS: Record<QueueName, QueueHandler> = {
  crawl,
  extract: notImplemented('extract'),
  parse_doc: notImplemented('parse_doc'),
  enrich: notImplemented('enrich'),
  notify: notImplemented('notify'),
};
