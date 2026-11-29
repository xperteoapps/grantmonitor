# CLAUDE.md — Grant Monitor (grantmonitor.pl)

> Ten plik czytasz na start KAŻDEJ sesji. Jest krótki celowo. Szczegóły są w `docs/`.
> Jeśli coś tu przeczy innemu plikowi — wygrywa ten plik, a rozbieżność zgłaszasz Matowi.

## 1. Co budujemy

**Grant Monitor** — publiczna, darmowa wyszukiwarka wszystkich naborów na dotacje UE i krajowe dla firm w Polsce (FENG, FEnIKS, FERS, FERC, FEPW, 16 programów regionalnych FE, KPO, NFOŚiGW/WFOŚiGW, ARiMR, później KFS/BUR, Interreg, LGD, programy KE).

**Model biznesowy: leady.** Firma za darmo sprawdza po NIP, na co może dostać dotację → zostawia projekt → SDR Xperteo weryfikuje telefonicznie → lead sprzedajemy firmom doradczym (giełda leadów na punkty / wyłączność / umówione spotkanie). Abonament dla firm szukających dotacji NIE jest celem.

**Grant Advisor (Faza 5):** moduł AI przygotowujący szkic wniosku z regulaminu i kryteriów naboru, zawsze z przeglądem człowieka. Projektując schemat i pipeline dokumentów w F0–F1, nie zamykaj mu drogi (fragmenty dokumentów z embeddingami, kryteria oceny jako struktura).

Właściciel produktu: **Mat** (Xperteo). Pisze po polsku, oczekuje konkretów, dowodów z bazy (SQL), i mówienia wprost, gdy coś jest złym pomysłem.

## 2. Stack (decyzje zamrożone — zmiana tylko przez ADR w `docs/DECYZJE.md`)

| Warstwa | Narzędzie |
|---|---|
| Frontend + API | Next.js (App Router) + TypeScript strict + Tailwind + shadcn/ui |
| Hosting, crony, AI Gateway | Vercel (`vercel.json` crons → route handlers `/api/cron/*`) |
| Baza, auth, storage, kolejki | Supabase (Postgres 15+, RLS, `pgmq`, `pg_cron`, `pgvector`, Storage) — **własny projekt, NIE Lovable Cloud** |
| AI | Anthropic Claude API (ekstrakcja, klasyfikacja, dopasowanie, raporty) — ID modeli wyłącznie z env |
| E-mail | Resend |
| Automatyzacje operacyjne | n8n (xperteo.app.n8n.cloud) — TYLKO ops: routing leadów do Sheets/Slack, powiadomienia, kreacje. **Zero logiki danych w n8n.** |
| Kreacje marketingowe | Higgsfield (wideo/grafiki do Meta/TikTok) — przez pipeline w `docs/06-MARKETING-HIGGSFIELD.md` |
| Wzbogacanie firm | GUS BIR (REGON), KRS API, CEIDG, Biała lista VAT |
| Testy | Vitest (unit/integration), Playwright (e2e na preview), pgTAP lub testy SQL w transakcji (RLS) |
| Monitoring | Sentry + Vercel Observability + tabela `pipeline_health` + alert e-mail |

## 3. ZASADY TWARDE (każda wzięła się z realnego błędu w funduszeszkoleniowe.pl — patrz `docs/09-LEKCJE-Z-FUNDUSZY.md`)

