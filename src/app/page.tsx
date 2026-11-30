import Image from 'next/image';
import { Suspense } from 'react';
import { connection } from 'next/server';
import { WaitlistForm } from '@/components/waitlist/waitlist-form';
import { currentWaitlistConsent } from '@/lib/waitlist/consent';

// Strona tymczasowa „Wkrótce” (F0). Kierunek z docs/05 §6: rejestr publiczny, zaufanie > efekciarstwo,
// bez stockowych ludzi i bez liczb, których nie ma w bazie.

// Grafika hero wygenerowana w Higgsfield (GPT Image 2.6, job 1e752b4b-48e3-4b5f-9551-65934443558e).
const HERO_IMAGE =
  'https://d8j0ntlcm91z4.cloudfront.net/user_3FXNGw8f2f1hQm0DlDovEN823AQ/hf_20261130_072421_1e752b4b-48e3-4b5f-9551-65934443558e.webp';

const PROGRAMS = [
  'FENG',
  'FEnIKS',
  'FERS',
  'FERC',
  'FEPW',
  '16 programów regionalnych FE',
  'KPO',
  'NFOŚiGW i WFOŚiGW',
  'ARiMR',
];

const STEPS = [
  {
    n: '01',
    title: 'Podajesz NIP',
    body: 'Pobieramy dane firmy z rejestrów publicznych: wielkość, branżę (PKD), lokalizację.',
  },
  {
    n: '02',
    title: 'Dostajesz dopasowane nabory',
    body: 'Otwarte, ogłoszone i planowane — z terminem, budżetem i poziomem dofinansowania z dokumentów naboru.',
  },
  {
    n: '03',
    title: 'Rozmawiasz z doradcą',
    body: 'Jeśli chcesz — zweryfikowany doradca oddzwoni i oceni szanse projektu. Bez zobowiązań.',
  },
];

const FAQ = [
  {
    q: 'Ile to kosztuje?',
    a: 'Wyszukiwarka i sprawdzenie dotacji po NIP są bezpłatne. Kontakt z doradcą jest opcjonalny.',
  },
  {
    q: 'Skąd bierzecie dane o naborach?',
    a: 'Bezpośrednio ze stron instytucji ogłaszających nabory i z oficjalnych dokumentów (regulaminy, harmonogramy). Każde pole ma źródło, a kluczowe nabory weryfikuje człowiek.',
  },
  {
    q: 'Kiedy start?',
    a: 'Pracujemy nad bazą naborów. Zapisz się — damy znać jednym e-mailem, gdy wyszukiwarka będzie gotowa.',
  },
];

