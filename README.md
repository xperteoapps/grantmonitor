# Grant Monitor — grantmonitor.pl

Wyszukiwarka wszystkich dotacji UE i krajowych dla firm w Polsce, z dopasowaniem po NIP i giełdą zweryfikowanych leadów dla firm doradczych. Właściciel: Xperteo.

## Start dla Claude Code

1. Przeczytaj `CLAUDE.md` (zasady twarde + mapa dokumentacji).
2. Otwórz brief bieżącej fazy w `docs/briefs/` (zaczynamy od `F0-FUNDAMENT.md`).
3. Przed każdą zmianą obszaru przejrzyj odpowiednie wiersze `docs/09-LEKCJE-Z-FUNDUSZY.md`.

## Co już jest w repo (pakiet startowy)

| Ścieżka | Zawartość | Stan |
|---|---|---|
| `CLAUDE.md` | Instrukcje dla Claude Code | gotowe |
| `docs/00…11` | PRD, architektura, model danych, pipeline, leady, SEO, marketing, RODO, roadmapa, lekcje, źródła, Grant Advisor | gotowe do przeglądu |
| `docs/briefs/F0…F5` | Briefy faz | F0–F1 szczegółowe, F2–F5 zarys |
| `supabase/migrations/20261201000001_core_schema.sql` | Schemat bazowy z RLS | zwalidowany na Postgres 16 + pgvector; testy w `tests/db/` |
| `prompts/extraction.v1.md` + `extraction.schema.json` | Prompt i schemat ekstrakcji | v1 do ewaluacji w F1 |
| `scripts/check-migrations.mjs` | Strażnik bezpieczeństwa migracji (CI) | działa (test pozytywny i negatywny) |
| `tests/db/` | Testy RLS/RPC na lokalnym Supabase (vitest) | F0 |
| `data/sources.seed.json` | Pierwsze 15 źródeł + TODO | DRAFT, URL-e do weryfikacji GET |
| `.claude/commands/` | `/smoke-prod`, `/nowe-zrodlo`, `/audyt-kalibracyjny`, `/raport-zadania` | gotowe |
| `.github/workflows/ci.yml`, `vercel.json`, `.env.example` | CI (Supabase lokalnie, testy RLS, build + skan sekretów), crony, zmienne | F0 |
| `src/` | Next.js 16: strona „Wkrótce” + lista (double opt-in), auth magic link, `/app/admin/health`, `/api/cron/*`, `/api/worker/*`, biblioteki (`sanitize`, `nip`, `call-number`, `ai/client`, `alerts`) | F0 |

## Lokalnie

```bash
pnpm install
pnpm db:start          # Supabase w Dockerze (migracje z supabase/migrations)
pnpm test --run        # unit + testy bazy (RLS, kolejki, zgody, ai_calls)
pnpm dev
```
