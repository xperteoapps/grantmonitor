'use server';

import { revalidatePath } from 'next/cache';
import { supabaseServer } from '@/lib/supabase/server';
import { approveSource, setSourceStatus, type ActionResult } from '@/lib/sources/approve';

async function session() {
  const db = await supabaseServer();
  const u = await db.auth.getUser();
  if (u.error || !u.data.user) return null;
  const role = await db.rpc('has_platform_role', { p_role: 'verifier' });
  if (role.error || !role.data) return null;
  return { db, userId: u.data.user.id };
}

export async function approveAction(_prev: ActionResult | null, form: FormData): Promise<ActionResult> {
  const s = await session();
  if (!s) return { ok: false, error: 'Brak uprawnień' };
  const r = await approveSource(s.db, s.userId, {
    sourceId: form.get('sourceId'),
    note: form.get('note'),
    intervalMinutes: form.get('intervalMinutes'),
  });
  if (r.ok) revalidatePath('/app/admin/zrodla');
  return r;
}

export async function statusAction(_prev: ActionResult | null, form: FormData): Promise<ActionResult> {
  const s = await session();
  if (!s) return { ok: false, error: 'Brak uprawnień' };
  const status = String(form.get('status'));
  if (status !== 'paused' && status !== 'active' && status !== 'retired') return { ok: false, error: 'Nieprawidłowy status' };
  const r = await setSourceStatus(s.db, String(form.get('sourceId')), status);
  if (r.ok) revalidatePath('/app/admin/zrodla');
  return r;
}
