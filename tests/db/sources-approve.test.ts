import { describe, expect, it } from 'vitest';
import { approveSource, setSourceStatus } from '@/lib/sources/approve';
import { createUser, serviceClient, sql, uniq } from './helpers';

const admin = serviceClient();

async function draft() {
  const r = await admin.from('sources').insert({ name: uniq('Źródło'), url: `https://${uniq('z')}.gov.pl/nabory`, source_kind: 'call_list' }).select('id').single();
  if (r.error) throw r.error;
  return r.data.id;
}

describe('zatwierdzanie źródeł (panel /app/admin/zrodla)', () => {
  it('verifier zatwierdza z notatką → active, approved_by = on, interwał, crawl od razu', async () => {
    const v = await createUser(['verifier']);
    const id = await draft();
    const r = await approveSource(v.client, v.id, { sourceId: id, note: 'Lista naborów z numerami w HTML', intervalMinutes: '240' });
    expect(r).toMatchObject({ ok: true });
    const s = await sql<{ status: string; scope_approved: boolean; approved_by: string; approval_note: string; check_interval_minutes: number; due: boolean }>(
      `select status::text, scope_approved, approved_by, approval_note, check_interval_minutes, next_check_at <= now() due from public.sources where id = $1`,
      [id],
    );
    expect(s.rows[0]).toEqual({ status: 'active', scope_approved: true, approved_by: v.id, approval_note: 'Lista naborów z numerami w HTML', check_interval_minutes: 240, due: true });
  });

  it('za krótka notatka / interwał > 720 → odmowa bez zapisu', async () => {
    const v = await createUser(['verifier']);
    const id = await draft();
    expect(await approveSource(v.client, v.id, { sourceId: id, note: 'ok', intervalMinutes: 360 })).toMatchObject({ ok: false });
    expect(await approveSource(v.client, v.id, { sourceId: id, note: 'Poprawna notatka źródła', intervalMinutes: 10080 })).toMatchObject({ ok: false });
    expect((await sql(`select 1 from public.sources where id = $1 and scope_approved`, [id])).rowCount).toBe(0);
  });

  it('konto bez roli (RLS) nie zatwierdzi', async () => {
    const u = await createUser([]);
    const id = await draft();
    expect(await approveSource(u.client, u.id, { sourceId: id, note: 'Próba bez uprawnień', intervalMinutes: 360 })).toEqual({ ok: false, error: 'Brak uprawnień albo źródło nie istnieje' });
  });

  it('wznowienie szkicu bez zatwierdzenia niemożliwe; wstrzymanie zatwierdzonego działa', async () => {
    const v = await createUser(['verifier']);
    const id = await draft();
    expect(await setSourceStatus(v.client, id, 'active')).toEqual({ ok: false, error: 'Najpierw zatwierdź źródło z notatką' });
    await approveSource(v.client, v.id, { sourceId: id, note: 'Zatwierdzone do testu', intervalMinutes: 360 });
    expect(await setSourceStatus(v.client, id, 'paused')).toMatchObject({ ok: true });
    expect((await sql<{ status: string }>(`select status::text from public.sources where id = $1`, [id])).rows[0]!.status).toBe('paused');
  });
});
