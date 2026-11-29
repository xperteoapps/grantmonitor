---
description: Dodanie i przygotowanie nowego źródła naborów do zatwierdzenia (bez zatwierdzania)
argument-hint: <url> [program_code]
---
Dodaj źródło $ARGUMENTS zgodnie z docs/03-PIPELINE-DANYCH.md §2 i docs/10-ZRODLA-SEED.md.

1. Sprawdź GET (nie HEAD): kod HTTP, czy strona to lista ogłoszeń/ogłoszenie/harmonogram, a NIE opis programu.
2. Zapisz wynik do `data/research/zrodla-<data>.json` ZANIM cokolwiek wstawisz do bazy.
3. Wstaw do `sources` jako `status='draft'`, `scope_approved=false`, właściwy `source_kind`, `check_interval_minutes` ≤ 720.
4. Uruchom dry-run (crawl + triage + ekstrakcja bez zapisu naborów) i pokaż wynik.
5. NIE zatwierdzaj źródła. Zatwierdza człowiek w panelu, z notatką. Podaj rekomendację: zatwierdzić / poprawić URL / odrzucić + dlaczego.
