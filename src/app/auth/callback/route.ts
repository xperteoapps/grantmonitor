import { NextResponse } from 'next/server';
import { supabaseServer } from '@/lib/supabase/server';

// Magic link (PKCE): wymiana ?code= na sesję w cookie.
export async function GET(request: Request) {
  const url = new URL(request.url);
  const code = url.searchParams.get('code');
  const rawNext = url.searchParams.get('next') ?? '/app/admin/zrodla';
  const next = rawNext.startsWith('/') && !rawNext.startsWith('//') ? rawNext : '/app/admin/zrodla';
  if (code) {
    const supabase = await supabaseServer();
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (!error) return NextResponse.redirect(new URL(next, url.origin));
    console.error('[auth] exchangeCodeForSession failed', error.status, error.code);
  }
  return NextResponse.redirect(new URL('/login?blad=link', url.origin));
}
