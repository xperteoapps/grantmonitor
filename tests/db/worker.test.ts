import { describe, expect, it } from 'vitest';
import { runWorker, type HandlerOutcome } from '@/lib/queue/worker';
import type { AlertInput } from '@/lib/alerts';
import { serviceClient, sql } from './helpers';

const db = serviceClient();

async function drain(queue: string) {
  await sql(`select pgmq.purge_queue($1)`, [queue]);
}

describe('runWorker (pgmq)', () => {
  it('pusta kolejka → natychmiastowy koniec bez partii', async () => {
    await drain('notify');
    const r = await runWorker({
      db,
      queue: 'notify',
      handler: async () => 'done',
      budgetMs: 10_000,
      jobTimeoutMs: 1000,
      alert: async () => ({ sent: true }),
    });
    expect(r).toMatchObject({ processed: 0, batches: 0, stoppedBy: 'empty' });
  });

  it('done → usunięte; fail → archiwum + alert; retry → wraca do kolejki', async () => {
    await drain('notify');
    for (const kind of ['done', 'fail', 'retry'])
      await db.rpc('queue_send', { p_queue: 'notify', p_message: { kind } });
    const alerts: AlertInput[] = [];
    const r = await runWorker({
      db,
      queue: 'notify',
      handler: async (m) => (m.message as { kind: HandlerOutcome }).kind,
      budgetMs: 10_000,
      jobTimeoutMs: 1000,
      alert: async (a) => (alerts.push(a), { sent: true }),
    });
    expect(r).toMatchObject({ processed: 3, done: 1, failed: 1, retried: 1 });
    expect(alerts.map((a) => a.key)).toEqual(['queue-failed-notify']);
    const archived = await sql<{ n: string }>(
      `select count(*)::text n from pgmq.a_notify where message->>'kind' = 'fail'`,
    );
    expect(Number(archived.rows[0]!.n)).toBeGreaterThanOrEqual(1);
    const left = await sql<{ n: string }>(`select count(*)::text n from pgmq.q_notify`);
    expect(left.rows[0]!.n).toBe('1'); // retry czeka (visibility timeout)
    await drain('notify');
  });

  it('wyjątek w handlerze po maxReads → archiwum', async () => {
    await drain('enrich');
    await db.rpc('queue_send', { p_queue: 'enrich', p_message: { boom: true } });
    const alerts: AlertInput[] = [];
    const r = await runWorker({
      db,
      queue: 'enrich',
      handler: async () => {
        throw new Error('boom');
      },
      budgetMs: 10_000,
      jobTimeoutMs: 1000,
      maxReads: 1,
      alert: async (a) => (alerts.push(a), { sent: true }),
    });
    expect(r.failed).toBe(1);
    expect(alerts[0]!.body).toContain('boom');
  });

  it('budżet czasu → nie zaczyna partii, której nie skończy', async () => {
    const r = await runWorker({
      db,
      queue: 'crawl',
      handler: async () => 'done',
      budgetMs: 500,
      jobTimeoutMs: 1000,
      alert: async () => ({ sent: true }),
    });
    expect(r.stoppedBy).toBe('budget');
  });
});
