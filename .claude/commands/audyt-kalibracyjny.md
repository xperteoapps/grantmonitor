---
description: Cotygodniowy audyt kalibracyjny źródeł i kompletności naborów
---
1. Wylosuj 12 aktywnych, zatwierdzonych źródeł (SQL z `order by random()`), pokaż zapytanie.
2. Dla każdego: pobierz stronę, wypisz nabory widoczne na stronie z ostatnich 60 dni, porównaj z `funding_calls` (po `call_number`, potem tytule i datach).
3. Audyt kompletności: pobierz listę kontrolną portalu FE (źródło `fe-lista-naborow-kontrolna`) dla statusu „aktualny” i porównaj po `call_number`.
4. Zapisz raport do `docs/audyty/<RRRR-MM-DD>.md`: tabela źródło → nabory na stronie → w bazie → braki → przyczyna (zły URL, błąd ekstrakcji, dedup, interwał).
5. Dla każdej przyczyny systemowej zaproponuj poprawkę (PR), nie tylko ręczne uzupełnienie danych.
