'use client';

import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';

type Props = { consentTextId: string; consentBody: string };

const MESSAGES: Record<string, string> = {
  pending: 'Gotowe! Sprawdź skrzynkę i potwierdź zapis linkiem z e-maila.',
  already_confirmed: 'Ten adres jest już na liście — damy znać o starcie.',
  duplicate: 'Gotowe! Sprawdź skrzynkę i potwierdź zapis linkiem z e-maila.',
  rate_limited: 'Za dużo prób z tego adresu IP. Spróbuj za godzinę.',
  too_many_attempts: 'Wysłaliśmy już kilka e-maili na ten adres. Sprawdź skrzynkę (także spam).',
  invalid_email: 'Podaj poprawny adres e-mail.',
  invalid_consent: 'Zaznacz zgodę, aby się zapisać.',
  error: 'Coś poszło nie tak. Spróbuj ponownie za chwilę.',
};

export function WaitlistForm({ consentTextId, consentBody }: Props) {
  const [state, setState] = useState<'idle' | 'sending' | 'done' | 'error'>('idle');
  const [message, setMessage] = useState<string | null>(null);
  // klucz idempotencji per wypełnienie formularza (podwójny klik ≠ podwójny zapis)
  const [idempotencyKey, setIdempotencyKey] = useState(() => crypto.randomUUID());

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    setState('sending');
    try {
      const res = await fetch('/api/public/waitlist', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          email: form.get('email'),
          consent: form.get('consent') === 'on',
          consentTextId,
          idempotencyKey,
          website: form.get('website') ?? '',
        }),
      });
      const json = (await res.json().catch(() => ({ status: 'error' }))) as { status?: string };
      const status = json.status ?? 'error';
      setMessage(MESSAGES[status] ?? MESSAGES.error!);
      if (res.status === 202) setState('done');
      else {
        setState('error');
        setIdempotencyKey(crypto.randomUUID());
      }
    } catch {
      setMessage(MESSAGES.error!);
      setState('error');
    }
  }

  if (state === 'done') {
    return (
      <p
        role="status"
        className="rounded-lg bg-emerald-50 p-4 text-emerald-900"
        data-testid="waitlist-success"
      >
        {message}
      </p>
    );
  }

  return (
    <form onSubmit={onSubmit} className="space-y-4" noValidate>
      <div className="space-y-2">
        <Label htmlFor="email">Adres e-mail firmowy</Label>
        <Input
          id="email"
          name="email"
          type="email"
          autoComplete="email"
          required
          placeholder="jan@firma.pl"
        />
      </div>
      {/* honeypot — ukryty dla ludzi i czytników ekranu */}
      <div aria-hidden="true" className="absolute left-[-10000px] top-auto h-px w-px overflow-hidden">
        <label htmlFor="website">Strona WWW</label>
        <input id="website" name="website" type="text" tabIndex={-1} autoComplete="off" />
      </div>
      <div className="flex items-start gap-3">
        {/* zgoda NIGDY nie jest zaznaczona domyślnie (lekcja #16) */}
        <input id="consent" name="consent" type="checkbox" required className="mt-1 size-4 shrink-0" />
        <Label htmlFor="consent" className="font-normal text-muted-foreground">
          {consentBody}
        </Label>
      </div>
      <Button type="submit" size="lg" className="w-full" disabled={state === 'sending'}>
        {state === 'sending' ? 'Zapisuję…' : 'Zapisz mnie'}
      </Button>
      {message && (
        <p role="alert" className="text-sm text-red-700">
          {message}
        </p>
      )}
    </form>
  );
}
