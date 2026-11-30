import 'server-only';
import { z } from 'zod';

// Zmienne serwerowe walidowane leniwie (build nie wymaga sekretów; brak sekretu = jawny błąd przy użyciu).
// Klucze serwerowe NIGDY z prefiksem NEXT_PUBLIC_ (docs/01 §4).

const serverSchema = z.object({
  NEXT_PUBLIC_SITE_URL: z.url().default('http://localhost:3000'),
  NEXT_PUBLIC_SUPABASE_URL: z.url(),
  NEXT_PUBLIC_SUPABASE_ANON_KEY: z.string().min(20),
  SUPABASE_SERVICE_ROLE_KEY: z.string().min(20),
  CRON_SECRET: z.string().min(32, 'CRON_SECRET musi mieć ≥ 32 znaki'),
  WORKER_BATCH_SECONDS: z.coerce.number().int().min(5).max(780).default(240),
  WORKER_JOB_TIMEOUT_SECONDS: z.coerce.number().int().min(1).max(300).default(60),
  ANTHROPIC_API_KEY: z.string().optional(),
  ANTHROPIC_MODEL_EXTRACTION: z.string().default('claude-sonnet-5-5'),
  ANTHROPIC_MODEL_FAST: z.string().default('claude-haiku-5-5'),
  VOYAGE_API_KEY: z.string().optional(),
  VOYAGE_MODEL_EMBED: z.string().default('voyage-3.5'),
  ANTHROPIC_MODEL_ADVISOR: z.string().default('claude-opus-5-5'),
  AI_DAILY_BUDGET_USD: z.coerce.number().positive().default(30),
  RESEND_API_KEY: z.string().optional(),
  RESEND_FROM: z.string().default('Grant Monitor <powiadomienia@grantmonitor.pl>'),
  ALERT_EMAIL_TO: z.string().optional(),
  IP_HASH_SALT: z.string().min(16, 'IP_HASH_SALT musi mieć ≥ 16 znaków'),
  RATE_LIMIT_WAITLIST_PER_HOUR: z.coerce.number().int().positive().default(5),
});

export type ServerEnv = z.infer<typeof serverSchema>;

let cache: ServerEnv | null = null;

export function serverEnv(): ServerEnv {
  if (cache) return cache;
  const parsed = serverSchema.safeParse(process.env);
  if (!parsed.success) {
    const fields = parsed.error.issues.map((i) => i.path.join('.')).join(', ');
    // nie logujemy wartości — tylko nazwy pól (CLAUDE.md §3.13)
    throw new Error(`Nieprawidłowa konfiguracja środowiska: ${fields}`);
  }
  cache = parsed.data;
  return cache;
}

/** Tylko do testów. */
export function resetServerEnvCache(): void {
  cache = null;
}
