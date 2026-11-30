import 'server-only';
import type { SupabaseClient } from '@supabase/supabase-js';
import type { Database } from '@/lib/db/types';

// Zapis surowych snapshotów do prywatnego bucketu `snapshots` (migracja 0004).
export function storageWriter(db: SupabaseClient<Database>, bucket: 'snapshots' | 'documents') {
  return async (path: string, body: Uint8Array, contentType: string): Promise<string | null> => {
    const r = await db.storage.from(bucket).upload(path, body, { contentType, upsert: false });
    if (r.error) {
      // brak snapshotu w Storage nie blokuje pipeline'u (tekst jest w bazie), ale jest widoczny w logach
      console.error(`[storage] upload ${bucket}/${path} failed: ${r.error.message}`);
      return null;
    }
    return `${bucket}/${r.data.path}`;
  };
}
