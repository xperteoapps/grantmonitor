# 04 — Silnik leadów

Lead = firma (NIP) + osoba kontaktowa + opis projektu + budżet + termin + zgody. Sprzedajemy tylko leady, które SDR potwierdził rozmową, albo jasno oznaczone jako niezweryfikowane (tańsze).

## 1. Lejek

```mermaid
flowchart LR
  A[Wejście: Google / Meta / newsletter] --> B[Strona naboru / programu / celu]
  B --> C[Sprawdź po NIP\n+ cel + budżet + termin]
  C --> D[Wynik: dopasowane nabory\n+ planowane z harmonogramów]
  D --> E[Formularz: kontakt + opis projektu + zgody]
  E --> F[RPC submit_lead\nscoring A/B/C]
  F --> G[SDR oddzwania ≤ 4 h rob.]
  G -->|zakwalifikowany| H[Giełda: oferta shared / exclusive / meeting]
  G -->|odrzucony| X[disqualified + powód]
  H --> I[Partner kupuje za punkty]
  I --> J[Dane kontaktowe odblokowane\n+ powiadomienie firmy kto się odezwie]
  F -.->|projekty szkoleniowe| K[Akademia Xperteo]
```

## 2. Formularz „Sprawdź dotacje po NIP”

Krok 1 (bez danych osobowych): NIP, cel (multi-select z `dict_project_goals`), budżet (przedziały: <100 tys., 100–500 tys., 0,5–2 mln, 2–10 mln, >10 mln), termin realizacji (`lead_timeline`), województwo realizacji (domyślnie z GUS).
→ wynik: lista naborów (otwarte, ogłoszone, planowane) z % dopasowania i 2-zdaniowym uzasadnieniem.

Krok 2 (lead): imię i nazwisko, e-mail, telefon, opis projektu (min. 20 znaków, podpowiedź: „co chcesz kupić / zbudować, gdzie, za ile”), czy masz już doradcę (tak/nie), wkład własny gotowy (tak/nie/nie wiem), zgody.
→ e-mail z raportem PDF + informacja, że zadzwoni doradca Grant Monitor.

Zasady techniczne (od pierwszego dnia — lekcja P0-08B):
- honeypot (ukryte pole) + minimalny czas wypełnienia 3 s,
- rate-limit: max 5 zgłoszeń / IP-hash / godzinę, 20 / dobę (`lead_submission_log`, IP jako SHA-256 z solą `IP_HASH_SALT`),
- `idempotency_key` generowany w przeglądarce per wysłanie, unikalny w bazie,
- normalizacja: NIP (cyfry, suma kontrolna), telefon → E.164 (`libphonenumber-js`), e-mail lowercase + trim,
- jedna transakcja: RPC `submit_lead(payload jsonb)` tworzy/aktualizuje `companies`, `contacts`, `lead_projects`, `leads`, `lead_matches`, `consents` — albo nic,
- wzbogacenie GUS/KRS asynchronicznie (`pgmq.enrich`), nie blokuje odpowiedzi.

## 3. Scoring (wersjonowany, `src/lib/leads/score.ts`, testy)

| Sygnał | Punkty |
|---|---|
| Pasujący nabór otwarty lub ogłoszony | +25 |
| Pasujący nabór planowany ≤ 6 mies. | +15 |
| Budżet ≥ 500 tys. zł | +15 (≥ 2 mln: +20) |
| Termin realizacji 0–6 mies. | +10 |
| Wkład własny gotowy | +10 |
| Firma aktywna VAT, > 2 lata na rynku | +10 |
| Firma już korzystała z FE | +5 |
| Opis projektu konkretny (≥ 150 znaków, zawiera przedmiot i lokalizację — ocena Haiku) | +10 |
| Ma już doradcę | −20 |
| Działalność jednoosobowa bez pracowników + budżet < 100 tys. | −15 |

Tier: A ≥ 70, B 45–69, C < 45. Tier C nie trafia na giełdę jako wyłączny.

## 4. Kwalifikacja SDR (panel `/app/sdr`)

- Kolejka: tier A najpierw, potem najstarsze. Licznik SLA (4 h robocze).
- Skrypt rozmowy (w panelu): potwierdź projekt, budżet, wkład własny, termin, decyzyjność rozmówcy, zgodę na kontakt partnera.
- Wynik: `qualified` (z uzupełnionymi polami) / `disqualified` (powód z listy) / `callback` (termin).
- Każda próba → `sdr_activities`. 3 nieudane próby w 5 dni → `disqualified: no_contact`.
- Telefonia: Zadarma lub Twilio z nagrywaniem tylko za zgodą (komunikat na początku rozmowy).

## 5. Giełda dla partnerów

| Produkt | Kto dostaje | Cena (hipoteza startowa) | Zwrot |
|---|---|---|---|
| `shared` | max 3 partnerów | 99–199 zł netto w punktach | brak kontaktu z firmą w 7 dni |
| `exclusive` | 1 partner | 300–800 zł netto zależnie od budżetu projektu | jw. + projekt niezgodny z opisem |
| `meeting` | 1 partner, termin rozmowy umówiony przez SDR | 600–1500 zł netto | firma nie pojawiła się |

- Przed zakupem partner widzi: województwo, cel, przedział budżetu, termin, dopasowane nabory, wielkość firmy, PKD — bez nazwy firmy i kontaktu.
- Zakup: RPC `purchase_lead(offer_id, idempotency_key)` — w jednej transakcji: blokada oferty, sprawdzenie salda (suma `point_transactions` z `FOR UPDATE` na organizacji), zapis transakcji, zapis zakupu, odblokowanie danych. Test współbieżności (2 zakupy tej samej oferty exclusive → jeden sukces).
- Pakiety punktów i plany partnera kupowane online (imoje lub Stripe — ADR-006). Faktury automatycznie.
- Partner ustawia preferencje (`partner_preferences`): regiony, cele, min. budżet, limit tygodniowy → dostaje e-mail o nowych leadach pasujących do profilu.
- Po sprzedaży: firma dostaje e-mail „skontaktuje się z Tobą [partner]” (przejrzystość RODO + mniejsze ryzyko skarg).

## 6. Grant Advisor a leady

- Partner, który kupił lead, może otworzyć projekt w Grant Advisorze (Faza 5) — szkic wniosku na podstawie danych leada i regulaminu naboru. Zwiększa wartość leada i uzasadnia wyższą cenę.
- Ryzyko kanibalizacji: jeśli Grant Advisor będzie samoobsługowy dla firm, partnerzy mogą uznać go za konkurencję. Decyzja w ADR przed Fazą 5: najpierw narzędzie dla partnerów, samoobsługa później.

## 7. Integracje operacyjne (n8n, tylko reagowanie na zdarzenia)

- `lead.created` (tier A) → Slack/SMS do SDR.
- `lead.qualified` → wiersz w Google Sheets „Leady UE” (raport dla Mata).
- `lead.sold` → e-mail do firmy + faktura.
- Meta Lead Ads → webhook do `/api/public/lead` z `origin='meta_lead_ads'` (ta sama walidacja, ta sama RPC).

## 8. Metryki

Sesje → sprawdzenia NIP → leady → tier A/B/C → zakwalifikowane → wystawione → sprzedane → zwroty. Przychód na lead, koszt pozyskania (CPL z Meta/Google), marża. Dashboard `/app/admin/leady`.
