import 'dotenv/config'; // mora biti prvi, preden se ustvari bazen povezav
import { test, after } from 'node:test';
import assert from 'node:assert';
import { oddajZahtevek } from '../src/services/izposoje.js';
import { ustvariOpremo, pocisti, cez } from './pomocnik.js';

after(pocisti);

const CLAN = { id: 3, vloga: 'clan' };

test('<kaj se zgodi> (<pričakovan status>)', async () => {
  const opremaId = await ustvariOpremo();
  const zahtevek = await oddajZahtevek(CLAN.id, { opremaId, od: cez(1), do: cez(2), namen: 'Testni namen' });

  // klic funkcije, ki jo testiramo, in preverjanje rezultata
  assert.strictEqual(zahtevek.status, 'zahtevana');
});
