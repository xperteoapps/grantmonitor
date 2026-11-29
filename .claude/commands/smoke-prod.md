---
description: Smoke test żywej produkcji grantmonitor.pl po deployu (wymagany do Done)
---
Wykonaj smoke test produkcji i wklej wynik do PR. Zadanie NIE jest Done bez tego kroku (CLAUDE.md §3.1).

1. Potwierdź, że deploy produkcyjny zawiera commit z PR: porównaj SHA ostatniego deployu Vercel z `git rev-parse HEAD`.
2. Uruchom `pnpm smoke:prod` (SMOKE_BASE_URL=https://grantmonitor.pl). Minimalny zakres skryptu:
   - GET `/` → 200, zawiera licznik naborów z `public_registry_stats()`.
   - GET `/nabory` → 200, ≥ 1 nabór.
   - GET losowej karty `/nabory/[slug]` z sitemap → 200, ma `<title>` wg wzoru z docs/05.
   - GET `/sitemap.xml` → 200.
   - POST `/api/cron/schedule-crawl` BEZ nagłówka Authorization → 401 (test negatywny).
   - POST `/api/worker/extract` BEZ nagłówka → 401.
   - POST `/api/public/lead` z wypełnionym honeypotem → 400/202 bez zapisu (sprawdź SQL: brak nowego wiersza w `leads`).
3. Zapytanie SQL potwierdzające efekt zmiany z PR (np. liczba rekordów, brak błędów w `extraction_runs` z ostatniej godziny).
4. Raport: tabela krok → wynik → dowód.
