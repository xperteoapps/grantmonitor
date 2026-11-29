import { sha256Hex } from '@/lib/crypto';
import { supabaseAdmin } from '@/lib/supabase/admin';

// POST (formularz z /potwierdz) — GET z linku tylko pokazuje przycisk, żeby skanery poczty nie potwierdzały za ludzi.
export async function POST(request: Request): Promise<Response> {
  const form = await request.formData();
  const token = String(form.get('token') ?? '');
  const url = new URL('/potwierdz', request.url);
  if (!/^[0-9a-f]{64}$/.test(token)) {
    url.searchParams.set('wynik', 'invalid');
    return Response.redirect(url, 303);
  }
  const r = await supabaseAdmin().rpc('waitlist_confirm', { p_token_hash: sha256Hex(token) });
  url.searchParams.set('wynik', r.error ? 'error' : String(r.data));
  return Response.redirect(url, 303);
}
