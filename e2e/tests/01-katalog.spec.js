// Tok 1 (US-01): član se prijavi, poišče opremo po nazivu in kategoriji ter odpre podrobnosti
import { test, expect } from '@playwright/test';
import { prijava, CLAN } from './pomocnik.js';

test('član poišče opremo v katalogu s filtri in odpre njene podrobnosti', async ({ page }) => {
  await prijava(page, CLAN);
  await expect(page.getByRole('heading', { name: 'Katalog opreme' })).toBeVisible();

  // Prekratek iskalni niz sistem zavrne
  await page.getByLabel('Iskanje po nazivu').fill('Ar');
  await page.getByRole('button', { name: 'Išči' }).click();
  await expect(page.getByText('Vnesi vsaj 3 znake.')).toBeVisible();

  // Iskanje po nazivu in kategoriji
  await page.getByLabel('Iskanje po nazivu').fill('Arduino');
  await page.getByLabel('Kategorija').selectOption({ label: 'Mikrokontrolerji' });
  await page.getByRole('button', { name: 'Išči' }).click();

  const kartice = page.locator('.card');
  await expect(kartice).toHaveCount(1);
  await expect(kartice.first()).toContainText('Arduino Uno R3');
  await expect(kartice.first()).toContainText('INV-010');

  await kartice.first().getByRole('link', { name: 'Podrobnosti' }).click();
  await expect(page).toHaveURL(/\/oprema\/\d+$/);
  await expect(page.getByRole('heading', { level: 1, name: 'Arduino Uno R3' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Zahtevek za izposojo' })).toBeVisible();
});
