# 10 — Źródła: pierwsza fala

Plik danych: `data/sources.seed.json` — **8 źródeł zweryfikowanych dry-runem 30.11.2026** (z 15 startowych: 3 zamienione na właściwe URL-e, 1 usunięte, reszta w `todo` z powodem). Raport: `data/research/zrodla-fala1-2026-11-30.json`. Cel fali 1: ~80–120 źródeł.

## Jak seedować (procedura, bez wyjątków)

1. **Research najpierw do pliku:** wynik odkrywania (np. lista harmonogramów 16 programów regionalnych) zapisz do `data/research/zrodla-fala1-RRRR-MM-DD.json` z polami: url, HTTP status GET, data sprawdzenia, typ strony, przykładowy nabór z ostatnich 12 mies.
2. **Weryfikacja dry-runem crawlera:** `GET /api/admin/dry-run?url=<url>` (preview albo panel z rolą verifier). Pokazuje dokładnie to, co zobaczy crawler: status, tekst po normalizacji, sygnały, numery naborów, linki do plików, a przy pustej treści `rawHead` (diagnoza JS / anty-bot). Sam `curl` nie wystarcza — zwraca 200 także dla bramek anty-bot i stron renderowanych JS.
3. **Seed jako `draft`:** skrypt `pnpm seed:sources` wstawia z `scope_approved=false`, `status='draft'`, `next_check_at` rozłożone losowo w 6 h (żeby nie odpalić wszystkich naraz).
4. **Dry-run:** dla każdego źródła crawl + triage + ekstrakcja w trybie `dry_run=true` (bez zapisu naborów) → raport w panelu.
5. **Zatwierdzenie per źródło** w panelu (notatka ≥ 10 znaków). Pilotaż: najpierw 10 źródeł, 3 dni obserwacji, dopiero potem reszta.
6. **Sprawdź `check_interval_minutes`** każdego wpisu (≤ 720).

## Priorytet fali 1

1. Lista harmonogramów portalu FE → harmonogramy wszystkich 8 programów krajowych i 16 regionalnych (to daje status `planned` z wyprzedzeniem).
2. Strony list naborów instytucji: PARP, NCBR, BGK, NFOŚiGW, CPPC + instytucje zarządzające/pośredniczące programów regionalnych (zwykle 2–4 na województwo: urząd marszałkowski, WUP, agencja rozwoju regionalnego).
3. KPO — tylko instytucje z otwartymi naborami.
4. Listy kontrolne (portal FE, zestawienia MFiPR) — do audytu kompletności, nie do tworzenia naborów.

## Wzorce, które już znamy

- Numery naborów 2021–2027 mają format `{PROGRAM}.{PRIORYTET}.{DZIAŁANIE}-{INSTYTUCJA}.{NR}-{SEKW}/{RR}`, np. `FENG.01.01-IP.02-001/26`, `FENX.01.05-IW.01-003/25`, `FERC.02.03-IP.01-005/26`. Parser numeru w `src/lib/calls/call-number.ts` z testami na tych przykładach.
- Harmonogramy regionalne są aktualizowane uchwałami zarządu województwa (często z plikiem „opis zmian”) — każda nowa wersja tworzy nowe `call_schedule_entries` z `schedule_version_date`, stare → `is_current=false`.
- Harmonogramy bywają w PDF, DOCX i XLSX — parse-doc musi obsłużyć wszystkie trzy.
- Lista naborów NFOŚiGW jest paginowana (`?page=N`) — crawler musi przejść min. 2 pierwsze strony.
- **Pułapki z researchu 30.11.2026:**
  - bramka **Imperva Incapsula** (PARP) zwraca HTTP 200 z ~200 B HTML — nie obchodzimy zabezpieczeń;
  - **rejestr gov.pl** (ARiMR, CPPC) renderuje listy JS — w HTML jest tylko `{"register":{"columns":[]}}`;
  - harmonogramy na portalu FE i FERS: link „Pobierz dokument: XLSX” **bez rozszerzenia w URL**;
  - harmonogramy regionalne trzymają **archiwum wersji** na tej samej stronie — bieżąca wersja bywa na końcu;
  - **stare serwisy 2014–2020** (wrpo.wielkopolskie.pl, rpo.dolnyslask.pl) wciąż działają i wyglądają na żywe;
  - NCBR ma **URL z rokiem** (`harmonogram-konkursow-2026`).

