# 02 — Model danych

Źródło prawdy: `supabase/migrations/*`. Typy TS: `pnpm db:types` → `src/lib/db/types.ts`. Ten plik opisuje intencję i kontrakty, nie zastępuje migracji.

## 1. Domeny i tabele

| Domena | Tabele | Kto pisze | Kto czyta |
|---|---|---|---|
| Słowniki | `dict_beneficiary_types`, `dict_project_goals` | migracje | wszyscy |
| Katalog | `institutions`, `programs`, `program_measures` | weryfikator | wszyscy |
| Źródła | `sources`, `source_runs`, `source_snapshots` | worker (service_role), weryfikator (zatwierdzenie) | personel |
| Dokumenty | `documents`, `document_chunks` | worker | anon: metadane; personel: tekst |
| Nabory | `funding_calls` + `call_beneficiary_types`, `call_project_goals`, `call_requirements`, `call_evaluation_criteria`, `call_documents` | worker, weryfikator | anon (tylko `ai_extracted`/`human_verified`) |
| Harmonogramy | `call_schedule_entries` | worker | anon (`is_current`) |
| Dowody i historia | `field_evidence`, `funding_call_events`, `field_locks`, `call_change_proposals` | worker, trigger, weryfikator | anon: dowody i zdarzenia; personel: blokady i propozycje |
| Logi | `ai_calls`, `extraction_runs`, `pipeline_health` | worker, pg_cron | personel |
| Leady | `companies`, `company_enrichments`, `contacts`, `lead_projects`, `lead_project_goals`, `leads`, `lead_matches`, `sdr_activities` | RPC `submit_lead`, SDR | personel; partner tylko przez RPC po zakupie |
| Zgody | `consent_texts`, `consents` (append-only), `lead_submission_log` | RPC | admin |
| Partnerzy | `organizations`, `organization_members`, `partner_preferences`, `point_transactions` | RPC (punkty), członkowie (preferencje) | członkowie organizacji |
| Alerty / lista | `alert_subscriptions` (`source`: `waitlist`/`alerts`, double opt-in: `confirm_token_hash`, `confirm_expires_at`), `email_deliveries`, `alert_log` (dedup alertów ops) | RPC `waitlist_*`, worker, `alert_claim` | admin |
| Grant Advisor (Faza 5) | `advisor_projects`, `advisor_sections`, `advisor_section_sources` | aplikacja | członkowie organizacji / właściciel projektu |

## 2. Kluczowe kontrakty

1. **`funding_calls` to jedyny model naboru.** Strony, sitemap, statystyki, alerty i matching czytają przez RPC: `public_calls_list(filters)`, `public_call_by_slug(slug)`, `public_registry_stats()`, `public_sitemap_calls()`, `match_calls_for_profile(profile)`. Każdy RPC ma test kontraktowy (kształt odpowiedzi).
2. **Klucz deduplikacji:** (1) `call_number` znormalizowany (wielkie litery, bez spacji, `/` zachowany); (2) gdy brak numeru: `institution_id` + znormalizowany tytuł (unaccent, lower, odmiany nazw urzędów) + `opens_at` ±7 dni; (3) gdy nadal niepewne → `call_change_proposals`, nie nowy rekord.
3. **Ochrona ręcznych korekt:** `verification_status='human_verified'` lub wpis w `field_locks` → ekstrakcja nie robi UPDATE tego pola, tylko `call_change_proposals`.
4. **Status naboru wyliczany regułą** (funkcja `compute_call_status`, test jednostkowy): `planned` (tylko harmonogram) → `announced` (ogłoszenie, `opens_at` w przyszłości) → `open` → `closed` (po `closes_at`) → `results` → `archived` (90 dni po zamknięciu, pg_cron). `continuous` nie wygasa automatycznie, tylko po sygnale ze źródła.
5. **Harmonogram ↔ nabór:** gdy pojawia się ogłoszenie, worker łączy `call_schedule_entries.linked_call_id` (po `measure_code` + oknie dat). Niepołączona pozycja z `planned_opens_at` w przeszłości > 30 dni → kolejka weryfikacji („nabór z harmonogramu nie pojawił się”).
6. **Typy zamiast worków JSON.** Priorytety, koszty kwalifikowalne, warunki → `call_requirements` z `kind`. `jsonb` dopuszczalny tylko jako surowy zapis audytowy (`raw_row`, `result`, `raw`), którego logika biznesowa nie czyta.
7. **Kwoty** w PLN jako `numeric(16,2)`; waluta w `currency`. Procenty jako `numeric(5,2)` 0–100.
8. **Terytorium:** kody TERYT (województwo 2 cyfry, powiat 4 cyfry). Pusta tablica `voivodeships` = cała Polska.
9. **Zgody** są append-only (trigger). Wycofanie = nowy wiersz `granted=false`. Każda zgoda wskazuje dokładną wersję treści (`consent_text_id`).
10. **Punkty** wyłącznie przez RPC z `idempotency_key` i blokadą `FOR UPDATE` na organizacji; saldo = `sum(delta)`; nigdy kolumna „balance” aktualizowana z aplikacji.

