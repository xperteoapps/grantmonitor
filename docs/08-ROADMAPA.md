# 08 — Roadmapa, bramki, KPI

Zasada Mata z funduszy: **najpierw dane, potem monetyzacja** — ale tu lead jest produktem, więc formularz leadów wchodzi wcześnie (Faza 3), a giełda dopiero, gdy dane są wiarygodne.

| Faza | Zakres | Czas (szac.) | Bramka wyjścia (wszystko musi być spełnione) |
|---|---|---|---|
| **F0 Fundament** | Repo, Vercel, Supabase, domena, CI ze strażnikiem migracji, schemat 0001 + testy RLS, auth + role, sanitize, logi `ai_calls`, `pipeline_health`, smoke test prod | 1–2 tyg. | CI zielone; testy RLS zielone; `pnpm smoke:prod` na grantmonitor.pl zielony; cron bez sekretu → 401 |
| **F1 Dane MVP** | Seed ~80–120 źródeł (fala 1), crawl, parse-doc, triage, ekstrakcja v1, harmonogramy, dedup po `call_number`, panel źródeł i weryfikacji, alerty zdrowia | 3–4 tyg. | Kompletność ≥ 90% vs lista kontrolna portalu FE; dokładność ≥ 95% na próbie 30; 0 źródeł zatwierdzonych bez notatki; audyt kalibracyjny #1 zapisany |
| **F2 Wyszukiwarka publiczna + SEO** | Strony z `05-FRONTEND-SEO.md`, sitemap, dane strukturalne, consent mode, GSC | 2–3 tyg. | Lighthouse mobile ≥ 90 (perf, SEO, a11y); sitemap w GSC bez błędów; 0 stron pustych indeksowalnych |
| **F3 Silnik leadów** | NIP-check, GUS/KRS/CEIDG, matching v1, formularz + RPC `submit_lead`, zgody, scoring, panel SDR, raport PDF, n8n GM-01/02 | 3 tyg. | Test e2e: NIP → wynik → lead → panel SDR; testy formularza (honeypot, rate-limit, idempotencja); SLA SDR mierzone |
| **F4 Giełda leadów** | Organizacje partnerów, preferencje, oferty, punkty, płatności, faktury, zwroty, e-mail do firmy po sprzedaży | 3–4 tyg. | Opinia prawna i regulamin; testy integracyjne punktów (współbieżność, idempotencja, zwrot); pilotaż 5–10 partnerów |
| **F5 Grant Advisor** | Spec `11-GRANT-ADVISOR.md`: analiza kwalifikowalności, szkic wniosku, samoocena wg kryteriów, eksport DOCX | 4–6 tyg. | Ewaluacja na 5 realnych naborach z doradcą; 0 halucynowanych wymogów w próbie; przegląd człowieka obowiązkowy w UI |
| **F6 Skalowanie** | Fala 2–3 źródeł (WFOŚiGW, ARiMR, Interreg, LGD, programy KE), KFS/BUR (migracja z funduszeszkoleniowe.pl — osobna decyzja), JST/NGO | ciągłe | Kompletność ≥ 95% w każdej fali przed kolejną |
| **Marketing (równolegle od F2)** | Higgsfield + Meta/Google, outreach do partnerów | ciągłe | CPL < 30% średniej ceny sprzedaży leadu |

## KPI (tablica `/app/admin/kpi`, przegląd co tydzień)

| Obszar | KPI | Cel po F4 |
|---|---|---|
| Dane | Kompletność vs lista kontrolna | ≥ 95% |
| Dane | Mediana czasu publikacja → baza | ≤ 12 h |
| Dane | Dokładność pól kluczowych | ≥ 95% |
| Dane | Otwarte nabory bez % dofinansowania | ≤ 10% |
| Ruch | Kliknięcia organiczne / tydz. | trend rosnący, cel ustalony po 4 tyg. F2 |
| Lejek | Sesja → NIP-check | ≥ 3% |
| Lejek | NIP-check → lead | ≥ 25% |
| Lejek | Lead → zakwalifikowany | ≥ 50% |
| Lejek | Zakwalifikowany → sprzedany (7 dni) | ≥ 70% |
| Operacje | Mediana czasu oddzwonienia SDR | ≤ 4 h rob. |
| Biznes | Przychód z leadów / mies., marża po CPL | ustalić po pilotażu |
| Jakość | % zwrotów leadów | ≤ 10% |
