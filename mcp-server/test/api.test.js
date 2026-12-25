// Testi odjemalca API-ja s ponarejenim fetch: prijava, piškotek seje, ponovna prijava in napake.
import { test } from 'node:test';
import assert from 'node:assert';
import { ApiOdjemalec, NapakaApi } from '../src/api.js';

function odgovor(status, telo, glave = {}) {
  return new Response(telo === undefined ? null : JSON.stringify(telo), {
    status,
    headers: { 'Content-Type': 'application/json', ...glave },
  });
}

function ponarejenFetch(scenarij) {
  const klici = [];
  const fetchFn = async (url, moznosti) => {
    klici.push({ url, ...moznosti });
    return scenarij(url, moznosti, klici.length);
  };
  return { fetchFn, klici };
}

const PODATKI = { url: 'http://api.test/api/', email: 'agent@sposodimsi.si', geslo: 'skrivnost' };

test('pred prvim klicem se prijavi in pošlje sejni piškotek', async () => {
  const { fetchFn, klici } = ponarejenFetch((url) =>
    url.endsWith('/auth/prijava')
      ? odgovor(200, { id: 9, vloga: 'clan' }, { 'Set-Cookie': 'connect.sid=abc123; Path=/; HttpOnly' })
      : odgovor(200, [{ id: 1, naziv: 'Kamere' }])
  );
  const api = new ApiOdjemalec({ ...PODATKI, fetchFn });
  const kategorije = await api.zahteva('/oprema/kategorije');

  assert.strictEqual(kategorije[0].naziv, 'Kamere');
  assert.strictEqual(klici[0].url, 'http://api.test/api/auth/prijava');
  assert.deepStrictEqual(JSON.parse(klici[0].body), { email: PODATKI.email, geslo: PODATKI.geslo });
  assert.strictEqual(klici[1].headers.Cookie, 'connect.sid=abc123');
});

test('ob 401 se enkrat ponovno prijavi in ponovi klic', async () => {
  let prijav = 0;
  let klicevMoje = 0;
  const { fetchFn } = ponarejenFetch((url) => {
    if (url.endsWith('/auth/prijava')) {
      prijav += 1;
      return odgovor(200, {}, { 'Set-Cookie': `connect.sid=seja${prijav}; Path=/` });
    }
    klicevMoje += 1;
    return klicevMoje === 1 ? odgovor(401, { napaka: { koda: 'NI_PRIJAVE', sporocilo: 'Prijava je obvezna' } }) : odgovor(200, []);
  });
  const api = new ApiOdjemalec({ ...PODATKI, fetchFn });
  assert.deepStrictEqual(await api.zahteva('/izposoje/moje'), []);
  assert.strictEqual(prijav, 2);
});

test('napaka backenda postane NapakaApi s statusom in kodo', async () => {
  const { fetchFn } = ponarejenFetch((url) =>
    url.endsWith('/auth/prijava')
      ? odgovor(200, {}, { 'Set-Cookie': 'connect.sid=x' })
      : odgovor(409, { napaka: { koda: 'TERMIN_ZASEDEN', sporocilo: 'Termin je zaseden' } })
  );
  const api = new ApiOdjemalec({ ...PODATKI, fetchFn });
  await assert.rejects(api.zahteva('/izposoje', { method: 'POST', telo: {} }), (e) =>
    e instanceof NapakaApi && e.status === 409 && e.koda === 'TERMIN_ZASEDEN');
});

test('napačno geslo agenta vrne razumljivo napako in ne razkrije gesla', async () => {
  const { fetchFn } = ponarejenFetch(() =>
    odgovor(401, { napaka: { koda: 'NAPACNI_PODATKI', sporocilo: 'Napačen e-naslov ali geslo' } }));
  const api = new ApiOdjemalec({ ...PODATKI, fetchFn });
  await assert.rejects(api.zahteva('/oprema'), (e) => {
    assert.strictEqual(e.koda, 'NAPACNI_PODATKI');
    assert.match(e.message, /Prijava agenta ni uspela/);
    assert.doesNotMatch(e.message, /skrivnost/);
    return true;
  });
});
