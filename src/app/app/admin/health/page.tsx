import { Suspense } from 'react';
import { forbidden } from 'next/navigation';
import { supabaseServer } from '@/lib/supabase/server';
import { Card } from '@/components/ui/card';

export const metadata = { title: 'Zdrowie pipeline’u — Grant Monitor' };

// Panel /app/admin/health (brief F0 §8): odczyt pipeline_health przez RLS (rola verifier/admin).
export default function Page() {
  return (
    <main className="space-y-6">
      <h1 className="text-2xl font-semibold">Zdrowie pipeline’u</h1>
      <Suspense fallback={<p className="text-muted-foreground">Ładowanie…</p>}>
        <Health />
      </Suspense>
    </main>
  );
}

const METRICS: Array<[keyof Row, string]> = [
  ['sources_active', 'Źródła aktywne'],
  ['sources_checked_24h', 'Źródła sprawdzone 24 h'],
  ['sources_needs_attention', 'Źródła wymagające uwagi'],
  ['crawl_error_rate_24h', '% błędów crawl 24 h'],
  ['extraction_error_rate_1h', '% błędów ekstrakcji 1 h'],
  ['snapshots_unextracted_6h', 'Snapshoty bez ekstrakcji > 6 h'],
  ['queue_crawl', 'Kolejka crawl'],
  ['queue_extract', 'Kolejka extract'],
  ['queue_parse_doc', 'Kolejka parse_doc'],
  ['new_calls_24h', 'Nowe nabory 24 h'],
  ['new_documents_24h', 'Nowe dokumenty 24 h'],
  ['ai_cost_usd_24h', 'Koszt AI 24 h (USD)'],
];

type Row = {
  captured_at: string;
  sources_active: number | null;
  sources_checked_24h: number | null;
  sources_needs_attention: number | null;
  crawl_error_rate_24h: number | null;
  extraction_error_rate_1h: number | null;
  snapshots_unextracted_6h: number | null;
  queue_crawl: number | null;
  queue_extract: number | null;
  queue_parse_doc: number | null;
  new_calls_24h: number | null;
  new_documents_24h: number | null;
  ai_cost_usd_24h: number | null;
};

async function Health() {
  const supabase = await supabaseServer();
  const role = await supabase.rpc('has_platform_role', { p_role: 'verifier' });
  if (role.error || !role.data) forbidden();

  const r = await supabase
    .from('pipeline_health')
    .select('*')
    .order('captured_at', { ascending: false })
    .limit(24);
  if (r.error) return <p className="text-red-700">Błąd odczytu: {r.error.message}</p>;
  const latest = r.data[0];
  if (!latest)
    return (
      <p className="text-muted-foreground">
        Brak snapshotów — pg_cron zapisuje pierwszy o pełnej godzinie (:05).
      </p>
    );

  return (
    <>
      <p className="text-sm text-muted-foreground" data-testid="health-captured-at">
        Ostatni snapshot:{' '}
        {new Date(latest.captured_at).toLocaleString('pl-PL', { timeZone: 'Europe/Warsaw' })}
      </p>
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        {METRICS.map(([k, label]) => (
          <Card key={k} className="p-4">
            <div className="text-xs text-muted-foreground">{label}</div>
            <div className="mt-1 text-2xl font-semibold tabular-nums">{String(latest[k] ?? 0)}</div>
          </Card>
        ))}
      </div>
      <h2 className="pt-4 text-lg font-semibold">Ostatnie 24 snapshoty</h2>
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="text-left text-muted-foreground">
            <tr>
              <th className="py-2 pr-4">Czas</th>
              <th className="pr-4">Źródła 24 h</th>
              <th className="pr-4">% błędów ekstr.</th>
              <th className="pr-4">Kolejka extract</th>
              <th className="pr-4">Nowe nabory</th>
              <th>Koszt AI</th>
            </tr>
          </thead>
          <tbody>
            {r.data.map((row) => (
              <tr key={row.captured_at} className="border-t tabular-nums">
                <td className="py-1.5 pr-4">
                  {new Date(row.captured_at).toLocaleString('pl-PL', { timeZone: 'Europe/Warsaw' })}
                </td>
                <td className="pr-4">{row.sources_checked_24h}</td>
                <td className="pr-4">{row.extraction_error_rate_1h}</td>
                <td className="pr-4">{row.queue_extract}</td>
                <td className="pr-4">{row.new_calls_24h}</td>
                <td>{row.ai_cost_usd_24h}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}
