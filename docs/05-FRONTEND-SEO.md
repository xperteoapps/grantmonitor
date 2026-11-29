# 05 — Frontend i SEO

Ruch organiczny to główne źródło leadów. Strony są indeksowalne, szybkie (SSR/ISR), z danymi strukturalnymi i jasnym CTA „Sprawdź po NIP”.

## 1. Mapa URL

| Typ strony | URL | Źródło danych | Rewalidacja |
|---|---|---|---|
| Strona główna | `/` | statystyki + najbliższe nabory | 1 h |
| Lista naborów z filtrami | `/nabory` | `public_calls_list` | 15 min |
| Karta naboru | `/nabory/[slug]` | `public_call_by_slug` | on-demand (po zmianie) + 1 h |
| Kalendarz | `/kalendarz-naborow` | nabory + harmonogramy | 1 h |
| Program | `/programy/[slug]` (np. `/programy/feng`) | program + działania + nabory | 1 h |
| Działanie | `/programy/[program]/[dzialanie]` | działanie + historia naborów | 1 h |
| Instytucja | `/instytucje/[slug]` | instytucja + nabory | 1 h |
| Województwo | `/dotacje/[wojewodztwo]` | nabory regionalne + krajowe | 1 h |
| Cel inwestycji | `/dotacje-na/[cel]` (np. `/dotacje-na/maszyny-i-urzadzenia`) | nabory z celem | 1 h |
| Cel × województwo | `/dotacje-na/[cel]/[wojewodztwo]` | tylko gdy ≥ 1 aktywny nabór lub pozycja harmonogramu (inaczej `noindex`) | 1 h |
| Sprawdź po NIP | `/sprawdz-dotacje` | formularz | — |
| Dla doradców | `/dla-doradcow` | oferta giełdy leadów | statyczna |
| Panel | `/app/*` | auth | `noindex` |

- Stare/zmienione slugi → 301 (tabela `slug_redirects`). UUID w URL → 301 na slug.
- `sitemap.xml` dzielony: `sitemap-nabory.xml`, `sitemap-programy.xml`, `sitemap-landing.xml`; `lastmod` = `updated_at`.
- Strony bez treści (0 naborów, brak opisu) → `noindex` do czasu, aż będą miały treść. Żadnych tysięcy pustych kombinacji.

## 2. Tytuły i nagłówki (lekcja z GSC funduszeszkoleniowe.pl)

Ludzie wpisują mianownik i nazwę marki/programu: „kfs wrocław”, „netrix bur”, „ścieżka smart 2027”. Tytuły w miejscowniku i z nazwą na końcu tracą kliknięcia.

| Strona | Wzór `<title>` | H1 |
|---|---|---|
| Nabór | `{Nazwa programu/działania} {rok} — nabór {od–do}, dofinansowanie do {X}%` | `{Tytuł naboru}` |
| Program | `{SKRÓT} {rok} — nabory, harmonogram, dla kogo \| Grant Monitor` | `{Pełna nazwa} — aktualne nabory` |
| Województwo | `Dotacje {województwo} {rok} — aktualne nabory dla firm` | jw. |
| Cel | `Dotacje na {cel} {rok} — aktualne nabory UE i krajowe` | jw. |

Meta description: liczba aktualnych naborów + najbliższy termin + CTA. Generowana z danych, nie z AI.

## 3. Karta naboru — układ

1. Nagłówek: tytuł, status (chip), program › działanie, instytucja.
2. „W skrócie”: termin od–do (z precyzją: „planowany: II kw. 2027”), alokacja, poziom dofinansowania, dla kogo (beneficjenci, wielkość firmy), obszar, tryb.
3. CTA: „Sprawdź, czy Twoja firma się kwalifikuje” → `/sprawdz-dotacje?nabor=[slug]` (prefill celu).
4. Na co można dostać (koszty kwalifikowalne), warunki, kryteria oceny (jeśli są).
5. Dokumenty (regulamin, wzory) — linki do oryginału.
6. Historia naboru (zdarzenia: ogłoszenie, zmiana terminu, wyniki).
7. Źródło i data weryfikacji: „Zweryfikowane przez zespół Grant Monitor {data}” lub „Dane wyodrębnione automatycznie — sprawdź w źródle”.
8. Podobne nabory.

Dane strukturalne: `BreadcrumbList`, `Event` (nabór z datami) lub `GovernmentService` (do decyzji po teście w Rich Results), `FAQPage` tylko gdy FAQ jest realnie na stronie.

## 4. Wydajność i dostępność

- LCP < 2,5 s na mobile, CLS < 0,1. Brak ciężkich bibliotek po stronie klienta na stronach publicznych.
- Połowa ruchu to telefony (GSC funduszy: 549 mobile vs 547 desktop) → mobile-first, formularz NIP w 1 ekranie.
- WCAG 2.1 AA: kontrast, etykiety pól, fokus, nawigacja klawiaturą.

## 5. Zgody cookies i analityka

- Google Consent Mode v2 w trybie zaawansowanym (decyzja z 29.11.2026 dla funduszeszkoleniowe.pl, powielamy): tagi Google ładują się przed zgodą bez cookies (modelowanie konwersji), Meta Pixel / inne — dopiero po zgodzie.
- Konwersje: `nip_check_completed`, `lead_submitted`, `alert_subscribed`, `partner_signup`. Meta CAPI z serwera dla `lead_submitted` (z deduplikacją `event_id`).
- Google Search Console + Bing Webmaster od pierwszego deployu.

## 6. Design

- Kierunek: czytelny, „rejestr publiczny” — dużo bieli, typografia, tabelki, chipy statusów. Zaufanie > efekciarstwo.
- Komponenty: shadcn/ui. Design system w `src/components/ui` + tokeny w `tailwind.config`.
- Brak stockowych zdjęć ludzi. Ikony + dane.