## 2a. RPC serwerowe (F0) — wykonuje wyłącznie `service_role`

| RPC | Migracja | Po co |
|---|---|---|
| `queue_send/read/delete/archive(p_queue, …)`, `queue_lengths()` | 0002 | Wrappery pgmq z białą listą kolejek `crawl, extract, parse_doc, enrich, notify` |
| `pipeline_health_snapshot()` | 0002 | Snapshot metryk (pg_cron co godzinę o :05) |
| `archive_expired_calls()`, `purge_technical_logs()` | 0002 | Utrzymanie (pg_cron codziennie) |
| `alert_claim()`, `alert_record_error()` | 0002 | Atomowa deduplikacja alertów |
| `ai_cost_today_usd()` | 0002 | Budżet dzienny AI |
| `waitlist_subscribe/confirm/unsubscribe()` | 0003 | Lista „Wkrótce”: rate-limit, idempotencja, zgoda, double opt-in w jednej transakcji |

Kolumny dodane w F0: `ai_calls.status` (`ok`/`error`/`budget_blocked`), `attempt`, `provider_request_id`, `cache_write_tokens`; `lead_submission_log.idempotency_key` (unikalny per endpoint).

## 3. Wzorce RLS

- Tabele publiczne: polityka `select to anon, authenticated` + zapis tylko personel.
- Tabele personelu: `public.has_platform_role('verifier'|'sdr'|'admin')` (admin ma wszystko).
- Tabele organizacji: `public.is_org_member(org_id)`.
- Brak polityki = brak dostępu poza `service_role` (np. `lead_submission_log`) — celowo.
- **Kolumny wrażliwe** (np. `documents.parsed_text`): `REVOKE SELECT ON tabela FROM anon, authenticated` + `GRANT SELECT (kolumny) TO anon, authenticated` (obie role! — lekcja #33). Sam `REVOKE SELECT (kolumna)` nie działa przy grancie tabelowym.
- Każda migracja z nową tabelą → test RLS: anon czyta tylko to, co powinien; authenticated bez roli nie widzi leadów; członek org A nie widzi transakcji org B.

## 4. Grant Advisor — tabele (migracja w Fazie 5)

| Tabela | Kolumny kluczowe | Uwagi |
|---|---|---|
| `advisor_projects` | `id, org_id, company_id, call_id, lead_project_id, status (draft/in_review/approved/submitted/won/lost), created_by` | Właściciel = organizacja partnera lub Xperteo |
| `advisor_sections` | `id, project_id, section_key, version, content_md, status (generated/edited/reviewed/approved), model, prompt_version, reviewed_by` | Każda generacja = nowa wersja, nic nie nadpisujemy |
| `advisor_section_sources` | `section_id, chunk_id, criterion_id` | Ślad: z którego fragmentu regulaminu / kryterium wynika treść |
| `advisor_checks` | `project_id, criterion_id, result (ok/risk/fail), note` | Samoocena wniosku wg kryteriów naboru |

Fundament już jest w 0001: `documents` + `document_chunks` (embeddingi), `call_evaluation_criteria`, `call_requirements`, `lead_projects`.

## 5. Otwarte decyzje (ADR)

- ADR-004: model embeddingów i wymiar wektora (domyślnie 1024).
- ADR-005: `search_tsv` — trigger z `unaccent` + słownik polski vs. wyszukiwarka zewnętrzna.
- ADR-006: dostawca płatności (imoje jak w funduszeszkoleniowe.pl vs Stripe).
