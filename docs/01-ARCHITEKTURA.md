# 01 — Architektura

## 1. Widok ogólny

```mermaid
flowchart LR
  subgraph Zrodla[Źródła publiczne]
    H[Harmonogramy PDF/DOCX/XLSX]
    O[Strony ogłoszeń instytucji]
    A[Załączniki: regulaminy, kryteria]
  end

  subgraph Vercel[Vercel — Next.js]
    CR[/api/cron/* \n schedule → enqueue/]
    WK[/api/worker/* \n konsumenci kolejek/]
    WEB[Strony publiczne SSR/ISR]
    APP[/app — panele: SDR, weryfikacja, partner, admin/]
    API[/api/public/* — formularze, NIP-check/]
  end

  subgraph SB[Supabase]
    DB[(Postgres + RLS)]
    Q[[pgmq: crawl, extract, parse_doc, enrich, notify]]
    ST[(Storage: snapshoty, pliki)]
    VEC[(pgvector: fragmenty dokumentów)]
    CRON[pg_cron: utrzymanie, archiwizacja]
  end

  CL[Claude API]
  GUS[GUS BIR / KRS / CEIDG / Biała lista]
  RS[Resend]
  N8N[n8n — tylko ops]
  HF[Higgsfield]
  META[Meta / Google Ads]

  CR --> Q
  Q --> WK
  WK --> Zrodla
  WK --> ST
  WK --> CL
  WK --> DB
  API --> GUS
  API --> DB
  DB --> WEB
  DB --> APP
  WK --> RS
  DB -- webhook: lead.qualified, call.new --> N8N
  N8N --> HF --> META
```

## 2. Komponenty i odpowiedzialności

| Komponent | Odpowiada za | Nie robi |
|---|---|---|
| `/api/cron/schedule-crawl` (co 15 min) | Wybiera źródła z `next_check_at <= now()` i wrzuca joby do `pgmq.crawl` | Nie pobiera stron |
| `/api/worker/crawl` (co 2 min, wychodzi przy pustej kolejce) | Pobiera stronę/plik, liczy hash, zapisuje snapshot, przy zmianie → `pgmq.extract`; linki do plików → `pgmq.parse_doc` | Nie woła Claude |
| `/api/worker/parse-doc` | Pobiera PDF/DOCX/XLSX/ZIP, wyciąga tekst (PDF → Claude natywnie, DOCX/XLSX → parser w kodzie), dzieli na fragmenty, embeddingi | Nie tworzy naborów |
| `/api/worker/extract` | Snapshot + teksty dokumentów → Claude (prompt `prompts/extraction.v1.md`) → walidacja Zod → dedup → upsert / propozycja zmiany → zdarzenia | Nie nadpisuje `human_verified` |
| `/api/worker/enrich` | NIP → GUS BIR, KRS, CEIDG, Biała lista → `companies` | — |
| `/api/worker/notify` | Alerty i digesty e-mail przez Resend, z deduplikacją `email_deliveries` | — |
| `/api/public/nip-check` | Walidacja NIP, wzbogacenie (cache 30 dni), dopasowanie, zwrot wyników | Nie zapisuje leada bez zgody |
| `/api/public/lead` | Formularz leada: honeypot, rate-limit, idempotencja, RPC `submit_lead()` | — |
| `/api/cron/health-alerts` (co godzinę o :10) | Progi alertów z §6 na podstawie `pipeline_health` → `src/lib/alerts.ts` | Nie liczy metryk (robi to pg_cron) |
| `pg_cron` | `pipeline-health-hourly` (:05), `archive-expired-calls-daily` (02:15 UTC), `purge-technical-logs-daily` (02:45 UTC) | Nie woła HTTP aplikacji (unikamy podwójnych schedulerów) |
| n8n | Webhooki z bazy (`lead.qualified`, `lead.sold`, `call.new_hot`) → Slack/Sheets/e-mail, pipeline kreacji Higgsfield | Zero zapisu do tabel danych |

