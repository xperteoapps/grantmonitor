// pgmq: wrappery tylko dla service_role, biała lista kolejek, pusta kolejka = pusty odczyt.
import { describe, expect, it } from 'vitest';
import { serviceClient, sql } from './helpers';

const svc = serviceClient();

describe('kolejki pgmq (migracja 0002)', () => {
  it('istnieje 5 kolejek', async () => {
    const r = await svc.rpc('queue_lengths');
    expect(r.error).toBeNull();
    expect(r.data!.map((q) => q.queue_name).sort()).toEqual([
      'crawl',
      'enrich',
      'extract',
      'notify',
      'parse_doc',
    ]);
  });

  it('send → read → delete, potem kolejka pusta', async () => {
    const sent = await svc.rpc('queue_send', { p_queue: 'enrich', p_message: { nip: '1234563218' } });
    expect(sent.error).toBeNull();
    const read = await svc.rpc('queue_read', { p_queue: 'enrich', p_vt_seconds: 30, p_qty: 10 });
    expect(read.error).toBeNull();
    const mine = read.data!.find((m) => m.msg_id === sent.data);
    expect(mine?.message).toEqual({ nip: '1234563218' });
    for (const m of read.data!) {
      expect((await svc.rpc('queue_delete', { p_queue: 'enrich', p_msg_id: m.msg_id })).data).toBe(true);
    }
    const again = await svc.rpc('queue_read', { p_queue: 'enrich', p_vt_seconds: 30, p_qty: 10 });
    expect(again.data).toEqual([]);
  });

  it('odrzuca nieznaną kolejkę i qty poza zakresem', async () => {
    expect((await svc.rpc('queue_send', { p_queue: 'evil', p_message: {} })).error?.code).toBe('22023');
    expect(
      (await svc.rpc('queue_read', { p_queue: 'crawl', p_vt_seconds: 30, p_qty: 1000 })).error?.code,
    ).toBe('22023');
  });

  it('pipeline_health_snapshot zapisuje wiersz z długościami kolejek', async () => {
    await sql(`delete from public.pipeline_health where captured_at = date_trunc('minute', now())`);
    expect((await svc.rpc('pipeline_health_snapshot')).error).toBeNull();
    const r = await sql<{ queue_crawl: number }>(
      `select queue_crawl from public.pipeline_health order by captured_at desc limit 1`,
    );
    expect(r.rows[0]!.queue_crawl).toBeTypeOf('number');
  });

  it('pg_cron ma zadania o nazwach zgodnych z harmonogramem', async () => {
    const r = await sql<{ jobname: string; schedule: string }>(
      `select jobname, schedule from cron.job order by 1`,
    );
    expect(r.rows).toEqual([
      { jobname: 'archive-expired-calls-daily', schedule: '15 2 * * *' },
      { jobname: 'pipeline-health-hourly', schedule: '5 * * * *' },
      { jobname: 'purge-technical-logs-daily', schedule: '45 2 * * *' },
    ]);
  });
});
