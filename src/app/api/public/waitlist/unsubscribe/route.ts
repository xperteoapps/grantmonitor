import { supabaseAdmin } from '@/lib/supabase/admin';

export async function POST(request: Request): Promise<Response> {
  const form = await request.formData();
  const token = String(form.get('token') ?? '');
  const url = new URL('/wypisz', request.url);
  if (!/^[0-9a-f]{48}$/.test(token)) {
    url.searchParams.set('wynik', 'invalid');
    return Response.redirect(url, 303);
  }
  const r = await supabaseAdmin().rpc('waitlist_unsubscribe', { p_unsubscribe_token: token });
  url.searchParams.set('wynik', r.error ? 'error' : String(r.data));
  return Response.redirect(url, 303);
}
