// Skupne pomožne funkcije za E2E teste
//
// Testni podatki (backend/db/02-seed.sql), na katere se testi zanašajo:
// - na voljo in brez aktivnih izposoj: Canon EOS 250D, Arduino Uno R3, Osciloskop Rigol DS1054Z,
//   Mikrofon Rode NT-USB; Sony ZV-1 ima odobreno izposojo samo v naslednjih dneh
// - NE uporabljaj: GoPro Hero 9 (v popravilu), ESP32 DevKit (izgubljena), Snemalnik Zoom H5
//   (arhivirana), Multimeter Fluke 117 in Raspberry Pi 5 (izdani, zasedeni do vrnitve)
import { expect } from '@playwright/test';

export const GESLO = 'geslo123';
export const CLAN = 'clan@sposodimsi.si';
export const SKRBNIK = 'skrbnik@sposodimsi.si';

// Unikatna oznaka, da test najde ravno svoje podatke (baza je skupna vsem testom)
export function oznaka(predpona) {
  return `${predpona} ${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
}

// Termin daleč v prihodnosti (naključen dan), da se odobreni termini testov ne prekrivajo.
// Vrne vrednosti v obliki za <input type="datetime-local">: "YYYY-MM-DDTHH:mm".
export function prihodnjiTermin() {
  const dan = new Date();
  dan.setDate(dan.getDate() + 200 + Math.floor(Math.random() * 3000));
  const datum = dan.toLocaleDateString('sv-SE'); // YYYY-MM-DD v lokalnem času
  return { od: `${datum}T10:00`, do: `${datum}T12:00` };
}

export async function prijava(page, email) {
  await page.goto('/prijava');
  await page.getByLabel('E-naslov').fill(email);
  await page.getByLabel('Geslo').fill(GESLO);
  await page.getByRole('button', { name: 'Prijava' }).click();
  await expect(page.getByRole('button', { name: 'Odjava' })).toBeVisible();
}

export async function odjava(page) {
  await page.getByRole('button', { name: 'Odjava' }).click();
  await expect(page.getByRole('link', { name: 'Prijava' })).toBeVisible();
}

// Iz kataloga odpre podrobnosti opreme z danim nazivom
export async function odpriOpremo(page, naziv) {
  await page.getByRole('link', { name: 'Katalog' }).click();
  await page.getByLabel('Iskanje po nazivu').fill(naziv);
  await page.getByRole('button', { name: 'Išči' }).click();
  const kartica = page.locator('.card').filter({ hasText: naziv });
  await kartica.getByRole('link', { name: 'Podrobnosti' }).click();
  await expect(page.getByRole('heading', { level: 1, name: naziv })).toBeVisible();
}

// Na strani opreme odda zahtevek in vrne termin, ki ga je uporabil
export async function oddajZahtevek(page, namen) {
  const termin = prihodnjiTermin();
  await page.getByLabel('Od', { exact: true }).fill(termin.od);
  await page.getByLabel('Do', { exact: true }).fill(termin.do);
  await page.getByLabel('Namen').fill(namen);
  await page.getByRole('button', { name: 'Oddaj zahtevek' }).click();
  await expect(page.getByText('Zahtevek je oddan in čaka na odobritev skrbnika.')).toBeVisible();
  return termin;
}

// Vrstica tabele, ki vsebuje dano besedilo (npr. unikatni namen zahtevka)
export function vrstica(page, besedilo) {
  return page.locator('tbody tr').filter({ hasText: besedilo });
}
