// Tok 5 (US-11, US-01): skrbnik označi opremo "V popravilu", član je ne najde med prosto opremo
// in je ne more zahtevati. Na koncu skrbnik vrne status "Na voljo".
import { test, expect } from '@playwright/test';
import { prijava, odjava, odpriOpremo, prihodnjiTermin, CLAN, SKRBNIK, GESLO } from './pomocnik.js';

const NAZIV = 'Mikrofon Rode NT-USB';

// Pospravi tudi, če test pade na sredini: status nastavi nazaj prek API-ja
test.afterEach(async ({ request }) => {
  await request.post('/api/auth/prijava', { data: { email: SKRBNIK, geslo: GESLO } });
  const katalog = await (await request.get(`/api/oprema?iskanje=${encodeURIComponent(NAZIV)}`)).json();
  await request.post(`/api/oprema/${katalog.zadetki[0].id}/status`, { data: { status: 'na_voljo' } });
});

test('oprema v popravilu ni med prosto opremo in je član ne more zahtevati', async ({ page }) => {
  // Skrbnik označi opremo kot "V popravilu"
  await prijava(page, SKRBNIK);
  await odpriOpremo(page, NAZIV);
  await page.getByLabel('Status opreme').selectOption({ label: 'V popravilu' });
  await page.getByRole('button', { name: 'Shrani status' }).click();
  await expect(page.getByText('Status je spremenjen v "V popravilu".')).toBeVisible();
  await odjava(page);

  // Član išče prosto opremo v terminu: zadetka ni
  await prijava(page, CLAN);
  const termin = prihodnjiTermin();
  await page.getByLabel('Iskanje po nazivu').fill('Mikrofon');
  await page.getByLabel('Od', { exact: true }).fill(termin.od);
  await page.getByLabel('Do', { exact: true }).fill(termin.do);
  await page.getByLabel('Samo prosto v terminu').check();
  await page.getByRole('button', { name: 'Išči' }).click();
  await expect(page.getByText('Ni zadetkov.')).toBeVisible();

  // Brez filtra je oprema vidna z oznako, da ni izposodljiva
  await page.getByLabel('Samo prosto v terminu').uncheck();
  await page.getByRole('button', { name: 'Išči' }).click();
  const kartica = page.locator('.card').filter({ hasText: NAZIV });
  await expect(kartica).toContainText('Ni izposodljivo');

  // Zahtevek zanjo sistem zavrne (409 OPREMA_NI_IZPOSODLJIVA)
  await kartica.getByRole('link', { name: 'Podrobnosti' }).click();
  await expect(page.getByText('Oprema trenutno ni izposodljiva (V popravilu).')).toBeVisible();
  await page.getByLabel('Od', { exact: true }).fill(termin.od);
  await page.getByLabel('Do', { exact: true }).fill(termin.do);
  await page.getByLabel('Namen').fill('E2E poskus zahtevka za opremo v popravilu');
  await page.getByRole('button', { name: 'Oddaj zahtevek' }).click();
  await expect(page.locator('.alert.theme-warning')).toContainText('Oprema trenutno ni izposodljiva');
});
