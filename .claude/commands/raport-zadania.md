---
description: Raport końcowy zadania do wklejenia w PR (Definicja Done z CLAUDE.md §7)
---
Przygotuj raport w formacie:

## Co zmienione
(pliki, migracje, endpointy — krótko)

## Testy
- unit/integration: wynik `pnpm test`
- check:migrations: wynik
- e2e/preview: wynik (jeśli dotyczy)

## Produkcja
- SHA deployu = SHA PR: tak/nie
- `pnpm smoke:prod`: tabela wyników
- SQL potwierdzający stan danych: zapytanie + wynik

## Ryzyka i otwarte sprawy
(co może się zepsuć, co zostało poza zakresem, czy coś dopisać do docs/09 lub docs/DECYZJE.md)