1. **Zielone testy ≠ działająca produkcja.** Po merge: deploy produkcyjny → smoke test na `https://grantmonitor.pl` (skrypt `pnpm smoke:prod`). Zadanie jest DONE dopiero po smoke teście na żywym URL-u. Raportuj wynik smoke testu w PR.
2. **Każda migracja jest bezpieczna z definicji.** Każda nowa funkcja: `SET search_path = ''` (pełne nazwy `public.x`), a `SECURITY DEFINER` tylko z uzasadnieniem w komentarzu + `REVOKE ALL ON FUNCTION ... FROM PUBLIC, anon, authenticated` + jawny `GRANT` tylko tam, gdzie trzeba. Każda nowa tabela: `ENABLE ROW LEVEL SECURITY` w tej samej migracji. CI (`scripts/check-migrations.mjs`) blokuje PR, który tego nie spełnia.
3. **Nigdy nie zgaduj nazw kolumn.** Typy generujesz z bazy (`pnpm db:types`), schemat opisuje `docs/02-MODEL-DANYCH.md`. Termin końca naboru to `closes_at` (nie `deadline`), tekst snapshotu to `extracted_text`.
4. **Żadnych cichych awarii.** Każde wywołanie zewnętrzne (Claude, crawl, GUS, Resend) zapisuje w logu: status HTTP, kod i komunikat błędu providera, czas, koszt tokenów. Błąd ≠ `ok:false`. Przy >20% błędów ekstrakcji w godzinie → alert e-mail do Mata. Wyczerpane kredyty API = alert w ciągu 1 h, nie po 3 dniach.
5. **Nie odpytujemy pustych kolejek co minutę.** Kolejki `pgmq` czytane przez cron, który kończy pracę natychmiast przy pustej kolejce. Żadnego pollingu z n8n.
6. **Interwał sprawdzania źródła ≤ 720 min** (domyślnie 360). Przy każdym seedzie źródeł sprawdź `check_interval_minutes` — tygodniowe interwały gubią krótkie nabory.
7. **Źródło wskazuje na stronę ogłoszeń, nie na stronę-rozdzielnik.** Każde źródło ma `source_kind` i przechodzi checklistę zatwierdzenia. **Zero hurtowego zatwierdzania źródeł** — `scope_approved` ustawia człowiek per źródło, z notatką.
8. **Jeden model naborów.** Wszystko (lista, karta, sitemap, statystyki, alerty, matching) czyta z `funding_calls` przez RPC/widoki. Nie tworzymy drugiej, „tymczasowej” tabeli naborów.
9. **Ręczna korekta człowieka jest święta.** Pola z `verification_status='human_verified'` lub zapisane w `field_locks` nie są nadpisywane przez ekstrakcję — ekstrakcja tworzy wtedy `call_change_proposals` do przeglądu.
10. **Dane z AI walidujesz przed zapisem.** Wynik Claude → schemat Zod (`src/lib/extraction/schema.ts`) → dopiero zapis. Mieszane typy w JSONB (np. `priorities`) są zabronione — każda struktura ma typ.
11. **Tekst przed zapisem jest sanityzowany**: NULL-bajty, znaki sterujące, napisy `"undefined"`/`"null"`, binarne PDF-y w polach tekstowych, limit 200k znaków (`src/lib/sanitize.ts`).
12. **Formularze publiczne od pierwszego dnia**: honeypot, rate-limit per IP-hash (SHA-256 + sól), klucz idempotencji, normalizacja e-mail/telefon/NIP, zgody zapisywane append-only z wersją treści zgody. Konwersja leada = jedna transakcja (RPC), nigdy kilka zapytań z frontu.
13. **Sekrety nigdy w czacie, w kodzie ani w logach.** Tylko Vercel env / Supabase secrets. Jeśli sekret trafi do czatu — zgłoś do rotacji.
14. **Nazwy mówią prawdę.** Cron nazywa się tak, jak często naprawdę działa. Harmonogramy są w kodzie (`vercel.json`, migracje `pg_cron`), nie w opisach.
15. **Duże researche najpierw zapisujesz do pliku w repo** (`data/` lub `docs/research/`), dopiero potem używasz. Chroni przed utratą kontekstu.

## 4. Jak pracujemy

