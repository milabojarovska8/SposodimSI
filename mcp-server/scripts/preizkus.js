// Preizkus od konca do konca: zažene MCP strežnik prek stdio (enako kot Claude Code),
// prebere vir in izvede primer uporabe z več klici orodij proti pravemu backendu.
// Zagon (backend mora teči, spremenljivke agenta morajo biti nastavljene):  npm run preizkus
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';
import { fileURLToPath } from 'node:url';

const streznikPot = fileURLToPath(new URL('../src/index.js', import.meta.url));
const transport = new StdioClientTransport({ command: process.execPath, args: [streznikPot], env: process.env });
const odjemalec = new Client({ name: 'preizkus', version: '1.0.0' });
await odjemalec.connect(transport);

const besedilo = (r) => r.content.map((c) => c.text).join('\n');
const podatki = (r) => JSON.parse(besedilo(r).split('\n\n').slice(1).join('\n\n'));
function izpisi(korak, rezultat) {
  console.log(`\n=== ${korak}${rezultat.isError ? ' (NAPAKA)' : ''} ===`);
  console.log(besedilo(rezultat).split('\n')[0]);
}

// Naslednji ponedeljek 10:00–12:00 po lokalnem času
const od = new Date();
od.setDate(od.getDate() + ((8 - od.getDay()) % 7 || 7));
od.setHours(10, 0, 0, 0);
const doCas = new Date(od.getTime() + 2 * 3600 * 1000);

try {
  const { tools } = await odjemalec.listTools();
  console.log('Orodja:', tools.map((t) => t.name).join(', '));
  const { resources } = await odjemalec.listResources();
  console.log('Viri:', resources.map((r) => r.uri).join(', '));

  const pravila = await odjemalec.readResource({ uri: 'sposodimsi://pravila-izposoje' });
  console.log(`\n=== Vir pravila-izposoje === (${pravila.contents[0].text.length} znakov)`);

  const iskanje = await odjemalec.callTool({
    name: 'iskanje_opreme',
    arguments: { iskanje: 'Arduino', od: od.toISOString(), do: doCas.toISOString(), samoProsto: true },
  });
  izpisi('1. iskanje_opreme (Arduino, prosto v terminu)', iskanje);
  const oprema = podatki(iskanje).zadetki[0];
  if (!oprema) throw new Error('Ni proste opreme za preizkus');
  console.log(`Izbrana oprema: ${oprema.naziv} (id ${oprema.id})`);

  const zahtevek = await odjemalec.callTool({
    name: 'oddaj_zahtevek',
    arguments: { opremaId: oprema.id, od: od.toISOString(), do: doCas.toISOString(), namen: 'Preizkus MCP strežnika' },
  });
  izpisi('2. oddaj_zahtevek', zahtevek);
  const izposojaId = podatki(zahtevek).id;

  izpisi('3. moje_izposoje (zahtevana)', await odjemalec.callTool({ name: 'moje_izposoje', arguments: { stanje: 'zahtevana' } }));
  izpisi('4. preklici_izposojo', await odjemalec.callTool({ name: 'preklici_izposojo', arguments: { izposojaId } }));
  izpisi('5. preklici_izposojo še enkrat (pričakovana napaka 409)', await odjemalec.callTool({ name: 'preklici_izposojo', arguments: { izposojaId } }));
} finally {
  await odjemalec.close();
}