**Dlaczego Vercel Cron + pgmq zamiast n8n jako schedulera:** w funduszeszkoleniowe.pl logika w nodach n8n rosła bez testów, workflow zapisany ≠ opublikowany kosztował 3 dni harvestera, a polling pustej kolejki co minutę spalał limit wykonań. Tu cała logika jest w kodzie z testami; n8n reaguje tylko na zdarzenia.

**Limity czasu funkcji:** każdy job ma budżet ≤ 60 s. Worker bierze z kolejki tyle jobów, ile zmieści w ~4 min, i kończy. Duży PDF > 60 s → dzielimy (strony) albo przenosimy do Supabase Edge Function. Workery: `maxDuration = 300`, budżet `WORKER_BATCH_SECONDS=240` (ADR-002a — rzeczywisty limit potwierdzić `vercel inspect --json` po deployu).

## 3. Środowiska

| Env | URL | Baza | Uwagi |
|---|---|---|---|
| local | localhost:3000 | `supabase start` | seed testowy |
| preview | `*.vercel.app` per PR | Supabase branch (preview) | e2e Playwright |
| production | `https://grantmonitor.pl` | Supabase prod | smoke test po każdym deployu |

Domena: `grantmonitor.pl` (apex) + `www` → 301 na apex. E-mail nadawcy: `powiadomienia@grantmonitor.pl` (domena zweryfikowana w Resend, SPF/DKIM/DMARC).

## 4. Zmienne środowiskowe

Patrz `.env.example`. Zasada: klucze serwerowe bez prefiksu `NEXT_PUBLIC_`. `SUPABASE_SERVICE_ROLE_KEY` używany wyłącznie w workerach i route handlerach serwerowych, nigdy w komponentach klienckich.

## 5. AI — zasady użycia Claude

| Zadanie | Model (env) | Wejście | Wyjście |
|---|---|---|---|
| Ekstrakcja naboru | `ANTHROPIC_MODEL_EXTRACTION` (Sonnet) | snapshot + fragmenty dokumentów | JSON wg `prompts/extraction.schema.json` |
| Parsowanie harmonogramu | `ANTHROPIC_MODEL_EXTRACTION` | tekst/tabela harmonogramu | lista `call_schedule_entries` |
| Triage strony (czy to nabór?) | `ANTHROPIC_MODEL_FAST` (Haiku) | tytuł + 2k znaków | `specific_call / schedule / general_info / irrelevant` |
| Uzasadnienie dopasowania | `ANTHROPIC_MODEL_FAST` | profil firmy + nabór | 2–3 zdania po polsku |
| OCR / PDF | `ANTHROPIC_MODEL_EXTRACTION` (PDF natywnie) | plik | tekst |

- Każde wywołanie zapisuje wiersz w `ai_calls`: model, tokeny in/out, koszt, latencja, status HTTP, kod błędu providera, `prompt_version`.
- Dzienny budżet kosztów (`AI_DAILY_BUDGET_USD`, doba UTC — ADR-013) — po przekroczeniu worker przechodzi w tryb tylko-triage i wysyła alert.
- Prompt caching dla stałej części promptu.
- Zmiana promptu = nowy plik `prompts/extraction.vN.md` + bump `prompt_version`; ewaluacja na zbiorze `tests/fixtures/extraction/` przed wdrożeniem.

## 6. Obserwowalność

- `pipeline_health` (co godzinę, pg_cron): źródła sprawdzone w 24 h, % błędów crawl, % błędów ekstrakcji, snapshoty bez ekstrakcji > 6 h, długości kolejek, nowe nabory 24 h, załączniki 24 h, koszt AI 24 h.
- Alerty (Resend do Mata): błędy ekstrakcji > 20%/h, kolejka `extract` > 200 przez 2 h, 0 nowych snapshotów w 12 h, koszt AI > budżet, źródło 5× z rzędu błąd → `needs_attention`.
- Strona `/app/admin/health` — te same liczby + wykres 14 dni.
- Sentry dla wyjątków w route handlerach.
