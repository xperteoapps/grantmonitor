# 00 — PRD: Grant Monitor (grantmonitor.pl)

Wersja 1.0 · 29.11.2026 · Właściciel: Mat (Xperteo)

## 1. Problem

- Firma, która planuje inwestycję (maszyny, B+R, OZE, cyfryzacja, eksport, szkolenia), nie wie, czy i kiedy będzie nabór, który ją sfinansuje. Oficjalny portal FE ma wyszukiwarkę, ale bez dopasowania do konkretnej firmy, bez kwot na liście i bez eksportu/API; prasa opisuje ją jako trudną nawet dla doradców.
- Firma doradcza dotacyjna potrzebuje klientów z konkretnym projektem i czasem na przygotowanie wniosku. Dziś kupuje ogólne zapytania („chcę dotację”) w marketplace’ach albo robi własny marketing.

## 2. Rozwiązanie

1. **Rejestr naborów** — wszystkie nabory UE/krajowe dla firm, z historią zmian (ogłoszenie, przesunięcie terminu, zmiana alokacji, wyniki), weryfikowany przez człowieka.
2. **Wczesne okno** — harmonogramy naborów parsowane do statusu `planned`, żeby firma i doradca wiedzieli z wyprzedzeniem.
3. **Sprawdzenie po NIP** — firma wpisuje NIP + cel + budżet + termin → lista dopasowanych naborów z uzasadnieniem i szacunkiem dofinansowania.
4. **Lead** — w tym momencie zbieramy projekt i zgodę; SDR oddzwania, kwalifikuje, lead trafia do partnera.
5. **Giełda dla partnerów** — firmy doradcze kupują leady za punkty (wspólne/na wyłączność/spotkanie), ustawiają regiony i typy projektów.
6. **Grant Advisor** (po MVP) — AI przygotowuje szkic wniosku na podstawie regulaminu, kryteriów oceny i danych projektu; człowiek przegląda i składa. Drugie źródło przychodu: opłata za wniosek / pakiet dla partnerów / success fee.

## 3. Użytkownicy

| Persona | Cel | Wejście | Konwersja |
|---|---|---|---|
| Właściciel MŚP (prod./usługi) | „Czy jest dotacja na moją maszynę/halę/PV?” | Google (np. „dotacje na maszyny 2027 [województwo]”), Meta Ads | Sprawdzenie po NIP → lead |
| Dyrektor finansowy średniej/dużej firmy | Kalendarz naborów pod budżet inwestycyjny | Google, newsletter | Alert + konsultacja |
| Firma doradcza (kupujący) | Leady z projektem i terminem | Outreach Xperteo, polecenia | Konto partnera, zakup punktów |
| SDR Xperteo (wewn.) | Szybko zakwalifikować lead | Panel `/app/sdr` | Status leada + notatka |
| Weryfikator danych (wewn.) | Zatwierdzić/poprawić nabór | Panel `/app/admin/weryfikacja` | `human_verified` |

Poza zakresem MVP: osoby prywatne (granty dla osób), JST, NGO, uczelnie — mają osobne ścieżki w Fazie 6. Ruch B2C (np. „dotacja z urzędu pracy na start”) kierujemy na lekką stronę informacyjną bez formularza dla firm (wniosek z GSC funduszeszkoleniowe.pl: ruch prywatny zapisuje się na alerty, nie konwertuje w lead B2B).

## 4. Zakres MVP (Fazy 0–4)

**W zakresie**
- Programy: FENG, FEnIKS, FERS, FERC, FEPW, 16 × FE dla [regionu], KPO (tylko otwarte), NFOŚiGW.
- Typy rekordów: nabór (`funding_calls`), pozycja harmonogramu (`call_schedule_entries`), dokumenty naboru (regulamin, załączniki), zdarzenia.
- Publiczne strony: nabór, program, działanie, instytucja, województwo, cel inwestycji, kalendarz.
- Sprawdzenie po NIP, wynik dopasowania, formularz leada, raport PDF na e-mail.
- Panel SDR, panel weryfikacji danych, panel źródeł z health-checkiem.
- Giełda leadów dla partnerów (punkty, pakiety, płatność online).
- Alerty e-mail (nowy nabór pasujący do profilu, zmiana terminu).

**Po MVP — Grant Advisor (Faza 5, spec: `11-GRANT-ADVISOR.md`)**
- Moduł AI, który przygotowuje wniosek o dofinansowanie: analiza kwalifikowalności, plan projektu, budżet, odpowiedzi na kryteria oceny, sekcje opisowe — zawsze z przeglądem człowieka (doradca partnera lub Xperteo) przed złożeniem.
- Model danych MVP już przewiduje Grant Advisora (dokumenty naboru w fragmentach z embeddingami, kryteria oceny jako struktura, projekt firmy w `lead_projects`), żeby nie przebudowywać schematu.

**Poza zakresem MVP**
- Aplikacja mobilna.
- Płatne plany dla firm szukających dotacji.

## 5. Metryki sukcesu (patrz `08-ROADMAPA.md` → KPI)

- Kompletność: ≥ 95% naborów z list kontrolnych portalu FE wykrytych ≤ 24 h od publikacji.
- Dokładność: ≥ 95% pól kluczowych poprawnych w losowej próbie 30 naborów/tydzień.
- Lead: ≥ 3% sesji organicznych na stronach naborów → sprawdzenie po NIP; ≥ 25% sprawdzeń → lead; ≥ 50% leadów zakwalifikowanych przez SDR; ≥ 70% zakwalifikowanych sprzedanych w 7 dni.
- Czas oddzwonienia SDR: mediana ≤ 4 h robocze (konkurencja deklaruje 48 h).

## 6. Zasady produktowe

- Informacja publiczna o naborze jest darmowa i indeksowalna. Za „paywallem” nie chowamy faktów, tylko pracę (raport dopasowania, konsultacja).
- Każda liczba na stronie ma źródło (link do dokumentu + cytat w `field_evidence`).
- Nie obiecujemy dotacji. Copy: „sprawdź szanse”, „dopasowanie”, nigdy „gwarantujemy”.
- Lead trafia do partnera tylko z wyraźną zgodą na przekazanie danych wskazanym kategoriom odbiorców (patrz `07-BEZPIECZENSTWO-RODO.md`).
