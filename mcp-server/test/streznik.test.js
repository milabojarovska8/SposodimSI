// Testi MCP strežnika s pravim MCP odjemalcem prek InMemoryTransport.
// Backend nadomesti ponaredek "api", ki si zapomni klice, zato testi ne potrebujejo baze.
import { test } from 'node:test';
import assert from 'node:assert';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import { ustvariStreznik } from '../src/streznik.js';
import { NapakaApi } from '../src/api.js';

const jutri = (ure) => new Date(Date.now() + 24 * 3600 * 1000 + ure * 3600 * 1000).toISOString();

function ponarejenApi(odgovori = {}) {
  const klici = [];
  return {
    klici,
    async zahteva(pot, moznosti = {}) {
      klici.push({ pot, ...moznosti });
      const odgovor = odgovori[pot];
      if (odgovor instanceof Error) throw odgovor;
      return typeof odgovor === 'function' ? odgovor(moznosti) : odgovor ?? {};
    },
  };
}

async function povezi(api) {
  const streznik = ustvariStreznik(api);
  const odjemalec = new Client({ name: 'test', version: '1.0.0' });
  const [a, b] = InMemoryTransport.createLinkedPair();
  await Promise.all([streznik.connect(a), odjemalec.connect(b)]);
  return odjemalec;
}

const besedilo = (rezultat) => rezultat.content.map((c) => c.text).join('\n');

test('strežnik ponuja 5 orodij z opisi in shemami argumentov', async () => {
  const odjemalec = await povezi(ponarejenApi());
  const { tools } = await odjemalec.listTools();
  const imena = tools.map((t) => t.name).sort();
  assert.deepStrictEqual(imena, ['iskanje_opreme', 'moje_izposoje', 'oddaj_zahtevek', 'preklici_izposojo', 'seznam_kategorij']);
  for (const orodje of tools) {
    assert.ok(orodje.description.length > 40, `${orodje.name} nima jasnega opisa`);
    assert.strictEqual(orodje.inputSchema.type, 'object');
  }
  const oddaj = tools.find((t) => t.name === 'oddaj_zahtevek');
  assert.deepStrictEqual(oddaj.inputSchema.required.sort(), ['do', 'namen', 'od', 'opremaId']);
  assert.strictEqual(oddaj.annotations.readOnlyHint, false);
  assert.strictEqual(tools.find((t) => t.name === 'iskanje_opreme').annotations.readOnlyHint, true);
  assert.strictEqual(tools.find((t) => t.name === 'preklici_izposojo').annotations.destructiveHint, true);
});

test('iskanje_opreme pokliče GET /oprema s filtri', async () => {
  const api = ponarejenApi({});
  api.zahteva = async (pot) => { api.klici.push({ pot }); return { zadetki: [{ id: 5, naziv: 'Arduino Uno R3' }], skupaj: 1, stran: 1 }; };
  const odjemalec = await povezi(api);
  const od = jutri(0);
  const doCas = jutri(2);
  const rezultat = await odjemalec.callTool({
    name: 'iskanje_opreme',
    arguments: { iskanje: 'Arduino', od, do: doCas, samoProsto: true },
  });
  assert.ok(!rezultat.isError);
  assert.match(besedilo(rezultat), /Arduino Uno R3/);
  const url = new URL('http://x' + api.klici[0].pot);
  assert.strictEqual(url.pathname, '/oprema');
  assert.strictEqual(url.searchParams.get('iskanje'), 'Arduino');
  assert.strictEqual(url.searchParams.get('samoProsto'), 'true');
  assert.strictEqual(url.searchParams.get('od'), od);
});

test('iskanje_opreme zavrne prekratek iskalni niz (validacija sheme)', async () => {
  const api = ponarejenApi();
  const odjemalec = await povezi(api);
  const rezultat = await odjemalec.callTool({ name: 'iskanje_opreme', arguments: { iskanje: 'ab' } });
  assert.ok(rezultat.isError);
  assert.match(besedilo(rezultat), /vsaj 3 znake/);
  assert.strictEqual(api.klici.length, 0, 'API ne sme biti poklican');
});

test('iskanje_opreme zahteva oba časa za samoProsto', async () => {
  const odjemalec = await povezi(ponarejenApi());
  const rezultat = await odjemalec.callTool({ name: 'iskanje_opreme', arguments: { samoProsto: true } });
  assert.ok(rezultat.isError);
});

