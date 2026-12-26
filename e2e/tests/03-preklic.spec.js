// Tok 3 (US-08): član prekliče svoj zahtevek, po osvežitvi je v stanju "Preklicana"
import { test, expect } from '@playwright/test';
import { prijava, odpriOpremo, oddajZahtevek, vrstica, oznaka, CLAN } from './pomocnik.js';

test('član prekliče svoj zahtevek in po osvežitvi vidi stanje Preklicana', async ({ page }) => {
  const namen = oznaka('E2E preklic meritve');

  await prijava(page, CLAN);
  await odpriOpremo(page, 'Canon EOS 250D');
  await oddajZahtevek(page, namen);

  await page.getByRole('link', { name: 'Moje izposoje' }).click();
  const zahtevek = vrstica(page, namen);
  await expect(zahtevek).toContainText('Zahtevana');

  // Potrditveno okno brskalnika (confirm) sprejmemo
  page.once('dialog', (okno) => okno.accept());
  await zahtevek.getByRole('button', { name: 'Prekliči' }).click();
  await expect(page.getByText('je preklicana, termin je spet prost')).toBeVisible();

  await page.reload();
  await expect(vrstica(page, namen)).toContainText('Preklicana');
  await expect(vrstica(page, namen).getByRole('button', { name: 'Prekliči' })).toHaveCount(0);
});
