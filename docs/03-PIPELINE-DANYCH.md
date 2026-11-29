# 03 — Pipeline danych

Cel: każdy nabór z programów w zakresie wykryty ≤ 24 h od publikacji, z poprawnymi terminami, kwotami, beneficjentami i dowodem (cytat + URL).

## 1. Przebieg

```mermaid
flowchart TD
  S[sources: active + scope_approved\nnext_check_at <= now] -->|cron 15 min| QC[[pgmq.crawl]]
  QC --> C[worker/crawl\nfetch, hash, sanitize]
  C -->|hash bez zmian| R1[source_runs changed=false\nnext_check_at += interval]
  C -->|zmiana| SN[source_snapshots]
  C -->|linki .pdf .docx .xlsx .zip| QD[[pgmq.parse_doc]]
  SN --> T{triage Haiku}
  T -->|irrelevant / general_info| SK[extraction_runs skip_general]
  T -->|schedule| SCH[parse harmonogramu → call_schedule_entries]
  T -->|specific_call / call_list| QE[[pgmq.extract]]
  QD --> PD[worker/parse-doc\ntekst + chunks + embeddingi]
  PD --> QE
  QE --> E[worker/extract\nClaude + Zod]
  E -->|invalid| ER[extraction_runs validation_failed\nretry 1x, potem kolejka weryfikacji]
  E --> D{dedup}
  D -->|nowy| INS[insert funding_calls\nverification_status=ai_extracted]
  D -->|istniejący, pola niezablokowane| UPD[update + funding_call_events]
  D -->|istniejący human_verified / field_locks| PR[call_change_proposals]
  INS --> V[kolejka weryfikacji człowieka]
  UPD --> V
  PR --> V
```

## 2. Źródła

- Rejestr w `sources`, seed z `data/sources.seed.json` (status `draft`).
- **Checklista zatwierdzenia źródła** (panel `/app/admin/zrodla/[id]`), każde źródło osobno, z notatką ≥ 10 znaków:
  1. URL zwraca 200 dla GET (niektóre serwery blokują HEAD — sprawdzaj GET).
  2. Strona to lista ogłoszeń / ogłoszenie / harmonogram, a NIE opis programu („rozdzielnik”).
  3. Na stronie jest co najmniej jeden nabór z ostatnich 12 miesięcy lub aktualny harmonogram.
  4. `source_kind` i `check_interval_minutes` ustawione świadomie (harmonogramy: 720; listy naborów: 360; okresy szczytowe: 180).
  5. Próbny crawl + ekstrakcja w trybie „dry-run” dały sensowny wynik.
- 5 kolejnych błędów → `needs_attention` + wpis w digest zdrowia.
- **Audyt kalibracyjny co tydzień:** losowe 12 źródeł → człowiek porównuje stronę z bazą. Wynik zapisany w `docs/audyty/RRRR-MM-DD.md`. (W funduszach taki audyt wykrył 4/12 źródeł z pominiętymi naborami, niewidocznymi w metrykach zbiorczych.)
- **Audyt kompletności co tydzień:** lista naborów z portalu FE (lista kontrolna) vs `funding_calls` po `call_number`. Brakujące → zadanie dla weryfikatora + analiza, którego źródła brakuje.

## 3. Crawl

- `fetch` z timeoutem 20 s, User-Agent `GrantMonitorBot/1.0 (+https://grantmonitor.pl/bot)`, respektuj `robots.txt`, max 1 żądanie/s na domenę.
- Normalizacja przed hashem: usuń skrypty, style, nawigację, stopki, tokeny CSRF, daty „wygenerowano o…”. Hash SHA-256 z tekstu znormalizowanego — inaczej każda wizyta to „zmiana”.
- `sanitize()` (`src/lib/sanitize.ts`): NULL-bajty, znaki sterujące (zostaw `\n \r \t`), napisy `"undefined"`/`"null"` → null, wykrycie binarnego PDF (`%PDF` lub > 5% znaków niedrukowalnych) → do `documents`, nie do `extracted_text`; przycięcie do 200k.
- Linki do plików: rozszerzenia `pdf docx doc xlsx xls odt ods zip`, max 15 na stronę, URL bezwzględny, dedup po URL.
- Strony renderowane JS (`fetch_mode='headless'`) — dopiero gdy HTTP nie wystarcza; osobna kolejka, niski priorytet.

