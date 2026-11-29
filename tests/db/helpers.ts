// Wspólne narzędzia testów bazy: lokalny stos Supabase (`pnpm db:start`).
// Klienci PostgREST z prawdziwymi rolami (anon / authenticated / service_role) — testują realne
// granty Supabase, nie stub. Bezpośrednie połączenie `pg` (superuser) tylko do asercji katalogowych.
import { execSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import pg from 'pg';
import type { Database } from '@/lib/db/types';

type LocalEnv = { API_URL: string; ANON_KEY: string; SERVICE_ROLE_KEY: string; DB_URL: string };

let cached: LocalEnv | null = null;
export function localEnv(): LocalEnv {
  if (cached) return cached;
  if (process.env.SUPABASE_TEST_API_URL) {
    cached = {
      API_URL: process.env.SUPABASE_TEST_API_URL,
      ANON_KEY: process.env.SUPABASE_TEST_ANON_KEY!,
      SERVICE_ROLE_KEY: process.env.SUPABASE_TEST_SERVICE_ROLE_KEY!,
      DB_URL: process.env.SUPABASE_TEST_DB_URL!,
    };
    return cached;
  }
  const out = execSync('pnpm exec supabase status -o json', {
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'ignore'],
  });
  const json = JSON.parse(out.slice(out.indexOf('{'))) as LocalEnv;
  cached = json;
  return json;
}

export type Db = SupabaseClient<Database>;
const opts = { auth: { persistSession: false, autoRefreshToken: false } } as const;

export function anonClient(): Db {
  const e = localEnv();
  return createClient<Database>(e.API_URL, e.ANON_KEY, opts);
}

export function serviceClient(): Db {
  const e = localEnv();
  return createClient<Database>(e.API_URL, e.SERVICE_ROLE_KEY, opts);
}

export async function sql<T extends pg.QueryResultRow = pg.QueryResultRow>(
  text: string,
  params: unknown[] = [],
): Promise<pg.QueryResult<T>> {
  const client = new pg.Client({ connectionString: localEnv().DB_URL });
  await client.connect();
  try {
    return await client.query<T>(text, params);
  } finally {
    await client.end();
  }
}

export type TestUser = { id: string; email: string; client: Db };

/** Tworzy użytkownika (potwierdzony e-mail), nadaje role platformy i zwraca zalogowanego klienta. */
export async function createUser(roles: Array<'admin' | 'verifier' | 'sdr'> = []): Promise<TestUser> {
  const svc = serviceClient();
  const email = `test+${randomUUID()}@grantmonitor.test`;
  const password = `pw-${randomUUID()}`;
  const { data, error } = await svc.auth.admin.createUser({ email, password, email_confirm: true });
  if (error || !data.user) throw error ?? new Error('createUser failed');
  for (const role of roles) {
    const r = await svc.from('platform_roles').insert({ user_id: data.user.id, role });
    if (r.error) throw r.error;
  }
  const e = localEnv();
  const client = createClient<Database>(e.API_URL, e.ANON_KEY, opts);
  const s = await client.auth.signInWithPassword({ email, password });
  if (s.error) throw s.error;
  return { id: data.user.id, email, client };
}

export function uniq(prefix: string): string {
  return `${prefix}-${randomUUID().slice(0, 8)}`;
}
