import type { SupabaseClient } from '@supabase/supabase-js';
import { z } from 'zod';
import type { Database } from '@/lib/db/types';

// Zatwierdzanie źródeł (CLAUDE.md §3.7): człowiek, per źródło, z notatką ≥ 10 znaków. Zapis przez klienta
// z sesją użytkownika — RLS (sources_staff) wpuszcza tylko rolę verifier/admin; approved_by = zalogowany.

type Db = SupabaseClient<Database>;

export const ApproveInput = z.object({
  sourceId: z.uuid(),
  note: z.string().trim().min(10, 'Notatka musi mieć co najmniej 10 znaków').max(1000),
  intervalMinutes: z.coerce.number().int().min(30).max(720),
});

export type ActionResult = { ok: true; message: string } | { ok: false; error: string };

export async function approveSource(db: Db, userId: string, raw: unknown): Promise<ActionResult> {
  const p = ApproveInput.safeParse(raw);
  if (!p.success) return { ok: false, error: p.error.issues.map((i) => i.message).join('; ') };
  const r = await db
    .from('sources')
    .update({
      status: 'active',
      scope_approved: true,
      approved_by: userId,
      approved_at: new Date().toISOString(),
      approval_note: p.data.note,
      check_interval_minutes: p.data.intervalMinutes,
      next_check_at: new Date().toISOString(), // pierwszy crawl przy najbliższym cronie
      consecutive_failures: 0,
    })
    .eq('id', p.data.sourceId)
    .select('id, name');
  if (r.error) return { ok: false, error: `Błąd zapisu: ${r.error.message}` };
  if (!r.data.length) return { ok: false, error: 'Brak uprawnień albo źródło nie istnieje' };
  return { ok: true, message: `Zatwierdzono: ${r.data[0]!.name}` };
}

export async function setSourceStatus(db: Db, sourceId: string, status: 'paused' | 'active' | 'retired'): Promise<ActionResult> {
  if (!z.uuid().safeParse(sourceId).success) return { ok: false, error: 'Nieprawidłowe źródło' };
  // wznowienie możliwe tylko dla zatwierdzonego źródła (constraint + logika: draft wymaga zatwierdzenia z notatką)
  let q = db.from('sources').update({ status, ...(status === 'active' ? { consecutive_failures: 0, next_check_at: new Date().toISOString() } : {}) }).eq('id', sourceId);
  if (status === 'active') q = q.eq('scope_approved', true);
  const r = await q.select('id, name');
  if (r.error) return { ok: false, error: `Błąd zapisu: ${r.error.message}` };
  if (!r.data.length) return { ok: false, error: status === 'active' ? 'Najpierw zatwierdź źródło z notatką' : 'Brak uprawnień albo źródło nie istnieje' };
  return { ok: true, message: `${r.data[0]!.name}: ${status}` };
}