## 4. Parsowanie dokumentów

| Typ | Metoda | Uwagi |
|---|---|---|
| PDF z tekstem | Claude (PDF natywnie) lub biblioteka tekstowa jeśli tańsza | Skany → Claude czyta obraz (OCR „w cenie”) |
| DOCX | Rozpakowanie ZIP (`DecompressionStream`) + parsowanie `word/document.xml` | Działało w funduszach bez zewnętrznych bibliotek |
| XLSX | Parser w kodzie (np. SheetJS) → tabela | Harmonogramy często w XLSX |
| ZIP | Rozpakuj, przetwórz pliki wewnątrz (max 20) | |

- Tekst dzielony na fragmenty ~1500 tokenów z nagłówkiem sekcji i zakresem stron → `document_chunks` + embedding.
- Rola dokumentu (`doc_role`) ustalana z nazwy pliku + pierwszej strony: regulamin, kryteria, wzór wniosku, wyniki.
- Pusta kolejka = worker kończy od razu (żadnego pollingu w pętli).

## 5. Ekstrakcja

- Prompt: `prompts/extraction.v1.md`, schemat: `prompts/extraction.schema.json`, walidacja: `src/lib/extraction/schema.ts` (Zod, wygenerowany ze schematu JSON lub odwrotnie — jedno źródło).
- Kontekst dla modelu: metadane źródła i instytucji + tekst snapshotu (okno ~55k znaków wokół sygnałów naboru: „nabór wniosków”, „termin składania”, „alokacja”, „nr naboru”) + fragmenty regulaminu/ogłoszenia z dopiskiem `[plik: nazwa, s. X]`.
- Zasady promptu: „nie zgaduj — brak = null”, daty `YYYY-MM-DD`, kwoty liczbą bez separatorów, każde pole kluczowe z cytatem w `evidence[]`.
- Reguły po ekstrakcji (w kodzie, testowane):
  - `source_specificity = general_info` i brak terminu → `skip_general` (bez rekordu).
  - `closes_at < today` przy pierwszym wykryciu → zapis jako `archived` (dane do historii, poza kolejką weryfikacji).
  - `continuous` → zostaje w kolejce weryfikacji.
  - `funding_rate_*` > 100 lub `opens_at > closes_at` → `validation_failed`.
- Retry: błąd providera 429/5xx → retry z backoffem (max 3); 4xx (np. brak kredytów, zły klucz) → natychmiastowy alert, bez retry, job wraca do kolejki z opóźnieniem 1 h.
- Re-ekstrakcja: komenda `pnpm reextract --since=YYYY-MM-DD --status=provider_error` (lekcja: 3–4 dni cichych błędów przy wyczerpanych kredytach wymagały ręcznego odtwarzania).

## 6. Weryfikacja przez człowieka

- Panel `/app/admin/weryfikacja`: kolejka priorytetyzowana — (1) otwarte/ogłoszone z najbliższym terminem, (2) propozycje zmian, (3) nabory z harmonogramu bez ogłoszenia, (4) reszta.
- Widok: pola obok cytatów z dowodami i linkiem do źródła/dokumentu; akcje: zatwierdź, popraw (pole → `field_locks`), odrzuć, scal duplikat.
- SLA: nabór otwarty lub z terminem < 14 dni zweryfikowany w 1 dzień roboczy.

## 7. Metryki jakości (tygodniowo, w `docs/audyty/`)

- Kompletność vs lista kontrolna portalu FE (% i lista braków).
- Dokładność pól na próbie 30 naborów: `opens_at`, `closes_at`, `budget_amount`, `funding_rate_max`, beneficjenci.
- % naborów otwartych bez poziomu dofinansowania (w funduszach to była główna luka: 20/27).
- Czas od publikacji do pojawienia się w bazie (mediana).
