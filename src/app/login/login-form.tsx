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
    const { error } = await supabaseBrowser().auth.signInWithOtp({
      email,
      options: { emailRedirectTo: redirect.toString() },
    });
    setStatus(error ? 'error' : 'sent');
  }

  if (status === 'sent') return <p role="status">Wysłaliśmy link logowania. Sprawdź skrzynkę.</p>;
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
