import 'dotenv/config'; // mora biti prvi, preden se ustvari bazen povezav
import { test, after } from 'node:test';
import assert from 'node:assert';
import app from '../src/app.js';
import { katalog, spremeniStatus } from '../src/services/oprema.js';
import { oddajZahtevek, odobri, izdaj, vrni } from '../src/services/izposoje.js';
import { ustvariOpremo, pocisti, cez } from './pomocnik.js';

after(pocisti);

const SKRBNIK = { id: 2, vloga: 'skrbnik' };
const CLAN = { id: 3, vloga: 'clan' };

function zahtevek(opremaId, od = cez(1), doCas = cez(2)) {
  return oddajZahtevek(CLAN.id, { opremaId, od, do: doCas, namen: 'Testni namen' });
}

test('skrbnik spremeni status med na_voljo, v_popravilu in izgubljena', async () => {
  const id = await ustvariOpremo();
  assert.strictEqual((await spremeniStatus(id, 'v_popravilu')).status, 'v_popravilu');
  assert.strictEqual((await spremeniStatus(id, 'izgubljena')).status, 'izgubljena');
  const nazaj = await spremeniStatus(id, 'na_voljo');
  assert.strictEqual(nazaj.status, 'na_voljo');
  assert.strictEqual(nazaj.id, id);
});

test('isti status še enkrat ni napaka', async () => {
  const id = await ustvariOpremo();
  await spremeniStatus(id, 'v_popravilu');
  assert.strictEqual((await spremeniStatus(id, 'v_popravilu')).status, 'v_popravilu');
});

test('oprema v popravilu ni med zadetki filtra "Samo prosto v terminu", brez filtra pa je', async () => {
  const id = await ustvariOpremo();
  const { naziv } = await spremeniStatus(id, 'v_popravilu');

  const prosto = await katalog({ iskanje: naziv, od: cez(1), do: cez(2), samoProsto: true, stran: 1 });
  assert.strictEqual(prosto.zadetki.length, 0);

  const vse = await katalog({ iskanje: naziv, samoProsto: false, stran: 1 });
  assert.strictEqual(vse.zadetki[0].status, 'v_popravilu');
});

test('zahtevek za izgubljeno opremo vrne 409 OPREMA_NI_IZPOSODLJIVA, po popravilu spet gre', async () => {
  const id = await ustvariOpremo();
  await spremeniStatus(id, 'izgubljena');
  await assert.rejects(zahtevek(id), { status: 409, koda: 'OPREMA_NI_IZPOSODLJIVA' });

  await spremeniStatus(id, 'na_voljo');
  assert.strictEqual((await zahtevek(id)).status, 'zahtevana');
});

test('izdana izposoja ostane nespremenjena in vrnitev je še mogoča', async () => {
  const id = await ustvariOpremo();
  const z = await zahtevek(id, cez(0), cez(1));
  await odobri(z.id, SKRBNIK.id);
  await izdaj(z.id, SKRBNIK.id, { ocena: 'brez_poskodb' });

  await spremeniStatus(id, 'v_popravilu');

  const vrnjena = await vrni(z.id, SKRBNIK.id, { ocena: 'poskodovano', opomba: 'Razbit zaslon' });
  assert.strictEqual(vrnjena.status, 'vrnjena');
});

test('arhivirane opreme ni mogoče spremeniti (409)', async () => {
  const id = await ustvariOpremo('arhivirana');
  await assert.rejects(spremeniStatus(id, 'na_voljo'), { status: 409, koda: 'NEDOVOLJEN_PREHOD' });
});

test('statusa "arhivirana" ni mogoče nastaviti niti z neposrednim klicem storitve (400)', async () => {
  const id = await ustvariOpremo();
  await assert.rejects(spremeniStatus(id, 'arhivirana'), { status: 400, koda: 'NEVELJAVEN_VNOS' });
});

test('neobstoječa oprema vrne 404', async () => {
  await assert.rejects(spremeniStatus(999999999, 'v_popravilu'), { status: 404, koda: 'NI_NAJDENO' });
});

test('HTTP: član dobi 403, skrbnik spremeni status, neveljavna vrednost vrne 400', async () => {
  const id = await ustvariOpremo();
  const streznik = app.listen(0);
  const naslov = `http://127.0.0.1:${streznik.address().port}/api`;

  async function prijava(email) {
    const odgovor = await fetch(`${naslov}/auth/prijava`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, geslo: 'geslo123' }),
    });
    await odgovor.json(); // počakaj na cel odgovor, da je seja shranjena
    return odgovor.headers.get('set-cookie').split(';')[0];
  }
  function nastavi(piskotek, status) {
    return fetch(`${naslov}/oprema/${id}/status`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: piskotek },
      body: JSON.stringify({ status }),
    });
  }

  try {
    const brezPrijave = await fetch(`${naslov}/oprema/${id}/status`, { method: 'POST' });
    assert.strictEqual(brezPrijave.status, 401);

    const clan = await nastavi(await prijava('clan@sposodimsi.si'), 'v_popravilu');
    assert.strictEqual(clan.status, 403);

    const skrbnik = await prijava('skrbnik@sposodimsi.si');
    const uspeh = await nastavi(skrbnik, 'v_popravilu');
    assert.strictEqual(uspeh.status, 200);
    assert.strictEqual((await uspeh.json()).status, 'v_popravilu');

    const napacna = await nastavi(skrbnik, 'pokvarjena');
    assert.strictEqual(napacna.status, 400);
    assert.strictEqual((await napacna.json()).napaka.koda, 'NEVELJAVEN_VNOS');
  } finally {
    streznik.close();
  }
});
