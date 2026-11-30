import { Suspense } from 'react';
import { Card } from '@/components/ui/card';
import { LoginForm } from './login-form';

export const metadata = { title: 'Logowanie — Grant Monitor', robots: { index: false } };

export default function Page(props: PageProps<'/login'>) {
  return (
    <main className="mx-auto flex w-full max-w-sm flex-1 items-center px-4 py-16">
      <Card className="w-full space-y-4 p-6">
        <h1 className="text-2xl font-semibold">Logowanie do panelu</h1>
        <Suspense fallback={null}>
          <Form searchParams={props.searchParams} />
        </Suspense>
      </Card>
    </main>
  );
}

async function Form({ searchParams }: { searchParams: PageProps<'/login'>['searchParams'] }) {
  const sp = await searchParams;
  const raw = typeof sp.next === 'string' ? sp.next : '/app/admin/zrodla';
  // tylko ścieżki wewnętrzne (open redirect)
  const next = raw.startsWith('/') && !raw.startsWith('//') ? raw : '/app/admin/zrodla';
  return (
    <>
      {sp.blad === 'brak-dostepu' && (
        <p className="text-sm text-red-700">To konto nie ma dostępu do panelu.</p>
      )}
      {sp.blad && sp.blad !== 'brak-dostepu' && (
        <p className="text-sm text-red-700">Logowanie nie powiodło się — spróbuj ponownie.</p>
      )}
      <LoginForm next={next} />
    </>
  );
}
