// Treść e-maila potwierdzającego (double opt-in). Bez śledzących pikseli.
export function confirmEmail(link: string) {
  const subject = 'Potwierdź zapis — Grant Monitor';
  const text = [
    'Dzień dobry,',
    '',
    'dziękujemy za zapis na listę Grant Monitor — wyszukiwarki dotacji UE i krajowych dla firm.',
    'Aby potwierdzić adres e-mail, otwórz link (ważny 48 godzin):',
    link,
    '',
    'Jeśli to nie Ty — zignoruj tę wiadomość; bez potwierdzenia nie wyślemy niczego więcej.',
    '',
    'Grant Monitor · grantmonitor.pl · Xperteo',
  ].join('\n');
  const html = `<!doctype html><html lang="pl"><body style="font-family:system-ui,sans-serif;color:#111;max-width:560px">
<p>Dzień dobry,</p>
<p>dziękujemy za zapis na listę <strong>Grant Monitor</strong> — wyszukiwarki dotacji UE i krajowych dla firm.</p>
<p><a href="${link}" style="display:inline-block;background:#0f172a;color:#fff;padding:12px 20px;border-radius:8px;text-decoration:none">Potwierdzam zapis</a></p>
<p style="color:#555;font-size:14px">Link jest ważny 48 godzin. Jeśli to nie Ty — zignoruj tę wiadomość; bez potwierdzenia nie wyślemy niczego więcej.</p>
<p style="color:#555;font-size:12px">Grant Monitor · grantmonitor.pl · Xperteo</p>
</body></html>`;
  return { subject, text, html };
}
