# 11 — Grant Advisor (AI przygotowujący wnioski)

Status: specyfikacja wstępna · Faza 5 · wymaga decyzji ADR-007 (model sprzedaży) i opinii prawnej przed startem.

## 1. Cel

Skrócić przygotowanie wniosku z dni do godzin, nie tracąc jakości: AI robi analizę kwalifikowalności, szkic sekcji i samoocenę wg kryteriów naboru; człowiek (doradca partnera lub Xperteo) przegląda, poprawia i odpowiada za złożenie.

**Zasada nadrzędna:** Grant Advisor niczego nie składa sam i niczego nie „obiecuje”. Każda sekcja ma ślad źródłowy (fragment regulaminu / kryterium), a eksport jest możliwy tylko po oznaczeniu sekcji jako przejrzanych przez człowieka.

## 2. Dla kogo i jak zarabia (do decyzji ADR-007)

| Wariant | Użytkownik | Przychód | Ryzyko |
|---|---|---|---|
| A (rekomendowany na start) | Partnerzy giełdy (firmy doradcze) | Pakiet wniosków w planie partnera / opłata za projekt | Niskie — wzmacnia giełdę, partnerzy płacą więcej za lead z gotowym szkicem |
| B | Xperteo jako doradca (własna obsługa leadów) | Opłata wstępna + success fee od klienta | Wymaga zespołu doradców i odpowiedzialności zawodowej |
| C (później) | Firmy samoobsługowo | Opłata za wniosek | Kanibalizacja partnerów, wyższe ryzyko błędów i odpowiedzialności |

## 3. Przepływ

```mermaid
flowchart TD
  L[Lead / projekt firmy\nlead_projects + companies] --> P[Nowy projekt Advisora\nwybór naboru]
  N[Nabór: regulamin, kryteria,\nwzór wniosku → document_chunks] --> P
  P --> K[1. Analiza kwalifikowalności\nwarunki formalne: ok / ryzyko / brak]
  K -->|brak krytyczny| STOP[Raport: dlaczego nie kwalifikuje się\n+ inne dopasowane nabory]
  K --> Q[2. Wywiad uzupełniający\nlista pytań wygenerowana z kryteriów]
  Q --> D[3. Szkic sekcji wniosku\nkażda z cytatami źródłowymi]
  D --> B[4. Budżet: kategorie kosztów\nzgodne z kosztami kwalifikowalnymi]
  B --> S[5. Samoocena wg kryteriów\npunkty szacunkowe + luki]
  S --> R[6. Przegląd człowieka\nedycja, akceptacja sekcji]
  R --> E[Eksport DOCX / PDF\nwg struktury wzoru wniosku]
```

## 4. Wymagania funkcjonalne

1. **Struktura wniosku z wzoru** — z dokumentu `application_template` (lub regulaminu) model wyciąga listę sekcji i limity znaków → `advisor_sections.section_key`. Brak wzoru → struktura domyślna dla typu naboru + ostrzeżenie.
2. **RAG tylko z dokumentów naboru** — kontekst modelu = fragmenty `document_chunks` tego naboru (+ wspólne wytyczne programu). Zakaz używania „wiedzy ogólnej” do wymogów formalnych. Każde twierdzenie o wymogu ma `advisor_section_sources`.
3. **Limity znaków** — liczone w kodzie, nie przez model; sekcja przekraczająca limit oznaczona na czerwono.
4. **Wersjonowanie** — każda generacja/edycja = nowa wersja sekcji; diff między wersjami.
5. **Samoocena** — dla każdego kryterium z `call_evaluation_criteria`: szacowana liczba punktów, uzasadnienie, co poprawić. Wyraźnie oznaczone jako szacunek.
6. **Przegląd człowieka** — status sekcji `reviewed` może ustawić tylko człowiek; eksport zablokowany, dopóki wszystkie sekcje nie są `reviewed`.
7. **Eksport** — DOCX (układ wg wzoru) + PDF podglądowy. Bez automatycznego składania w systemach naborowych (np. LSI, WOD2021).

## 5. Wymagania niefunkcjonalne

- Model: najmocniejszy dostępny do pisania (env `ANTHROPIC_MODEL_ADVISOR`), Haiku do klasyfikacji pomocniczych.
- Koszt: budżet tokenów na projekt (env `ADVISOR_MAX_COST_USD_PER_PROJECT`), widoczny licznik w UI.
- Dane firmy klienta nie trafiają do promptów innych projektów; brak trenowania na danych klientów (sprawdzić warunki API).
- Ewaluacja przed startem: 5 historycznych naborów z wnioskami, które doradca Xperteo ocenia (zgodność z regulaminem, kompletność, styl). Próg: 0 wymyślonych wymogów, ≥ 80% sekcji „do użycia po drobnych poprawkach”.

## 6. Ryzyka

- **Halucynacje wymogów** → RAG z cytatami + test „każde zdanie o wymogu ma źródło”.
- **Odpowiedzialność** → regulamin: narzędzie wspierające, odpowiedzialność za złożony wniosek po stronie wnioskodawcy/doradcy; obowiązkowy przegląd.
- **Kanibalizacja partnerów** → wariant A na start.
- **Zmiana regulaminu w trakcie naboru** → zdarzenie `corrected` na naborze oznacza projekty Advisora jako „do sprawdzenia”.
