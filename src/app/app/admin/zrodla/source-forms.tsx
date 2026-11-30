'use client';

import { useActionState } from 'react';
import { Button } from '@/components/ui/button';
import { approveAction, statusAction } from './actions';

export function ApproveForm({ sourceId, interval }: { sourceId: string; interval: number }) {
  const [state, action, pending] = useActionState(approveAction, null);
  return (
    <form action={action} className="space-y-2">
      <input type="hidden" name="sourceId" value={sourceId} />
      <label className="block text-sm font-medium" htmlFor={`note-${sourceId}`}>
        Notatka zatwierdzenia (min. 10 znaków — co sprawdziłeś i dlaczego to dobre źródło)
      </label>
      <textarea
        id={`note-${sourceId}`}
        name="note"
        required
        minLength={10}
        maxLength={1000}
        rows={2}
        className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
        placeholder="np. Lista naborów z numerami i terminami w HTML, sprawdzone dry-runem 30.11"
      />
      <div className="flex flex-wrap items-center gap-3">
        <label className="text-sm" htmlFor={`int-${sourceId}`}>
          Sprawdzaj co
        </label>
        <select id={`int-${sourceId}`} name="intervalMinutes" defaultValue={String(interval)} className="rounded-md border border-input bg-background px-2 py-1 text-sm">
          {[120, 240, 360, 720].map((m) => (
            <option key={m} value={m}>
              {m / 60} h
            </option>
          ))}
        </select>
        <Button type="submit" disabled={pending}>
          {pending ? 'Zapisuję…' : 'Zatwierdź źródło'}
        </Button>
      </div>
      {state && <p className={state.ok ? 'text-sm text-green-700' : 'text-sm text-red-700'}>{state.ok ? state.message : state.error}</p>}
    </form>
  );
}

export function StatusButton({ sourceId, status, label }: { sourceId: string; status: 'paused' | 'active' | 'retired'; label: string }) {
  const [state, action, pending] = useActionState(statusAction, null);
  return (
    <form action={action} className="inline-flex items-center gap-2">
      <input type="hidden" name="sourceId" value={sourceId} />
      <input type="hidden" name="status" value={status} />
      <Button type="submit" variant="outline" size="sm" disabled={pending}>
        {label}
      </Button>
      {state && !state.ok && <span className="text-sm text-red-700">{state.error}</span>}
    </form>
  );
}
