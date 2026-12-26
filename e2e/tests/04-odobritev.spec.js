// Tok 4 (US-02, US-04): član odda zahtevek, skrbnik ga odobri, član vidi stanje "Odobrena"
import { test, expect } from '@playwright/test';
import { prijava, odjava, odpriOpremo, oddajZahtevek, vrstica, oznaka, CLAN, SKRBNIK } from './pomocnik.js';

test('skrbnik odobri zahtevek člana in član ga vidi kot odobrenega', async ({ page }) => {
  const namen = oznaka('E2E robotska delavnica');

  // Član odda zahtevek
  await prijava(page, CLAN);
  await odpriOpremo(page, 'Osciloskop Rigol DS1054Z');
  await oddajZahtevek(page, namen);
  await odjava(page);

  // Skrbnik ga najde med čakajočimi in odobri
  await prijava(page, SKRBNIK);
  await page.getByRole('link', { name: 'Zahtevki' }).click();
  await expect(page.getByRole('heading', { name: 'Zahtevki za izposojo' })).toBeVisible();
  await vrstica(page, namen).getByRole('button', { name: 'Odobri' }).click();
  await expect(page.locator('.alert.theme-success')).toBeVisible();
  await expect(vrstica(page, namen)).toHaveCount(0);

  // Zahtevek je zdaj v zavihku "Odobreni" z gumbom za izdajo
  await page.getByRole('button', { name: 'Odobreni' }).click();
  await expect(vrstica(page, namen).getByRole('link', { name: 'Izdaj' })).toBeVisible();
  await odjava(page);

  // Član po prijavi vidi odobren zahtevek
  await prijava(page, CLAN);
  await page.getByRole('link', { name: 'Moje izposoje' }).click();
  await expect(vrstica(page, namen)).toContainText('Odobrena');
});
