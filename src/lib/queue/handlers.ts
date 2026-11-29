import 'server-only';
import type { QueueHandler, QueueName } from '@/lib/queue/worker';

// F0: szkielet — logika crawl/parse/extract/enrich/notify przychodzi w F1/F3.
// Wiadomość, której nie umiemy obsłużyć, wraca do kolejki (retry), a po maxReads trafia do archiwum z alertem —
// nic nie ginie po cichu.
const notImplemented =
  (queue: QueueName): QueueHandler =>
  async (msg) => {
    console.warn(`[worker:${queue}] brak handlera w F0 — msg ${msg.msgId} wróci do kolejki`);
    return 'retry';
  };

export const HANDLERS: Record<QueueName, QueueHandler> = {
  crawl: notImplemented('crawl'),
  extract: notImplemented('extract'),
  parse_doc: notImplemented('parse_doc'),
  enrich: notImplemented('enrich'),
  notify: notImplemented('notify'),
};
