'use client';

import { useState } from 'react';
import { supabaseBrowser } from '@/lib/supabase/browser';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';

export function LoginForm({ next }: { next: string }) {
  const [status, setStatus] = useState<'idle' | 'sending' | 'sent' | 'error'>('idle');

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const email = String(new FormData(e.currentTarget).get('email') ?? '')
      .trim()
      .toLowerCase();
    setStatus('sending');
    const redirect = new URL('/auth/callback', window.location.origin);
    redirect.searchParams.set('next', next);
    await supabaseBrowser().auth.signInWithOtp({
      email,
      // shouldCreateUser: false — konta zakłada wyłącznie admin; formularz nie tworzy nowych użytkowników
      options: { emailRedirectTo: redirect.toString(), shouldCreateUser: false },
    });
    // ta sama odpowiedź niezależnie od tego, czy konto istnieje (bez enumeracji kont)
    setStatus('sent');
  }

  if (status === 'sent')
    return (
      <p role="status">Jeśli to konto ma dostęp do panelu, wysłaliśmy link logowania. Sprawdź skrzynkę.</p>
    );
  return (
    <form onSubmit={onSubmit} className="space-y-4">
      <div className="space-y-2">
        <Label htmlFor="email">E-mail</Label>
        <Input id="email" name="email" type="email" required autoComplete="email" />
      </div>
      <Button type="submit" className="w-full" disabled={status === 'sending'}>
        {status === 'sending' ? 'Wysyłam…' : 'Wyślij link logowania'}
      </Button>
      {status === 'error' && (
        <p role="alert" className="text-sm text-red-700">
          Nie udało się wysłać linku. Spróbuj ponownie.
        </p>
      )}
    </form>
  );
}
