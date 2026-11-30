import Link from 'next/link';

export const metadata = { robots: { index: false, follow: false } };

export default function AppLayout({ children }: LayoutProps<'/app'>) {
  return (
    <div className="flex min-h-full flex-1 flex-col">
      <header className="border-b">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-3">
          <nav className="flex items-center gap-5">
            <Link href="/app/admin/zrodla" className="font-semibold">
              Grant Monitor · panel
            </Link>
            <Link href="/app/admin/zrodla" className="text-sm hover:underline">
              Źródła
            </Link>
            <Link href="/app/admin/health" className="text-sm hover:underline">
              Zdrowie
            </Link>
          </nav>
          <form action="/auth/signout" method="post">
            <button className="text-sm text-muted-foreground hover:underline">Wyloguj</button>
          </form>
        </div>
      </header>
      <div className="mx-auto w-full max-w-6xl flex-1 px-4 py-8">{children}</div>
    </div>
  );
}
