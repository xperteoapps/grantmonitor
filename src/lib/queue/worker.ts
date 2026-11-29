import 'server-only';
import type { SupabaseClient } from '@supabase/supabase-js';
import type { Database, Json } from '@/lib/db/types';
import type { AlertInput, AlertResult } from '@/lib/alerts';

// Konsument kolejki pgmq (CLAUDE.md §3.5): czyta partiami, kończy NATYCHMIAST przy pustej kolejce,
// mieści się w budżecie czasu (WORKER_BATCH_SECONDS), wiadomości z wyczerpanymi próbami → archiwum + alert.

export const QUEUES = ['crawl', 'extract', 'parse_doc', 'enrich', 'notify'] as const;
export type QueueName = (typeof QUEUES)[number];

export type QueueMessage = { msgId: number; readCount: number; enqueuedAt: string; message: Json };
/** done = usuń; retry = wróci po visibility timeout; fail = archiwum (i alert). */
export type HandlerOutcome = 'done' | 'retry' | 'fail';
export type QueueHandler = (msg: QueueMessage) => Promise<HandlerOutcome>;

export type WorkerOptions = {
  db: SupabaseClient<Database>;
  queue: QueueName;
  handler: QueueHandler;
  budgetMs: number;
  jobTimeoutMs: number;
  batchSize?: number;
  maxReads?: number;
  alert: (a: AlertInput) => Promise<AlertResult>;
  now?: () => number;
};

export type WorkerReport = {
  queue: QueueName;
  processed: number;
  done: number;
  retried: number;
  failed: number;
  batches: number;
  stoppedBy: 'empty' | 'budget';
  durationMs: number;
};

class JobTimeoutError extends Error {}

function withTimeout<T>(p: Promise<T>, ms: number): Promise<T> {
  let t: ReturnType<typeof setTimeout>;
  return Promise.race([
    p.finally(() => clearTimeout(t)),
    new Promise<T>((_, reject) => {
      t = setTimeout(() => reject(new JobTimeoutError(`job timeout ${ms} ms`)), ms);
    }),
  ]);
}

export async function runWorker(o: WorkerOptions): Promise<WorkerReport> {
  const now = o.now ?? (() => Date.now());
  const start = now();
  const batchSize = o.batchSize ?? 5;
  const maxReads = o.maxReads ?? 5;
  // visibility timeout: job ma jobTimeout + zapas; po awarii funkcji wiadomość wraca do kolejki
  const vtSeconds = Math.ceil(o.jobTimeoutMs / 1000) + 30;
  const report: WorkerReport = {
    queue: o.queue,
    processed: 0,
    done: 0,
    retried: 0,
    failed: 0,
    batches: 0,
    stoppedBy: 'empty',
    durationMs: 0,
  };

  for (;;) {
    // nie zaczynamy partii, której nie zdążymy skończyć
    if (now() - start + o.jobTimeoutMs > o.budgetMs) {
      report.stoppedBy = 'budget';
      break;
    }
    const read = await o.db.rpc('queue_read', {
      p_queue: o.queue,
      p_vt_seconds: vtSeconds,
      p_qty: batchSize,
    });
    if (read.error)
      throw new Error(`queue_read(${o.queue}) failed: ${read.error.code} ${read.error.message}`);
    const msgs = read.data ?? [];
    if (msgs.length === 0) break; // pusta kolejka → koniec (bez pollingu)
    report.batches++;

    for (const m of msgs) {
      const msg: QueueMessage = {
        msgId: m.msg_id,
        readCount: m.read_ct,
        enqueuedAt: m.enqueued_at,
        message: m.message,
      };
      report.processed++;
      let outcome: HandlerOutcome;
      let error: string | null = null;
      try {
        outcome = await withTimeout(o.handler(msg), o.jobTimeoutMs);
      } catch (e) {
        error = e instanceof Error ? `${e.name}: ${e.message}` : String(e);
        outcome = m.read_ct >= maxReads ? 'fail' : 'retry';
      }
      if (outcome === 'retry' && m.read_ct >= maxReads) outcome = 'fail';

      if (outcome === 'done') {
        await o.db.rpc('queue_delete', { p_queue: o.queue, p_msg_id: m.msg_id });
        report.done++;
      } else if (outcome === 'fail') {
        await o.db.rpc('queue_archive', { p_queue: o.queue, p_msg_id: m.msg_id });
        report.failed++;
        await o.alert({
          key: `queue-failed-${o.queue}`,
          severity: 'warning',
          subject: `Kolejka ${o.queue}: wiadomość przeniesiona do archiwum po ${m.read_ct} próbach`,
          body: `msg_id=${m.msg_id}\nbłąd: ${error ?? 'handler zwrócił fail'}\nwiadomość: ${JSON.stringify(m.message).slice(0, 1000)}`,
          windowMinutes: 60,
        });
      } else {
        report.retried++;
        if (error) console.warn(`[worker:${o.queue}] retry msg ${m.msg_id}: ${error}`);
      }
    }
  }

  report.durationMs = now() - start;
  return report;
}
