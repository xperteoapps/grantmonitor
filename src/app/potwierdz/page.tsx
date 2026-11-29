import { Suspense } from 'react';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';

export const metadata = { title: 'Potwierdzenie zapisu — Grant Monitor', robots: { index: false } };

const RESULTS: Record<string, string> = {
  confirmed: 'Dziękujemy! Adres potwierdzony — damy znać o starcie Grant Monitora.',
  already_confirmed: 'Ten adres był już potwierdzony. Wszystko w porządku.',
  expired: 'Link wygasł (ważny 48 h). Zapisz się ponownie na stronie głównej.',
  invalid: 'Link jest nieprawidłowy albo został już użyty.',
  error: 'Coś poszło nie tak. Spróbuj ponownie za chwilę.',
};

export default function Page(props: PageProps<'/potwierdz'>) {
  return (
    <main className="mx-auto flex w-full max-w-md flex-1 items-center px-4 py-16">
      <Card className="w-full space-y-4 p-6">
        <h1 className="text-2xl font-semibold">Potwierdzenie zapisu</h1>
        <Suspense fallback={null}>
          <Body searchParams={props.searchParams} />
        </Suspense>
      </Card>
    </main>
  );
}

async function Body({ searchParams }: { searchParams: PageProps<'/potwierdz'>['searchParams'] }) {
  const sp = await searchParams;
  const wynik = typeof sp.wynik === 'string' ? sp.wynik : null;
  const token = typeof sp.token === 'string' ? sp.token : null;
  if (wynik)
    return (
      <p data-testid="confirm-result" data-result={wynik}>
        {RESULTS[wynik] ?? RESULTS.error}
      </p>
    );
  if (!token) return <p>{RESULTS.invalid}</p>;
  // Przycisk (POST), a nie automatyczne potwierdzenie GET-em — skanery poczty klikają linki.
  return (
    <form method="post" action="/api/public/waitlist/confirm" className="space-y-4">
      <input type="hidden" name="token" value={token} />
      <p>Kliknij, aby potwierdzić zapis na listę Grant Monitor.</p>
      <Button type="submit" className="w-full">
        Potwierdzam zapis
      </Button>
    </form>
  );
}
