import { Suspense } from 'react';
import { forbidden } from 'next/navigation';
import { supabaseServer } from '@/lib/supabase/server';
import { Card } from '@/components/ui/card';
import { ApproveForm, StatusButton } from './source-forms';

export const metadata = { title: 'Źródła — Grant Monitor' };

// Panel /app/admin/zrodla (F1): przegląd i zatwierdzanie źródeł per źródło z notatką (CLAUDE.md §3.7).
export default function Page() {
  return (
    <main className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold">Źródła naborów</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Zatwierdzasz każde źródło osobno. Po zatwierdzeniu crawler sprawdzi je przy najbliższym cronie, a zmiany trafią do ekstrakcji
          (koszt AI liczy się do dziennego limitu).
        </p>
      </div>
      <Suspense fallback={<p className="text-muted-foreground">Ładowanie…</p>}>
        <Sources />
      </Suspense>
    </main>
  );
}

const STATUS_LABEL: Record<string, string> = {
  draft: 'Szkic — do zatwierdzenia',
  active: 'Aktywne',
  paused: 'Wstrzymane',
  needs_attention: 'Wymaga uwagi (5 błędów z rzędu)',
  retired: 'Wycofane',
};

const fmt = (iso: string | null) => (iso ? new Date(iso).toLocaleString('pl-PL', { timeZone: 'Europe/Warsaw' }) : '—');

async function Sources() {
  const supabase = await supabaseServer();
  const role = await supabase.rpc('has_platform_role', { p_role: 'verifier' });
  if (role.error || !role.data) forbidden();

  const r = await supabase
    .from('sources')
    .select('id, name, url, source_kind, status, scope_approved, approval_note, approved_at, check_interval_minutes, last_checked_at, last_changed_at, consecutive_failures, notes')
    .order('status')
    .order('name');
  if (r.error) return <p className="text-red-700">Błąd odczytu: {r.error.message}</p>;
  if (!r.data.length) return <p className="text-muted-foreground">Brak źródeł.</p>;

  const ids = r.data.map((s) => s.id);
  const runs = await supabase
    .from('source_runs')
    .select('source_id, started_at, http_status, error_code, error_message, changed')
    .in('source_id', ids)
    .order('started_at', { ascending: false })
    .limit(200);
  const lastRun = new Map<string, NonNullable<typeof runs.data>[number]>();
  for (const run of runs.data ?? []) if (!lastRun.has(run.source_id)) lastRun.set(run.source_id, run);

  return (
    <div className="space-y-4">
      {r.data.map((s) => {
        const run = lastRun.get(s.id);
        return (
          <Card key={s.id} className="space-y-3 p-5">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <h2 className="font-semibold">{s.name}</h2>
                <a href={s.url} target="_blank" rel="noreferrer noopener" className="break-all text-sm text-blue-700 hover:underline">
                  {s.url}
                </a>
              </div>
              <span className="rounded-full border px-3 py-1 text-xs">{STATUS_LABEL[s.status] ?? s.status}</span>
            </div>
            <dl className="grid grid-cols-2 gap-x-6 gap-y-1 text-sm sm:grid-cols-4">
              <dt className="text-muted-foreground">Typ</dt>
              <dd>{s.source_kind}</dd>
              <dt className="text-muted-foreground">Interwał</dt>
              <dd>{s.check_interval_minutes / 60} h</dd>
              <dt className="text-muted-foreground">Ostatnie sprawdzenie</dt>
              <dd>{fmt(s.last_checked_at)}</dd>
              <dt className="text-muted-foreground">Ostatnia zmiana</dt>
              <dd>{fmt(s.last_changed_at)}</dd>
              <dt className="text-muted-foreground">Błędy z rzędu</dt>
              <dd>{s.consecutive_failures}</dd>
              <dt className="text-muted-foreground">Ostatni crawl</dt>
              <dd>{run ? `${run.http_status ?? '—'}${run.error_code ? ` · ${run.error_code}` : ''}${run.changed ? ' · zmiana' : ''}` : '—'}</dd>
            </dl>
            {run?.error_message && <p className="text-sm text-red-700">Błąd: {run.error_message}</p>}
            {s.notes && <p className="text-sm text-muted-foreground">Research: {s.notes}</p>}
            <p className="text-sm">
              <a className="text-blue-700 hover:underline" href={`/api/admin/dry-run?url=${encodeURIComponent(s.url)}`} target="_blank" rel="noreferrer">
                Podgląd dry-run (co widzi crawler) ↗
              </a>
            </p>
            {s.scope_approved ? (
              <div className="space-y-2 border-t pt-3 text-sm">
                <p>
                  <span className="text-muted-foreground">Zatwierdzone {fmt(s.approved_at)}:</span> {s.approval_note}
                </p>
                <div className="flex gap-2">
                  {s.status === 'active' ? (
                    <StatusButton sourceId={s.id} status="paused" label="Wstrzymaj" />
                  ) : (
                    <StatusButton sourceId={s.id} status="active" label="Wznów" />
                  )}
                  {s.status !== 'retired' && <StatusButton sourceId={s.id} status="retired" label="Wycofaj" />}
                </div>
              </div>
            ) : (
              <div className="border-t pt-3">
                <ApproveForm sourceId={s.id} interval={s.check_interval_minutes} />
              </div>
            )}
          </Card>
        );
      })}
    </div>
  );
}
