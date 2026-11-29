import 'server-only';
import { safeEqual } from '@/lib/crypto';

// Autoryzacja cronów i workerów: Vercel wysyła `Authorization: Bearer $CRON_SECRET`.
// Brak/zły nagłówek → 401. Brak sekretu w env → 500 (endpoint NIGDY nie jest „otwarty”).
export function requireCronSecret(request: Request): Response | null {
  const secret = process.env.CRON_SECRET;
  if (!secret || secret.length < 32) {
    console.error('[cron-auth] CRON_SECRET nie ustawiony lub za krótki — odmowa');
    return Response.json({ error: 'server_misconfigured' }, { status: 500 });
  }
  const header = request.headers.get('authorization') ?? '';
  if (!safeEqual(header, `Bearer ${secret}`)) {
    return Response.json({ error: 'unauthorized' }, { status: 401 });
  }
  return null;
}
