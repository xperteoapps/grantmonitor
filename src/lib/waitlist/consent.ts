import 'server-only';
import { createClient } from '@supabase/supabase-js';
import type { Database } from '@/lib/db/types';

export type ConsentText = { id: string; body: string; version: string };

// Aktualna treść zgody na listę (consent_texts czytelne dla anon). Pobierana w czasie żądania.
export async function currentWaitlistConsent(): Promise<ConsentText | null> {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) return null;
  const db = createClient<Database>(url, key, { auth: { persistSession: false } });
  const r = await db
    .from('consent_texts')
    .select('id, body, version')
    .eq('consent_type', 'marketing_email')
    .like('version', 'waitlist-%')
    .order('valid_from', { ascending: false })
    .limit(1)
    .maybeSingle();
  if (r.error) {
    console.error('[waitlist] consent_texts read failed', r.error.code, r.error.message);
    return null;
  }
  return r.data;
}