test('oddaj_zahtevek pošlje POST /izposoje s pravilnim telesom', async () => {
  const api = ponarejenApi({ '/izposoje': ({ telo }) => ({ id: 77, status: 'zahtevana', ...telo }) });
  const odjemalec = await povezi(api);
  const od = jutri(0);
  const doCas = jutri(3);
  const rezultat = await odjemalec.callTool({
    name: 'oddaj_zahtevek',
    arguments: { opremaId: 5, od, do: doCas, namen: 'Robotska delavnica' },
  });
  assert.ok(!rezultat.isError);
  assert.match(besedilo(rezultat), /Zahtevek 77 je oddan/);
  assert.deepStrictEqual(api.klici[0], {
    pot: '/izposoje', method: 'POST', telo: { opremaId: 5, od, do: doCas, namen: 'Robotska delavnica' },
  });
});

test('oddaj_zahtevek zavrne neveljavne podatke, preden pokliče API', async () => {
  const api = ponarejenApi();
  const odjemalec = await povezi(api);
  const primeri = [
    { opremaId: -1, od: jutri(0), do: jutri(1), namen: 'Robotska delavnica' }, // negativen id
    { opremaId: 5, od: 'jutri ob 10h', do: jutri(1), namen: 'Robotska delavnica' }, // ni ISO
    { opremaId: 5, od: jutri(0), do: jutri(1), namen: 'abc' }, // prekratek namen
    { opremaId: 5, od: jutri(2), do: jutri(1), namen: 'Robotska delavnica' }, // do pred od
    { opremaId: 5, od: '2020-01-01T10:00:00Z', do: '2020-01-01T12:00:00Z', namen: 'Robotska delavnica' }, // preteklost
  ];
  for (const argumenti of primeri) {
    const rezultat = await odjemalec.callTool({ name: 'oddaj_zahtevek', arguments: argumenti });
    assert.ok(rezultat.isError, `pričakovana napaka za ${JSON.stringify(argumenti)}`);
  }
  assert.strictEqual(api.klici.length, 0);
});

test('napaka backenda (409 TERMIN_ZASEDEN) pride do agenta kot rezultat z isError', async () => {
  const api = ponarejenApi({ '/izposoje': new NapakaApi(409, 'TERMIN_ZASEDEN', 'Termin je že zaseden') });
  const odjemalec = await povezi(api);
  const rezultat = await odjemalec.callTool({
    name: 'oddaj_zahtevek',
    arguments: { opremaId: 5, od: jutri(0), do: jutri(1), namen: 'Robotska delavnica' },
  });
  assert.ok(rezultat.isError);
  assert.match(besedilo(rezultat), /409 TERMIN_ZASEDEN/);
});

test('moje_izposoje filtrira po stanju, preklici_izposojo pokliče pot za preklic', async () => {
  const api = ponarejenApi({
    '/izposoje/moje': [{ id: 1, status: 'zahtevana' }, { id: 2, status: 'vrnjena' }],
    '/izposoje/1/preklic': { id: 1, status: 'preklicana' },
  });
  const odjemalec = await povezi(api);

  const moje = await odjemalec.callTool({ name: 'moje_izposoje', arguments: { stanje: 'zahtevana' } });
  assert.match(besedilo(moje), /1 izposoj v stanju "zahtevana"/);
  assert.doesNotMatch(besedilo(moje), /"id": 2/);

  const preklic = await odjemalec.callTool({ name: 'preklici_izposojo', arguments: { izposojaId: 1 } });
  assert.match(besedilo(preklic), /Izposoja 1 je preklicana/);
  assert.deepStrictEqual(api.klici.at(-1), { pot: '/izposoje/1/preklic', method: 'POST' });
});

test('viri: podatkovni model, pravila in predloga za opremo', async () => {
  const api = ponarejenApi({ '/oprema/3': { id: 3, naziv: 'GoPro Hero 9', status: 'v_popravilu' } });
  const odjemalec = await povezi(api);

  const { resources } = await odjemalec.listResources();
  assert.deepStrictEqual(resources.map((r) => r.uri).sort(), ['sposodimsi://podatkovni-model', 'sposodimsi://pravila-izposoje']);
  const { resourceTemplates } = await odjemalec.listResourceTemplates();
  assert.strictEqual(resourceTemplates[0].uriTemplate, 'sposodimsi://oprema/{id}');

  const model = await odjemalec.readResource({ uri: 'sposodimsi://podatkovni-model' });
  assert.match(model.contents[0].text, /zahtevana/);
  assert.match(model.contents[0].text, /izposoja/);

  const pravila = await odjemalec.readResource({ uri: 'sposodimsi://pravila-izposoje' });
  assert.match(pravila.contents[0].text, /TERMIN_ZASEDEN/);

  const oprema = await odjemalec.readResource({ uri: 'sposodimsi://oprema/3' });
  assert.strictEqual(JSON.parse(oprema.contents[0].text).naziv, 'GoPro Hero 9');
});
