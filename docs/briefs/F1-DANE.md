# BRIEF F1 — Dane MVP (wklej do Claude Code po odbiorze F0)

Szacunek: 3–4 tyg. · Czytaj: `docs/03-PIPELINE-DANYCH.md`, `docs/10-ZRODLA-SEED.md`, `prompts/extraction.v1.md`.

## Cel

Kompletny, sprawdzalny rejestr naborów z programów krajowych i regionalnych 2021–2027 + harmonogramy (status `planned`). Kompletność ≥ 90% vs lista kontrolna portalu FE, dokładność ≥ 95% na próbie 30.

## Najpierw plan (czekaj na akcept)

Plan + progi: ile źródeł w pilotażu, jak liczysz kompletność i dokładność, budżet AI dzienny, kryteria wejścia do fali 1.

## Zakres

1. **Research źródeł → plik:** odkryj harmonogramy i listy naborów 8 programów krajowych + 16 regionalnych (start: `fe-harmonogramy-lista`). Wynik do `data/research/zrodla-fala1-<data>.json` z kodem HTTP (GET) i przykładowym naborem. Dopiero potem seed.
2. **Seed** `pnpm seed:sources` — status `draft`, rozłożone `next_check_at`.
3. **Crawl** (`/api/worker/crawl`): fetch z timeoutem, normalizacja przed hashem, `sanitize`, snapshot do Storage + `extracted_text`, linki do plików → `documents` + `pgmq.parse_doc`, paginacja dla list (min. 2 strony), `consecutive_failures` → `needs_attention` po 5.
4. **Parse-doc**: PDF (Claude natywnie dla skanów), DOCX (`DecompressionStream` + XML), XLSX, ZIP; fragmenty + embeddingi (ADR-004 — zaproponuj dostawcę i wymiar przed implementacją); rola dokumentu.
5. **Triage** (Haiku): `specific_call / call_list / schedule / general_info / irrelevant`.
6. **Ekstrakcja** v1 przez tool use ze schematem `prompts/extraction.schema.json` → Zod → reguły (skip_general, wygasłe → archived, walidacje dat i %) → dedup (numer → instytucja+tytuł+data → propozycja) → zapis + `field_evidence` + powiązania z dokumentami.
7. **Harmonogramy**: pozycje → `call_schedule_entries` z `schedule_version_date`; nowa wersja harmonogramu → stare `is_current=false`; łączenie z naborem po pojawieniu się ogłoszenia.
8. **Fixtures i ewaluacja**: min. 20 przypadków w `tests/fixtures/extraction/` (patrz prompt) + `pnpm eval:extraction`.
9. **Panele**: `/app/admin/zrodla` (lista, dry-run, checklista zatwierdzenia z notatką — bez akcji „zatwierdź wszystkie”), `/app/admin/weryfikacja` (kolejka z dowodami, `field_locks`, scalanie duplikatów, propozycje zmian).
10. **Zdrowie**: `pipeline_health` co godzinę + alerty z `docs/01 §6`; komenda `pnpm reextract`.
11. **Pilotaż**: 10 źródeł (mix: PARP, NFOŚiGW, 3 harmonogramy regionalne, 3 listy regionalne, NCBR, CPPC) → 3 dni obserwacji → raport → reszta fali 1.
12. **Audyt #1**: `/audyt-kalibracyjny` → `docs/audyty/<data>.md`.

## Kryteria odbioru

- [ ] ≥ 80 źródeł zatwierdzonych pojedynczo (SQL: każde ma `approved_by`, notatkę ≥ 10 znaków).
- [ ] Kompletność vs lista kontrolna ≥ 90% (raport z listą braków i przyczyn).
- [ ] Dokładność ≥ 95% na próbie 30 (raport pole po polu).
- [ ] ≥ 1 harmonogram regionalny i 1 krajowy sparsowany do `call_schedule_entries`.
- [ ] 0 błędów cichych: każdy błąd w `extraction_runs`/`ai_calls` ma status HTTP i komunikat providera.
- [ ] Test awarii: wyłączony klucz API → alert w ≤ 1 h; po przywróceniu `pnpm reextract` odtwarza zaległości.
- [ ] Smoke prod + SQL w PR.

## Pułapki

- Strony list instytucji zmieniają się codziennie przez daty/liczniki — bez normalizacji przed hashem każdy crawl to „zmiana” i koszt AI rośnie.
- Harmonogramy regionalne potrafią mieć setki wierszy — ekstrakcja w partiach, limit `maxItems` w schemacie.
- KPO: tylko otwarte nabory, kończy się w 2026 — nie inwestuj w głęboki crawling.
- Nie twórz naboru z pozycji harmonogramu — to osobna tabela.
