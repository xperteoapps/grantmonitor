# 06 — Marketing, kreacje (Higgsfield) i automatyzacje n8n

Płatny ruch kierujemy tam, gdzie jest termin: kampanie startują, gdy nabór jest ogłoszony lub planowany w ciągu 60 dni, i kończą się z naborem.

## 1. Kanały

| Kanał | Cel | Uwagi |
|---|---|---|
| SEO (strony naborów, programów, celów) | Główne źródło leadów | Patrz `05-FRONTEND-SEO.md` |
| Meta Ads (FB/IG) | Leady na konkretne nabory i cele (maszyny, OZE, cyfryzacja) | Lead Ads lub landing `/sprawdz-dotacje`; targetowanie: właściciele firm, branże, regiony naboru |
| Google Ads Search | Frazy z intencją: „dotacje na maszyny 2027”, „{program} nabór” | Tylko frazy z aktywnym naborem |
| Newsletter / alerty | Powracający użytkownicy, nurturing | Double opt-in |
| Outreach do partnerów (podaż) | Firmy doradcze kupujące leady | Apollo + LinkedIn, lista z Oferteo/rejestrów |
| Outreach do beneficjentów | Firmy kończące projekty FE (lista projektów MFiPR) | Tylko B2B na adresy firmowe, z podstawą prawną — ADR przed startem |

## 2. Pipeline kreacji z Higgsfield

```mermaid
flowchart LR
  A[DB: nabór 'hot'\nopen/announced, budżet ≥ 50 mln\nlub cel z wysokim popytem] -->|webhook call.hot| B[n8n]
  B --> C[Claude: brief kreacji\nhook, 3 warianty copy, scenariusz 9:16 15 s]
  C --> D[Higgsfield: wideo / grafika\nwg presetu marki]
  D --> E[Akceptacja człowieka\nSlack: approve/reject]
  E -->|approve| F[Meta Ads: kampania PAUSED\nprzez konektor]
  E -->|reject| C
  F --> G[Mat włącza kampanię]
```

Zasady:
- Higgsfield generuje tylko materiały wizerunkowe i informacyjne (tekst na ekranie: program, kwota, termin). **Żadnych realistycznych „klientów” mówiących, że dostali dotację** (wprowadzanie w błąd), żadnych logotypów instytucji UE/ministerstw w sposób sugerujący, że jesteśmy portalem rządowym, żadnych osób publicznych.
- Każda kreacja zawiera fakty z bazy (termin, alokacja, % dofinansowania) — n8n pobiera je z RPC, nie z pamięci modelu.
- Formaty: 9:16 (Reels/Stories/TikTok), 1:1 i 4:5 (feed), 16:9 (YouTube). Długość 10–20 s, napisy wpalone (większość ogląda bez dźwięku).
- Biblioteka: kreacje zapisywane w folderze Higgsfield per program + w Storage `marketing/` z metadanymi (nabór, data, wynik kampanii).
- Kampanie zawsze tworzone w statusie PAUSED; włącza człowiek.
- Ograniczenie kosztów: budżet kredytów Higgsfield miesięcznie (env `HIGGSFIELD_MONTHLY_CREDITS`), n8n sprawdza saldo przed generacją.

## 3. Workflow n8n (lista docelowa)

| Workflow | Trigger | Akcja |
|---|---|---|
| GM-01 Lead tier A → SDR | webhook `lead.created` (tier A) | Slack + SMS do SDR |
| GM-02 Lead zakwalifikowany → Sheets | webhook `lead.qualified` | wiersz w arkuszu raportowym |
| GM-03 Meta Lead Ads → API | Meta webhook | POST `/api/public/lead` z podpisem HMAC |
| GM-04 Nabór hot → kreacje | webhook `call.hot` | pipeline Higgsfield (wyżej) |
| GM-05 Digest dzienny dla Mata | cron 07:30 | liczby z `pipeline_health` + leady z wczoraj |

Zasady n8n (lekcje): każdy workflow po zapisaniu → `publish` → test wykonania → sprawdzenie, że wykonanie się pojawiło. Webhooki z bazy podpisane HMAC (`N8N_WEBHOOK_SECRET`). n8n nie zapisuje do tabel danych — tylko woła API aplikacji.

## 4. Komunikacja (copy)

- Obietnica: „Sprawdź w 60 sekund, na jakie dotacje kwalifikuje się Twoja firma”. Nie: „dostaniesz dotację”.
- Dowód: liczba monitorowanych źródeł, data ostatniej aktualizacji, weryfikacja przez człowieka.
- Wyróżnik vs. portal FE: dopasowanie do konkretnej firmy, nabory planowane, kontakt z doradcą w kilka godzin.