- **Role:** Claude Code (ty) = kod, migracje, testy, PR-y. Projekt Claude.ai „Grant Monitor” (z Matem) = strategia, przegląd planów i PR-ów, weryfikacja SQL, briefy. Mat wkleja briefy z `docs/briefs/`.
- **Każde zadanie zaczynasz od planu** (pliki, migracje, testy, ryzyka, progi) i czekasz na akcept, jeśli zadanie dotyka: schematu, płatności/punktów, RLS, danych osobowych, kosztów API.
- **Branch → PR → CI zielone → przegląd → merge → deploy → smoke prod → raport.** Bez bezpośrednich pushy na `main`.
- **Raport po zadaniu** (w PR): co zmienione, jak przetestowane, wynik smoke testu na prod, zapytania SQL potwierdzające stan danych, otwarte ryzyka.
- **Stan danych weryfikujesz SQL-em**, nie założeniem. Liczby w raporcie pochodzą z zapytania, które pokazujesz.
- **Punkty, płatności, saldo** — wyłącznie z testami integracyjnymi (błąd = strata pieniędzy) i z idempotencją po stronie bazy.

## 5. Komendy

```bash
pnpm dev                 # lokalnie
pnpm test                # vitest
pnpm test:e2e            # playwright (preview URL z env PLAYWRIGHT_BASE_URL)
pnpm lint && pnpm typecheck
pnpm db:migrate          # supabase db push (tylko przez CI/zatwierdzone)
pnpm db:types            # supabase gen types typescript > src/lib/db/types.ts
pnpm check:migrations    # strażnik bezpieczeństwa migracji
pnpm smoke:prod          # smoke test żywego grantmonitor.pl
```

## 6. Mapa dokumentacji

| Plik | Po co |
|---|---|
| `docs/00-PRD.md` | Produkt, użytkownicy, zakres MVP, czego NIE robimy |
| `docs/01-ARCHITEKTURA.md` | Komponenty, przepływy, crony, kolejki, środowiska |
| `docs/02-MODEL-DANYCH.md` | Tabele, enumy, kontrakty, wzorce RLS |
| `docs/03-PIPELINE-DANYCH.md` | Źródła → crawl → snapshot → ekstrakcja → dedup → weryfikacja |
| `docs/04-LEADY.md` | Lejek, kwalifikacja, scoring, zgody, giełda, SDR |
| `docs/05-FRONTEND-SEO.md` | Strony, URL-e, tytuły, sitemap, consent mode |
| `docs/06-MARKETING-HIGGSFIELD.md` | Kreacje, kampanie, automatyzacje n8n |
| `docs/07-BEZPIECZENSTWO-RODO.md` | RLS, sekrety, RODO, zgody, retencja |
| `docs/08-ROADMAPA.md` | Fazy, bramki, kryteria odbioru |
| `docs/09-LEKCJE-Z-FUNDUSZY.md` | Błędy z funduszeszkoleniowe.pl i jak ich unikamy |
| `docs/10-ZRODLA-SEED.md` + `data/sources.seed.json` | Pierwsza fala źródeł (do weryfikacji) |
| `docs/11-GRANT-ADVISOR.md` | Moduł AI przygotowujący wnioski (Faza 5) |
| `docs/DECYZJE.md` | Rejestr decyzji (ADR) |
| `docs/briefs/` | Briefy faz do wykonania |
| `prompts/` | Prompty Claude z wersjami + schematy JSON |
| `supabase/migrations/` | Migracje (pierwsza: schemat bazowy) |

## 7. Definicja „Done” (każde zadanie)

- [ ] Kod + testy, CI zielone (lint, typecheck, test, check:migrations)
- [ ] Migracje przeszły strażnika i przegląd bezpieczeństwa
- [ ] Deploy produkcyjny wykonany, `pnpm smoke:prod` zielony — wynik w PR
- [ ] Zapytanie SQL potwierdzające efekt w danych — w PR
- [ ] Dokumentacja w `docs/` zaktualizowana, jeśli zmienił się kontrakt
- [ ] Nowe błędy/ryzyka dopisane do `docs/09-LEKCJE-Z-FUNDUSZY.md` lub `docs/DECYZJE.md`
