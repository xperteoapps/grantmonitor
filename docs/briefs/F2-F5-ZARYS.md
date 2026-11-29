# Briefy F2–F5 — zarys

Szczegółowe briefy powstają w projekcie Claude.ai po odbiorze poprzedniej fazy (z liczbami z bazy). Poniżej zakres i bramki, żeby architektura F0–F1 nie zablokowała kolejnych faz.

## F2 — Wyszukiwarka publiczna + SEO
- Strony i URL-e z `docs/05-FRONTEND-SEO.md`, RPC publiczne z testami kontraktowymi, ISR + rewalidacja on-demand po zmianie naboru.
- ADR-005 (wyszukiwanie pełnotekstowe) przed implementacją listy.
- Consent Mode v2 (tryb zaawansowany), GTM, GSC, Bing.
- Bramka: Lighthouse mobile ≥ 90; 0 indeksowalnych pustych stron; sitemap bez błędów w GSC.

## F3 — Silnik leadów
- `/sprawdz-dotacje` (2 kroki), GUS BIR/KRS/CEIDG/Biała lista z cache 30 dni, matching v1 (reguły: województwo, wielkość firmy, cel, beneficjent, status/termin) + uzasadnienie Haiku.
- RPC `submit_lead` (transakcja, idempotencja), honeypot, rate-limit, normalizacja, zgody wersjonowane (ADR-008 rozstrzyga treść zgody nr 2).
- Scoring `docs/04 §3`, panel SDR z SLA, raport PDF e-mailem, n8n GM-01/GM-02, Meta CAPI.
- Bramka: e2e NIP → lead → SDR; testy formularza; mediana oddzwonienia mierzona.

## F4 — Giełda leadów
- Organizacje partnerów (jedna na NIP), preferencje, oferty (shared/exclusive/meeting), widok zanonimizowany przed zakupem.
- Punkty: RPC `purchase_lead`, `grant_points`, `refund_lead` — transakcje, `FOR UPDATE`, idempotencja; testy współbieżności.
- Płatności (ADR-006) + faktury + webhooki z podpisem; parytet planów kod ↔ baza.
- Bramka: opinia prawna + regulamin giełdy; pilotaż 5–10 partnerów; 0 rozjazdów sald w teście obciążeniowym.

## F5 — Grant Advisor
- Spec `docs/11-GRANT-ADVISOR.md`; ADR-007 przed startem.
- Migracja tabel `advisor_*`, RAG po `document_chunks` naboru, struktura z wzoru wniosku, limity znaków w kodzie, samoocena wg `call_evaluation_criteria`, wersjonowanie sekcji, blokada eksportu bez przeglądu człowieka, eksport DOCX.
- Bramka: ewaluacja na 5 naborach z doradcą, 0 wymyślonych wymogów, ≥ 80% sekcji „do użycia po drobnych poprawkach”.
