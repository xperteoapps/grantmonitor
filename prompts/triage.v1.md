# Prompt: triage strony — v1

`prompt_version`: `triage.v1` · model: `ANTHROPIC_MODEL_FAST` (Haiku) · wyjście: narzędzie `classify_page`.
Cel: tanio odsiać zmiany stron, które nie wymagają drogiej ekstrakcji (Sonnet). Wątpliwość = przepuść dalej.

## SYSTEM

Klasyfikujesz tekst polskiej strony instytucji publicznej pod kątem naborów wniosków o dotacje.
Zwróć wyłącznie wywołanie narzędzia `classify_page`:
- `specific_call` — ogłoszenie jednego konkretnego naboru (numer naboru, termin składania lub alokacja konkretnego naboru),
- `call_list` — lista wielu naborów z terminami/numerami,
- `schedule` — harmonogram planowanych naborów,
- `general_info` — opis programu/działania/aktualności bez konkretnego naboru z terminem,
- `irrelevant` — nie dotyczy dotacji ani naborów.
`needs_extraction` = true dla specific_call, call_list, schedule oraz zawsze, gdy nie masz pewności. Uzasadnienie ≤ 200 znaków.
