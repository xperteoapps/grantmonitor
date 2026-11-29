# BRIEF F0 — Fundament (wklej do Claude Code)

Repo: nowe (`xperteoapps/grantmonitor`) · Domena: grantmonitor.pl · Wykonawca: Claude Code · Szacunek: 1–2 tyg.

## Kontekst

Budujemy Grant Monitor od zera. Przeczytaj `CLAUDE.md`, `docs/01-ARCHITEKTURA.md`, `docs/02-MODEL-DANYCH.md`, `docs/09-LEKCJE-Z-FUNDUSZY.md`. W repo jest już pakiet startowy (dokumentacja, migracja 0001, prompt, strażnik CI) — **nie nadpisuj go, rozbudowuj**.

## Najpierw plan (czekaj na akcept Mata)

Przedstaw plan: kolejność kroków, lista plików, decyzje do podjęcia (wersja Next.js, menedżer pakietów, biblioteki), ryzyka. Szczególnie: limity cronów i `maxDuration` na planie Vercel (ADR-002) — sprawdź w dokumentacji Vercel, nie z pamięci.

## Zakres

1. **Scaffold**: Next.js (App Router, TS strict), Tailwind, shadcn/ui, ESLint, Prettier, Vitest, Playwright, `server-only`. Skrypty w `package.json`: `dev, build, lint, typecheck, test, test:e2e, db:types, db:migrate, check:migrations, smoke:prod, seed:sources`.
2. **Supabase**: nowy projekt (region UE), migracja `20261201000001_core_schema.sql` — przejrzyj ją krytycznie (to projekt, nie świętość), popraw, jeśli coś jest złe, i opisz zmiany. Migracja `0002`: `pgmq` (kolejki `crawl, extract, parse_doc, enrich, notify`) + `pg_cron` (archiwizacja, `pipeline_health` co godzinę). Typy: `pnpm db:types`.
3. **Testy bazy**: przenieś `tests/db/01_rls_smoke.sql` do testów vitest (klient anon / authenticated bez roli / z rolą sdr / członek org A vs B). Testy muszą też potwierdzić: anon nie czyta `documents.parsed_text`; anon nie wykona `has_platform_role`; `consents` nie da się zmienić.
4. **Auth**: Supabase Auth (e-mail + magic link), `platform_roles` nadawane ręcznie przez admina (SQL lub panel). Middleware chroniący `/app/*`.
5. **Biblioteki bazowe** (z testami jednostkowymi):
   - `src/lib/sanitize.ts` — NULL-bajty, znaki sterujące, `"undefined"/"null"`, wykrycie binarnego PDF, limit 200k (lekcja #15),
   - `src/lib/nip.ts` — normalizacja + suma kontrolna,
   - `src/lib/calls/call-number.ts` — parser/normalizator numeru naboru (przykłady z `docs/10`),
   - `src/lib/ai/client.ts` — wrapper Anthropic: każde wywołanie zapisuje `ai_calls` (model, tokeny, koszt, latencja, HTTP status, typ i treść błędu providera); retry 429/5xx z backoffem; 4xx → wyjątek + alert; budżet dzienny,
   - `src/lib/alerts.ts` — e-mail do `ALERT_EMAIL_TO` przez Resend z deduplikacją.
6. **Endpointy szkieletowe**: `/api/cron/*` i `/api/worker/*` z autoryzacją `CRON_SECRET` (401 bez nagłówka), worker czytający kolejkę i kończący przy pustej (bez logiki crawl — to F1).
7. **Strona tymczasowa** `grantmonitor.pl`: „Wkrótce” + zapis na listę (double opt-in, zgoda wersjonowana) — testuje cały tor e-mail + zgody.
8. **Panel `/app/admin/health`**: odczyt `pipeline_health` (na razie zera).
9. **CI**: `.github/workflows/ci.yml` (strażnik migracji, migracje na czystej bazie, lint, typecheck, test). Branch protection na `main`.
10. **Vercel**: projekt, domena `grantmonitor.pl` + `www` → 301, env z `.env.example`, Sentry.
11. **Smoke test** `scripts/smoke-prod.ts` wg `.claude/commands/smoke-prod.md` (na razie: `/` 200, cron bez sekretu 401, worker bez sekretu 401, zapis na listę działa).

## Kryteria odbioru (na żywym URL-u)

- [ ] `https://grantmonitor.pl` odpowiada 200, `www` → 301.
- [ ] `pnpm smoke:prod` zielony; wynik w PR.
- [ ] CI zielone; strażnik migracji blokuje celowo zepsutą migrację (pokaż w PR test negatywny).
- [ ] Testy RLS zielone (lista przypadków w PR).
- [ ] Wywołanie testowe Claude zapisuje wiersz w `ai_calls` z tokenami i kosztem; wywołanie z błędnym kluczem zapisuje HTTP status + błąd providera i wysyła alert.
- [ ] Zapis na listę: e-mail potwierdzający dochodzi, `consents` ma wiersz z `consent_text_id`.
- [ ] SQL: `select count(*) from pg_tables where schemaname='public' and not rowsecurity` → 0.

## Pułapki

- Supabase domyślnie daje `anon` grant tabelowy — polityki RLS + kolumnowe granty (`documents`) muszą to uwzględnić; testy to potwierdzają.
- `SUPABASE_SERVICE_ROLE_KEY` nie może trafić do bundla klienta — test buildu (grep w `.next/static`).
- Nie zaczynaj crawlera ani UI publicznego — to F1/F2.
