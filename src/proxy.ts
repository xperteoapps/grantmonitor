import { NextResponse, type NextRequest } from 'next/server';
import { createServerClient } from '@supabase/ssr';

// Next 16: `proxy` (dawniej middleware). Odświeża sesję Supabase i chroni /app/* — bez sesji → /login.
// Autoryzacja ról odbywa się dodatkowo na serwerze (layout /app/admin) i w RLS.
export async function proxy(request: NextRequest) {
  let response = NextResponse.next({ request });
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) {
    return NextResponse.redirect(new URL('/login?blad=konfiguracja', request.url));
  }

  const supabase = createServerClient(url, key, {
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll: (toSet) => {
        for (const { name, value } of toSet) request.cookies.set(name, value);
        response = NextResponse.next({ request });
        for (const { name, value, options } of toSet) response.cookies.set(name, value, options);
      },
    },
  });

  const { data } = await supabase.auth.getUser();
  if (!data.user) {
    const login = new URL('/login', request.url);
    login.searchParams.set('next', request.nextUrl.pathname);
    return NextResponse.redirect(login);
  }
  // Panel tylko dla kont z rolą platformy (nadaje admin). Zalogowany bez roli → wylogowanie.
  const roles = await supabase.from('platform_roles').select('role').eq('user_id', data.user.id).limit(1);
  if (roles.error || !roles.data || roles.data.length === 0) {
    await supabase.auth.signOut();
    const denied = new URL('/login', request.url);
    denied.searchParams.set('blad', 'brak-dostepu');
    const res = NextResponse.redirect(denied);
    for (const c of response.cookies.getAll()) res.cookies.set(c);
    return res;
  }
  return response;
}

export const config = {
  matcher: ['/app/:path*'],
};
