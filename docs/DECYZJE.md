# Rejestr decyzji (ADR)

Format: numer · data · status (przyjęta / do decyzji / zastąpiona) · decyzja · dlaczego · konsekwencje.

| # | Data | Status | Decyzja | Dlaczego | Konsekwencje |
|---|---|---|---|---|---|
| ADR-001 | 2026-11-29 | przyjęta | Nowy produkt na **grantmonitor.pl**, nowe repo i nowy projekt Supabase; budowa od zera | Rozszerzenie zakresu na wszystkie dotacje UE; uniezależnienie od Lovable Cloud (brak service_role, MCP bez uprawnień) | funduszeszkoleniowe.pl działa dalej osobno; migracja na ten silnik — osobna decyzja w F6 |
| ADR-002 | 2026-11-29 | przyjęta | Stack: Next.js + Vercel + Supabase (pgmq, pg_cron, pgvector) + Claude API; n8n tylko ops; Higgsfield do kreacji | Logika w kodzie z testami; lekcje #1, #7 z funduszy | Wymaga planu Vercel z cronami częstszymi niż raz dziennie (sprawdzić limity planu w F0) |
| ADR-003 | 2026-11-29 | przyjęta | Model przychodu: sprzedaż zweryfikowanych leadów firmom doradczym (giełda na punkty); wyszukiwarka darmowa | Wartość klienta dla doradcy: opłata 2–10 tys. zł + success fee 5–15%; abonament konkuruje z darmowym portalem FE | Priorytet: jakość leada i szybkość SDR; opinia prawna przed F4 |
| ADR-004 | — | do decyzji (F1) | Model embeddingów i wymiar wektora (roboczo 1024) | Potrzebne do RAG dokumentów i Grant Advisora | Zmiana wymiaru = nowa migracja `document_chunks` |
| ADR-005 | — | do decyzji (F2) | Wyszukiwanie pełnotekstowe: Postgres FTS (`unaccent` + polski) vs zewnętrzny silnik | Koszt vs jakość dla polskiej fleksji | `search_tsv` w `funding_calls` czeka na decyzję |
| ADR-006 | — | do decyzji (F4) | Dostawca płatności: imoje (jak w funduszach) vs Stripe | Faktury PL, BLIK, koszty | Webhooki + idempotencja niezależnie od wyboru |
| ADR-007 | — | do decyzji (przed F5) | Grant Advisor: najpierw narzędzie dla partnerów (wariant A) vs samoobsługa firm | Ryzyko kanibalizacji partnerów i odpowiedzialności | Wpływa na cennik partnera i regulamin |
| ADR-008 | — | do decyzji (przed F3) | Kto obsługuje leady: Xperteo SDR kwalifikuje i sprzedaje partnerom vs Xperteo obsługuje samo (jak decyzja z 29.11 dla leadów szkoleniowych) | Zmienia treść zgód i cennik | Treść zgody nr 2 w `consent_texts` |
