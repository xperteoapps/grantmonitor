# 09 — Lekcje z funduszeszkoleniowe.pl (NIE POWTARZAĆ)

Każdy wiersz to realny incydent z budowy funduszeszkoleniowe.pl (lipiec–listopad 2026) i mechanizm, który w Grant Monitorze go wyklucza. Przed oznaczeniem zadania jako Done przejrzyj wiersze dotyczące zmienianego obszaru.

| # | Co się stało w funduszach | Skutek | Mechanizm w Grant Monitorze | Gdzie |
|---|---|---|---|---|
| 1 | Workflow n8n zapisany (`update_workflow`), ale nieopublikowany | Harvester nie działał 3 dni | Logika w kodzie; n8n tylko ops; po zmianie workflow: publish + test wykonania | CLAUDE.md §3.1, 06 |
| 2 | Zielone testy, a produkcja chodziła na starym buildzie | Fałszywe „działa” — dwukrotnie | Done = deploy + `pnpm smoke:prod` na żywym URL, wynik w PR | CLAUDE.md §3.1, §7 |
| 3 | Funkcja `SECURITY DEFINER` z dostępem `anon`/`authenticated`, bez `search_path` | Luka bezpieczeństwa na produkcji | Strażnik `scripts/check-migrations.mjs` w CI | CLAUDE.md §3.2 |
| 4 | Interwał sprawdzania źródeł tygodniowy | Pominięte krótkie nabory (np. 7-dniowe okno PUP) | `CHECK (check_interval_minutes between 30 and 720)` w schemacie | migracja 0001 |
| 5 | Wyczerpane kredyty Anthropic → ekstrakcja padała po cichu 3–4 dni | Utracone nabory, ręczna re-ekstrakcja | `ai_calls` z HTTP status + błędem providera; alert > 20% błędów/h; 4xx = alert natychmiast; komenda `reextract` | 01 §5, 03 §5 |
| 6 | Harvester czytał `call_id` z pustej odpowiedzi HTTP | Załączniki nigdy nie były zbierane | Testy kontraktowe kroków pipeline'u; metryka `new_documents_24h` w `pipeline_health` z alertem przy 0 | 01 §6 |
| 7 | Tick parsowania co minutę odpytywał pustą kolejkę | Spalony limit wykonań n8n | `pgmq` + worker kończy przy pustej kolejce; brak pollingu z n8n | CLAUDE.md §3.5 |
| 8 | Źródła wskazywały strony-rozdzielniki z opisem ustawowym | Puste terminy i kwoty | `source_kind` + checklista zatwierdzenia (strona ogłoszeń, nie opis programu) | 03 §2 |
| 9 | 24 źródła zatwierdzone hurtem bez weryfikacji | Trzeba było cofać | `CHECK` w schemacie: zatwierdzenie wymaga `approved_by`, `approved_at`, notatki ≥ 10 znaków; brak akcji „zatwierdź wszystkie” w UI | migracja 0001, 03 §2 |
| 10 | Audyt 12 losowych źródeł wykazał 4 z pominiętymi naborami | Błędy niewidoczne w metrykach zbiorczych | Cotygodniowy audyt kalibracyjny + audyt kompletności vs portal FE | 03 §2, §7 |
| 11 | Dwa modele naborów: stara tabela `nabory` + `funding_calls` | Lista i sitemap na starych danych, blokada SEO | Jeden model `funding_calls`, wszystko przez RPC | CLAUDE.md §3.8, 02 §2 |
| 12 | `priorities` jako JSONB z mieszanymi typami | Crash strony na priorytetach (P0-01) | Typowane tabele (`call_requirements`), Zod przed zapisem | 02 §2.6 |
| 13 | Licznik pokazywał 370 zamiast 396 (P0-04) | Niespójne liczby na stronie | Jedno RPC `public_registry_stats()` z testem | 02 §2.1 |
| 14 | Zgadywanie nazw kolumn (`deadline` vs `closes_at`, `raw_text` vs `extracted_text`) | Błędne zapytania i wnioski | Typy generowane z bazy; nazwy w 02 | CLAUDE.md §3.3 |
| 15 | Worker słał `"undefined"` jako string, NULL-bajty, binarny PDF do kolumny tekstowej | Błędy 400 przy zapisie snapshotów | `sanitize()` z testami | 03 §3 |
| 16 | Zgoda z formularza bez wersji; `marketing_consent=true` ustawiane niejawnie | Ryzyko RODO | `consent_texts` + `consents` append-only; checkboxy niezaznaczone | 07 §3 |
| 17 | Konwersja leada kilkoma zapytaniami bez transakcji | Ryzyko niespójnych danych | RPC `submit_lead` / `purchase_lead` w jednej transakcji z idempotencją | 04 §2, §5 |
| 18 | Formularze bez honeypota i rate-limitu (P0-08B) | Ryzyko spamu przed promocją | Od Fazy 3 dzień 1: honeypot, rate-limit, idempotencja, normalizacja | 04 §2 |
| 19 | Hardcode grupy odbiorców „Firmy MŚP w regionie” (P0-03) | Błędne informacje dla osób prywatnych | Słownik `dict_beneficiary_types` + `call_beneficiary_types` | migracja 0001 |
| 20 | Hooki cronowe chronione kluczem `apikey`, brak testu negatywnego (P0-08A) | Niepewność, czy endpoint jest zamknięty | Smoke test: cron/worker bez sekretu → 401 | 07 §1 |
| 21 | Klucze BUR/Resend/worker przeszły przez czat | Konieczna rotacja | Sekrety tylko w env; zakaz wklejania; procedura rotacji | CLAUDE.md §3.13 |
| 22 | Lovable Cloud bez klucza `service_role` → proxy workera, MCP Supabase bez uprawnień | Obejścia, brak bezpośredniego SQL | Własny projekt Supabase | 01 |
| 23 | Trigger n8n nazwany „Co 30 minut”, a działał 3×/dzień | Błędne założenia o świeżości danych | Harmonogramy w kodzie, nazwy = rzeczywistość | CLAUDE.md §3.14 |
| 24 | Ochrona `human_verified` i polskie odmiany nazw urzędów w dedupie | (działało — zachować) | `field_locks`, `call_change_proposals`, normalizacja nazw z testami odmian | 02 §2.2–2.3 |
| 25 | Reguła antyśmieciowa: wygasłe → archiwum, ogólne strony → pominięte | (działało — zachować) | Reguły po ekstrakcji w kodzie z testami | 03 §5 |
| 26 | Wariant A: przejście z rozdzielników na ogłoszenia dało realne terminy i kwoty | (działało — zachować) | Źródła = listy ogłoszeń; harmonogramy osobno | 03 §2 |
| 27 | 20/27 żywych naborów bez poziomu dofinansowania | Główna luka jakościowa | Parsowanie regulaminów (dokumenty) + KPI „otwarte bez %” ≤ 10% | 03 §7, 08 |
| 28 | Tytuły stron w miejscowniku („PUP we Wrocławiu”), a ludzie szukają „kfs wrocław” | Pozycje 9–12, mało kliknięć | Wzory tytułów z mianownikiem i marką na początku | 05 §2 |
| 29 | Ruch B2C (osoby prywatne) mieszał się z B2B i nie konwertował w leady firmowe | Słaba konwersja formularzy | Osobna lekka ścieżka B2C; formularz NIP tylko dla firm | 00 §3 |
| 30 | Duże researche ginęły przy kompaktowaniu sesji | Powtórna praca | Research najpierw do pliku w repo | CLAUDE.md §3.15 |
| 31 | Parytet limitów planów kod ↔ baza łatwo się rozjeżdżał | Ryzyko błędnych uprawnień | Test parytetu `plans.ts` vs tabela limitów w bazie, obie strony w jednym PR | 04 §5 |
| 32 | Darmowe konta → ryzyko wielu kont na jedną firmę | Obejście limitów | Unikalny NIP organizacji + potwierdzony e-mail przed panelem | migracja 0001 |
| 33 | (Grant Monitor F0) Grant kolumnowy na `documents` tylko dla `anon` — `authenticated` miał grant tabelowy | Każdy zalogowany bez roli czytałby `parsed_text` | Kolumnowe granty dla **obu** ról + test RLS „authenticated bez roli” | migracja 0001, tests/db/rls.test.ts |
| 34 | (Grant Monitor F0) Trigger historii pisał do tabeli bez polityki INSERT, test SQL jechał jako superuser | UPDATE naboru przez weryfikatora by padał na produkcji | Testy RLS przez PostgREST z prawdziwymi rolami (nie superuser); trigger `SECURITY DEFINER` z uzasadnieniem | ADR-011 |
| 35 | (Grant Monitor F0) Append-only przez trigger wierszowy nie chroni przed `TRUNCATE` | Dowód zgód do skasowania jednym poleceniem | Trigger `before truncate` + REVOKE TRUNCATE dla ról klienckich + test | migracja 0001 |

| 36 | (Grant Monitor F1) Seed źródeł weryfikowany `curl` → HTTP 200 | 7 z 15 URL-i z 200 nie dawało treści naborów: bramka anty-bot (PARP), lista JS (ARiMR, portal FE), stare serwisy 2014–2020, strony główne, harmonogram z zeszłego roku | Weryfikacja źródła wyłącznie dry-runem crawlera (`/api/admin/dry-run`) z oceną treści; wynik do `data/research/` przed seedem | data/research/zrodla-fala1-2026-11-30.json |
| 37 | (Grant Monitor F1) Linki do plików rozpoznawane tylko po rozszerzeniu w URL | Harmonogramy FENG i FERS (XLSX w `<span data-url>` wewnątrz `<button>`, bez `<a href>`) nie trafiłyby do parse_doc — brak naborów planowanych z dwóch największych programów | Rozpoznawanie `data-url` (przyciski WordPress), etykiety „Pobierz” i atrybutu `download`, typ z Content-Type; diagnoza dry-run `?debug=downloads`; testy jednostkowe | src/lib/crawl/normalize.ts |
