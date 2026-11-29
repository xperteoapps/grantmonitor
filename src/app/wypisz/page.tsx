import { Suspense } from 'react';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';

export const metadata = { title: 'Wypisanie — Grant Monitor', robots: { index: false } };

const RESULTS: Record<string, string> = {
  unsubscribed: 'Wypisano. Nie wyślemy więcej wiadomości na ten adres.',
  already_unsubscribed: 'Ten adres był już wypisany.',
  invalid: 'Link jest nieprawidłowy.',
  error: 'Coś poszło nie tak. Spróbuj ponownie za chwilę.',
};

export default function Page(props: PageProps<'/wypisz'>) {
  return (
    <main className="mx-auto flex w-full max-w-md flex-1 items-center px-4 py-16">
      <Card className="w-full space-y-4 p-6">
        <h1 className="text-2xl font-semibold">Wypisanie z listy</h1>
        <Suspense fallback={null}>
          <Body searchParams={props.searchParams} />
        </Suspense>
      </Card>
    </main>
  );
}

async function Body({ searchParams }: { searchParams: PageProps<'/wypisz'>['searchParams'] }) {
  const sp = await searchParams;
  const wynik = typeof sp.wynik === 'string' ? sp.wynik : null;
  const token = typeof sp.token === 'string' ? sp.token : null;
  if (wynik) return <p>{RESULTS[wynik] ?? RESULTS.error}</p>;
  if (!token) return <p>{RESULTS.invalid}</p>;
  return (
    <form method="post" action="/api/public/waitlist/unsubscribe" className="space-y-4">
      <input type="hidden" name="token" value={token} />
      <Button type="submit" variant="outline" className="w-full">
        Wypisz mnie
      </Button>
    </form>
  );
}
