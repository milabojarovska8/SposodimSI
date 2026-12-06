import 'dotenv/config'; // mora biti prvi, preden se ustvari bazen povezav
import { test, after } from 'node:test';
import assert from 'node:assert';
import { pool } from '../src/db.js';
import {
  oddajZahtevek, odobri, izdaj, preklici, mojeIzposoje,
} from '../src/services/izposoje.js';
import { ustvariOpremo, pocisti, cez } from './pomocnik.js';

after(pocisti);

const SKRBNIK = { id: 2, vloga: 'skrbnik' };
const CLAN = { id: 3, vloga: 'clan' };
const MAJA = { id: 4, vloga: 'clan' };

async function zahtevek(clan = CLAN, od = cez(1), doCas = cez(2)) {
  const opremaId = await ustvariOpremo();
  const izposoja = await oddajZahtevek(clan.id, { opremaId, od, do: doCas, namen: 'Testni namen' });
  return { ...izposoja, opremaId };
}

test('član prekliče svoj zahtevek v stanju "zahtevana"', async () => {
  const z = await zahtevek();
  const preklicana = await preklici(z.id, CLAN);
  assert.strictEqual(preklicana.status, 'preklicana');
});

test('član prekliče svojo odobreno izposojo, termin je spet prost za druge', async () => {
  const z = await zahtevek(CLAN, cez(1), cez(3));
  // Maja odda prekrivajoč zahtevek, preden je prvi odobren (oddaja že preverja odobrene termine)
  const majin = await oddajZahtevek(MAJA.id, { opremaId: z.opremaId, od: cez(2), do: cez(4), namen: 'Majin zahtevek' });
  await odobri(z.id, SKRBNIK.id);
  await assert.rejects(odobri(majin.id, SKRBNIK.id), { status: 409, koda: 'TERMIN_ZASEDEN' });

  const preklicana = await preklici(z.id, CLAN);
  assert.strictEqual(preklicana.status, 'preklicana');

  const odobrena = await odobri(majin.id, SKRBNIK.id);
  assert.strictEqual(odobrena.status, 'odobrena');
});

test('izdane izposoje ni mogoče preklicati (409)', async () => {
  const z = await zahtevek(CLAN, cez(0), cez(1));
  await odobri(z.id, SKRBNIK.id);
  await izdaj(z.id, SKRBNIK.id, { ocena: 'brez_poskodb' });
  await assert.rejects(preklici(z.id, CLAN), { status: 409, koda: 'NEDOVOLJEN_PREHOD' });
});

test('že preklicane izposoje ni mogoče preklicati še enkrat (409)', async () => {
  const z = await zahtevek();
  await preklici(z.id, CLAN);
  await assert.rejects(preklici(z.id, CLAN), { status: 409, koda: 'NEDOVOLJEN_PREHOD' });
});

test('član ne more preklicati tujega zahtevka (403), zahtevek ostane nespremenjen', async () => {
  const z = await zahtevek(MAJA);
  await assert.rejects(preklici(z.id, CLAN), { status: 403, koda: 'NI_DOVOLJENJA' });
  const majine = await mojeIzposoje(MAJA.id);
  assert.strictEqual(majine.find((i) => i.id === z.id).status, 'zahtevana');
});

test('član ne izve stanja tuje izdane izposoje: dobi 403, ne 409', async () => {
  const z = await zahtevek(MAJA, cez(0), cez(1));
  await odobri(z.id, SKRBNIK.id);
  await izdaj(z.id, SKRBNIK.id, { ocena: 'brez_poskodb' });
  await assert.rejects(preklici(z.id, CLAN), { status: 403 });
});

test('skrbnik prekliče odobreno izposojo drugega člana', async () => {
  const z = await zahtevek(CLAN);
  await odobri(z.id, SKRBNIK.id);
  const preklicana = await preklici(z.id, SKRBNIK);
  assert.strictEqual(preklicana.status, 'preklicana');
});

test('skrbnik tujega čakajočega zahtevka ne prekliče, ampak ga zavrne (403)', async () => {
  const z = await zahtevek(CLAN);
  await assert.rejects(preklici(z.id, SKRBNIK), { status: 403, koda: 'NI_DOVOLJENJA' });
});

test('preklic neobstoječe izposoje vrne 404', async () => {
  await assert.rejects(preklici(999999999, CLAN), { status: 404, koda: 'NI_NAJDENO' });
});

test('preklicana izposoja je med mojimi izposojami v stanju "preklicana"', async () => {
  const z = await zahtevek();
  await preklici(z.id, CLAN);
  const moje = await mojeIzposoje(CLAN.id);
  assert.strictEqual(moje.find((i) => i.id === z.id).status, 'preklicana');
});

test('pri hkratnem preklicu in izdaji uspe natanko eno dejanje', async () => {
  const z = await zahtevek(CLAN, cez(0), cez(1));
  await odobri(z.id, SKRBNIK.id);

  const povezavi = await Promise.all([pool.connect(), pool.connect()]);
  povezavi.forEach((p) => p.release());

  const izida = await Promise.allSettled([
    preklici(z.id, CLAN),
    izdaj(z.id, SKRBNIK.id, { ocena: 'brez_poskodb' }),
  ]);
  const uspeli = izida.filter((i) => i.status === 'fulfilled');
  assert.strictEqual(uspeli.length, 1);
  assert.strictEqual(izida.find((i) => i.status === 'rejected').reason.koda, 'NEDOVOLJEN_PREHOD');
});
