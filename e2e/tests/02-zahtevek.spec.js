// Tok 2 (US-02, US-09): član odda zahtevek in ga po osvežitvi strani najde med svojimi izposojami
import { test, expect } from '@playwright/test';
import { prijava, odpriOpremo, oddajZahtevek, vrstica, oznaka, CLAN } from './pomocnik.js';

test('član odda zahtevek in ga po osvežitvi najde med svojimi izposojami', async ({ page }) => {
  const namen = oznaka('E2E snemanje predstavitve');

  await prijava(page, CLAN);
  await odpriOpremo(page, 'Sony ZV-1');

  // Napačen vnos: obrazec pokaže napake ob poljih in zahtevka ne odda
  await page.getByLabel('Namen').fill('abc');
  await page.getByRole('button', { name: 'Oddaj zahtevek' }).click();
  await expect(page.getByText('Vnesi čas Od')).toBeVisible();
  await expect(page.getByText('Namen mora imeti vsaj 5 znakov')).toBeVisible();

  await oddajZahtevek(page, namen);

  await page.getByRole('link', { name: 'Moje izposoje' }).click();
  await page.reload();

  const zahtevek = vrstica(page, namen);
  await expect(zahtevek).toHaveCount(1);
  await expect(zahtevek).toContainText('Sony ZV-1');
  await expect(zahtevek).toContainText('Zahtevana');
});