export default function Home() {
  return (
    <div className="flex flex-1 flex-col bg-white">
      {/* HERO */}
      <section className="relative isolate overflow-hidden bg-[#0B1530] text-white">
        <Image
          src={HERO_IMAGE}
          alt=""
          fill
          priority
          sizes="100vw"
          className="-z-20 object-cover object-right opacity-90"
        />
        <div
          aria-hidden
          className="absolute inset-0 -z-10 bg-gradient-to-r from-[#0B1530] via-[#0B1530]/85 to-[#0B1530]/20"
        />
        <div
          aria-hidden
          className="absolute inset-x-0 bottom-0 -z-10 h-32 bg-gradient-to-b from-transparent to-[#0B1530]"
        />

        <header className="mx-auto flex w-full max-w-6xl items-center justify-between px-4 py-6 sm:px-6">
          <span className="flex items-center gap-2 text-lg font-semibold tracking-tight">
            <span className="inline-block size-2.5 rounded-full bg-[#F5C542] shadow-[0_0_12px_#F5C542]" />
            Grant Monitor
          </span>
          <span className="rounded-full border border-white/20 px-3 py-1 text-xs font-medium text-white/80">
            Wkrótce start
          </span>
        </header>

        <div className="mx-auto grid w-full max-w-6xl gap-12 px-4 pb-24 pt-10 sm:px-6 lg:grid-cols-[1.15fr_1fr] lg:items-center lg:pb-32 lg:pt-16">
          <div className="space-y-7">
            <h1 className="text-4xl font-bold leading-[1.05] tracking-tight sm:text-5xl lg:text-6xl">
              Wszystkie dotacje dla firm.
              <span className="block bg-gradient-to-r from-[#7DD3FC] to-[#F5C542] bg-clip-text text-transparent">
                W jednym miejscu.
              </span>
            </h1>
            <p className="max-w-xl text-lg leading-relaxed text-white/75">
              Monitorujemy nabory z funduszy europejskich i krajowych kilka razy dziennie. Wpiszesz NIP —
              zobaczysz, na co Twoja firma może dostać dofinansowanie, z terminem i kwotą z oficjalnych
              dokumentów.
            </p>
            <ul className="grid max-w-xl gap-3 text-white/85 sm:grid-cols-2">
              {[
                'Nabory otwarte, ogłoszone i planowane',
                'Dopasowanie do Twojej firmy po NIP',
                'Źródło przy każdej informacji',
                'Za darmo, bez zakładania konta',
              ].map((t) => (
                <li key={t} className="flex items-start gap-2 text-sm">
                  <svg viewBox="0 0 20 20" className="mt-0.5 size-4 shrink-0 fill-[#F5C542]" aria-hidden>
                    <path d="M7.6 13.4 4.2 10l-1.4 1.4 4.8 4.8 10-10-1.4-1.4z" />
                  </svg>
                  {t}
                </li>
              ))}
            </ul>
          </div>

          <div className="rounded-2xl border border-white/15 bg-white p-6 text-slate-900 shadow-2xl shadow-black/40 sm:p-8">
            <h2 className="text-xl font-semibold">Daj mi znać o starcie</h2>
            <p className="mb-5 mt-1 text-sm text-slate-500">
              Jeden e-mail, gdy wyszukiwarka ruszy. Bez spamu.
            </p>
            <Suspense fallback={<p className="text-slate-500">Ładowanie formularza…</p>}>
              <WaitlistSection />
            </Suspense>
          </div>
        </div>
      </section>

      {/* PROGRAMY */}
      <section className="border-b border-slate-100 bg-slate-50">
        <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6">
          <p className="mb-4 text-center text-xs font-semibold uppercase tracking-[0.2em] text-slate-500">
            Monitorujemy nabory z programów
          </p>
          <ul className="flex flex-wrap justify-center gap-2">
            {PROGRAMS.map((p) => (
              <li
                key={p}
                className="rounded-full border border-slate-200 bg-white px-4 py-1.5 text-sm font-medium text-slate-700"
              >
                {p}
              </li>
            ))}
          </ul>
        </div>
      </section>

      {/* JAK TO DZIAŁA + KARTA NABORU */}
      <section className="mx-auto grid w-full max-w-6xl gap-14 px-4 py-20 sm:px-6 lg:grid-cols-2 lg:items-center">
        <div>
          <h2 className="text-3xl font-bold tracking-tight text-slate-900">Jak to działa</h2>
          <p className="mt-3 text-slate-600">
            Trzy kroki zamiast przeglądania kilkudziesięciu stron instytucji.
          </p>
          <ol className="mt-10 space-y-8">
            {STEPS.map((s) => (
              <li key={s.n} className="flex gap-5">
                <span className="font-mono text-sm font-semibold text-blue-700">{s.n}</span>
                <div>
                  <h3 className="font-semibold text-slate-900">{s.title}</h3>
                  <p className="mt-1 text-sm leading-relaxed text-slate-600">{s.body}</p>
                </div>
              </li>
            ))}
          </ol>
        </div>

        {/* Schemat karty naboru — bez wymyślonych danych (docs/06 §2) */}
        <figure className="relative">
          <div
            aria-hidden
            className="absolute -inset-4 -z-10 rounded-3xl bg-gradient-to-br from-blue-100 to-amber-50"
          />
          <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xl">
            <div className="flex items-center justify-between">
              <span className="rounded-full bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-700">
                ● Nabór otwarty
              </span>
              <span className="font-mono text-xs text-slate-400">PROGRAM.XX.XX-IP.XX-XXX/26</span>
            </div>
            <div className="mt-5 h-4 w-4/5 rounded bg-slate-200" />
            <div className="mt-2 h-4 w-3/5 rounded bg-slate-100" />
            <dl className="mt-6 grid grid-cols-3 gap-3 text-xs">
              {['Termin', 'Budżet naboru', 'Dofinansowanie'].map((label) => (
                <div key={label} className="rounded-lg bg-slate-50 p-3">
                  <dt className="text-slate-500">{label}</dt>
                  <dd className="mt-2 h-3 w-3/4 rounded bg-slate-200" />
                </div>
              ))}
            </dl>
            <div className="mt-5 flex flex-wrap gap-2">
              {['MŚP', 'Maszyny', 'Cała Polska'].map((t) => (
                <span
                  key={t}
                  className="rounded-md border border-slate-200 px-2 py-0.5 text-xs text-slate-600"
                >
                  {t}
                </span>
              ))}
            </div>
            <div className="mt-6 flex items-center gap-2 border-t border-slate-100 pt-4 text-xs text-slate-500">
              <span className="inline-block size-1.5 rounded-full bg-blue-600" />
              Źródło: ogłoszenie i regulamin naboru · zweryfikowane
            </div>
          </div>
          <figcaption className="mt-4 text-center text-xs text-slate-400">Schemat karty naboru</figcaption>
        </figure>
      </section>

      {/* ZAPROSZENIE: FUNDUSZE SZKOLENIOWE */}
      <section className="px-4 sm:px-6">
        <div className="mx-auto flex max-w-6xl flex-col items-start gap-6 rounded-2xl bg-gradient-to-r from-[#0B1530] to-[#1E3A8A] p-8 text-white sm:p-10 md:flex-row md:items-center md:justify-between">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[#F5C542]">
              Szkolenia i rozwój kadr
            </p>
            <h2 className="mt-2 text-2xl font-bold tracking-tight">Szukasz dofinansowania szkoleń?</h2>
            <p className="mt-2 max-w-2xl text-white/75">
              Krajowy Fundusz Szkoleniowy (KFS), Baza Usług Rozwojowych (BUR) i regionalne fundusze
              szkoleniowe — wszystkie nabory i szkolenia z dofinansowaniem znajdziesz w naszym serwisie
              siostrzanym.
            </p>
          </div>
          <a
            href="https://funduszeszkoleniowe.pl/?utm_source=grantmonitor&utm_medium=referral&utm_campaign=waitlist"
            target="_blank"
            rel="noopener"
            className="inline-flex shrink-0 items-center gap-2 rounded-lg bg-[#F5C542] px-5 py-3 text-sm font-semibold text-[#0B1530] transition hover:bg-[#ffd457] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
          >
            Przejdź do funduszeszkoleniowe.pl
            <span aria-hidden>→</span>
          </a>
        </div>
      </section>

      {/* FAQ */}
      <section className="mx-auto w-full max-w-3xl px-4 py-20 sm:px-6">
        <h2 className="text-center text-3xl font-bold tracking-tight text-slate-900">Pytania</h2>
        <div className="mt-10 divide-y divide-slate-200 rounded-2xl border border-slate-200">
          {FAQ.map((f) => (
            <details key={f.q} className="group p-5 [&_summary::-webkit-details-marker]:hidden">
              <summary className="flex cursor-pointer list-none items-center justify-between font-medium text-slate-900">
                {f.q}
                <span className="text-slate-400 transition group-open:rotate-45" aria-hidden>
                  +
                </span>
              </summary>
              <p className="mt-3 text-sm leading-relaxed text-slate-600">{f.a}</p>
            </details>
          ))}
        </div>
      </section>

      <footer className="mt-auto border-t border-slate-200">
        <div className="mx-auto flex max-w-6xl flex-col gap-2 px-4 py-8 text-sm text-slate-500 sm:flex-row sm:justify-between sm:px-6">
          <span>© 2026 Grant Monitor · serwis Xperteo</span>
          <span>Administrator danych: Xperteo · Grant Monitor nie jest serwisem rządowym.</span>
        </div>
      </footer>
    </div>
  );
}

async function WaitlistSection() {
  await connection();
  const consent = await currentWaitlistConsent();
  if (!consent) return <p className="text-slate-500">Zapisy chwilowo niedostępne. Wróć za chwilę.</p>;
  return <WaitlistForm consentTextId={consent.id} consentBody={consent.body} />;
}
