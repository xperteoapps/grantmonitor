# 07 — Bezpieczeństwo, RODO, prawo

> Nie jestem prawnikiem — ten plik to wymagania techniczne i lista pytań. **Opinia prawna (RODO + model sprzedaży leadów + regulamin giełdy + VAT od punktów) jest bramką przed publicznym startem giełdy (Faza 4).**

## 1. Bezpieczeństwo techniczne

- RLS na każdej tabeli (strażnik CI). Testy RLS dla anon / authenticated bez roli / sdr / członek org A vs B.
- Funkcje: `SET search_path = ''`; `SECURITY DEFINER` tylko z komentarzem „dlaczego” + `REVOKE ALL ... FROM PUBLIC, anon, authenticated` + jawny GRANT. (Lekcja: `reset_stale_parse_processing` w funduszach poszło na produkcję jako SECURITY DEFINER z dostępem publicznym.)
- `SUPABASE_SERVICE_ROLE_KEY` tylko w kodzie serwerowym; lint (`eslint-plugin-server-only` / import `server-only`) blokuje import w komponentach klienckich.
- Endpointy cron i worker: nagłówek `Authorization: Bearer ${CRON_SECRET}` (Vercel Cron) — test negatywny w smoke teście: bez nagłówka → 401.
- Webhooki przychodzące (n8n, Meta, płatności): weryfikacja podpisu HMAC / podpisu dostawcy + idempotencja po `event_id`.
- Sekrety tylko w Vercel/Supabase. Rotacja co 6 mies. i natychmiast po wycieku (np. wklejeniu do czatu).
- Nagłówki: CSP, HSTS, `X-Frame-Options: DENY` (poza artefaktami), `Referrer-Policy: strict-origin-when-cross-origin`.
- Rate-limit na publicznych API (NIP-check: 30/h/IP-hash — chroni limity GUS i przed scrapowaniem).
- Kopie zapasowe: Supabase PITR na produkcji (włączyć przed startem leadów).

## 2. Dane osobowe — mapa

| Dane | Gdzie | Podstawa (do potwierdzenia przez prawnika) | Retencja |
|---|---|---|---|
| Kontakt z formularza | `contacts`, `leads` | zgoda (przekazanie partnerom) + art. 6.1.b/f (kontakt zwrotny SDR) | 24 mies. od ostatniej aktywności lub do wycofania zgody |
| Dane firmy z rejestrów | `companies` | dane publiczne, uzasadniony interes | bezterminowo (dane firmy, nie osoby) — JDG: traktować jak dane osobowe |
| Nagrania rozmów SDR | Storage | zgoda na początku rozmowy | 90 dni |
| IP | tylko hash SHA-256 z solą | uzasadniony interes (anty-nadużycia) | 90 dni |
| E-mail alertów | `alert_subscriptions` | zgoda (double opt-in) | do wypisania |

- **JDG (działalność jednoosobowa):** NIP i nazwa firmy to dane osoby fizycznej — profil firmy JDG traktujemy jak dane osobowe (przy sprzedaży leadu i retencji).

## 3. Zgody przy leadzie (treści wersjonowane w `consent_texts`)

1. **Przetwarzanie w celu kontaktu** (wymagana do wysłania formularza) — Xperteo jako administrator, kontakt SDR, raport.
2. **Przekazanie danych partnerom** (osobny checkbox, NIEzaznaczony domyślnie) — wskazanie kategorii odbiorców („firmy doradcze specjalizujące się w dotacjach, wymienione na liście partnerów: /partnerzy”), max liczba (3 dla shared, 1 dla exclusive), informacja, że partner staje się odrębnym administratorem.
3. **Marketing e-mail** (opcjonalna).
4. **Marketing telefoniczny** (opcjonalna; Prawo komunikacji elektronicznej).

Bez zgody nr 2 lead może być obsłużony tylko przez Xperteo/Akademię (nie trafia na giełdę). Formularz nigdy nie zaznacza zgód za użytkownika (lekcja z funduszy: `marketing_consent=true` ustawiane niejawnie przy konwersji).

## 4. Pytania do prawnika (bramka Fazy 4)

- Czy model „SDR Xperteo kwalifikuje → sprzedaż partnerowi” wymaga zgody na udostępnienie, czy wystarczy umowa powierzenia (partner jako procesor)? Rekomendacja robocza: partner jako odrębny administrator + zgoda.
- Regulamin giełdy dla partnerów: zakaz odsprzedaży, czas na kontakt, zasady zwrotów, odpowiedzialność za jakość.
- Punkty: bon jedno- czy wielofunkcyjny (VAT), faktura przy zakupie pakietu vs przy wykorzystaniu.
- Grant Advisor: odpowiedzialność za treść wniosku generowanego przez AI; wyłączenia w regulaminie; obowiązek przeglądu przez człowieka.
- Outreach do beneficjentów z listy projektów FE: podstawa prawna kontaktu B2B.
- Użycie nazw programów i oznaczeń FE na stronach (nie sugerować, że jesteśmy serwisem rządowym — stopka: „Grant Monitor jest serwisem prywatnym, niezwiązanym z instytucjami wdrażającymi”).

## 5. Prawa osób

- `/moje-dane` — wniosek o dostęp/usunięcie (formularz → zadanie dla admina, SLA 30 dni).
- Usunięcie leadu = anonimizacja `contacts` + flaga na `leads`; zgody zostają (dowód), z usuniętym e-mailem.
- Wypisanie z alertów jednym kliknięciem (`unsubscribe_token`).
