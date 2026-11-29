import { Suspense } from 'react';
import { connection } from 'next/server';
import { Card } from '@/components/ui/card';
import { WaitlistForm } from '@/components/waitlist/waitlist-form';
import { currentWaitlistConsent } from '@/lib/waitlist/consent';

// Strona tymczasowa „Wkrótce” (brief F0 §7) — testuje tor e-mail + zgody.
export default function Home() {
  return (
    <main className="mx-auto flex w-full max-w-5xl flex-1 flex-col justify-center gap-12 px-4 py-16 md:flex-row md:items-center">
      <section className="flex-1 space-y-6">
        <p className="text-sm font-semibold uppercase tracking-wide text-blue-700">Wkrótce start</p>
        <h1 className="text-4xl font-bold tracking-tight md:text-5xl">
          Grant Monitor — wszystkie dotacje dla firm w jednym miejscu
        </h1>
        <p className="text-lg text-muted-foreground">
          Nabory z FENG, FEnIKS, FERS, 16 programów regionalnych, KPO, NFOŚiGW, ARiMR i innych — aktualizowane
          kilka razy dziennie. Sprawdzisz po NIP-ie, na co Twoja firma może dostać dofinansowanie.
        </p>
        <ul className="space-y-2 text-muted-foreground">
          <li>✓ Darmowa wyszukiwarka naborów krajowych i regionalnych</li>
          <li>✓ Terminy, budżety i poziom dofinansowania z oficjalnych dokumentów</li>
          <li>✓ Dopasowanie do Twojej firmy po NIP</li>
        </ul>
      </section>
      <Card className="w-full p-6 md:max-w-md">
        <h2 className="mb-4 text-xl font-semibold">Daj mi znać o starcie</h2>
        <Suspense fallback={<p className="text-muted-foreground">Ładowanie formularza…</p>}>
          <WaitlistSection />
        </Suspense>
      </Card>
    </main>
  );
}

async function WaitlistSection() {
  await connection();
  const consent = await currentWaitlistConsent();
  if (!consent) return <p className="text-muted-foreground">Zapisy chwilowo niedostępne. Wróć za chwilę.</p>;
  return <WaitlistForm consentTextId={consent.id} consentBody={consent.body} />;
}
