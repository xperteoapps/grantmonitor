import { expect, test } from '@playwright/test';

test('strona „Wkrótce”: formularz, zgoda niezaznaczona, honeypot ukryty', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { level: 1 })).toContainText('Wszystkie dotacje dla firm');
  await expect(page).toHaveTitle(/Grant Monitor/);
  const email = page.getByLabel('Adres e-mail firmowy');
  await expect(email).toBeVisible();
  const consent = page.locator('#consent');
  await expect(consent).not.toBeChecked();
  await expect(page.locator('#website')).not.toBeInViewport();
});

test('brak zgody → komunikat, bez wysyłki', async ({ page }) => {
  await page.goto('/');
  await page.getByLabel('Adres e-mail firmowy').fill('test@example.test');
  await page.getByRole('button', { name: 'Zapisz mnie' }).click();
  await expect(page.getByText('Zaznacz zgodę, aby się zapisać.')).toBeVisible();
});

test('/app bez sesji → /login', async ({ page }) => {
  await page.goto('/app/admin/health');
  await expect(page).toHaveURL(/\/login\?next=%2Fapp%2Fadmin%2Fhealth/);
});
