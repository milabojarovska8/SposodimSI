// MCP strežnik za SposodimSI: orodja (tools) in viri (resources), prek katerih
// kodirni agent uporablja aplikacijo. Vsako orodje kliče obstoječi REST API backenda.
import { McpServer, ResourceTemplate } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';
import { NapakaApi } from './api.js';
import { PODATKOVNI_MODEL, PRAVILA_IZPOSOJE } from './viri.js';

const isoCas = (opis) =>
  z.string().datetime({ offset: true, message: 'Čas mora biti v obliki ISO 8601, npr. 2027-01-11T10:00:00+01:00' })
    .describe(opis);

const pozitivenId = (opis) => z.number().int().positive().describe(opis);

// Uspešen odgovor orodja: kratek povzetek za človeka + JSON za agenta
function uspeh(povzetek, podatki) {
  return {
    content: [{ type: 'text', text: `${povzetek}\n\n${JSON.stringify(podatki, null, 2)}` }],
  };
}

// Napako vrnemo kot rezultat orodja (isError), da jo agent prebere in se odzove,
// npr. izbere drug termin, ko dobi 409 TERMIN_ZASEDEN.
function napaka(sporocilo) {
  return { isError: true, content: [{ type: 'text', text: sporocilo }] };
}

async function izvedi(klic) {
  try {
    return await klic();
  } catch (e) {
    if (e instanceof NapakaApi) return napaka(`Napaka API-ja ${e.status} ${e.koda}: ${e.message}`);
    return napaka(`Nepričakovana napaka: ${e.message}`);
  }
}

export function ustvariStreznik(api) {
  const streznik = new McpServer({ name: 'sposodimsi', version: '1.0.0' });

  // ---------- ORODJA ZA BRANJE ----------

  streznik.registerTool(
    'iskanje_opreme',
    {
      title: 'Iskanje opreme v katalogu',
      description:
        'Poišče opremo v katalogu SposodimSI. Uporabi pred oddajo zahtevka, da dobiš id opreme. ' +
        'Z "od", "do" in "samoProsto": true vrne samo opremo, ki je v tem terminu na voljo in ni zasedena. ' +
        'Vrne največ 20 zadetkov na stran.',
      inputSchema: {
        iskanje: z.string().trim().min(3, 'Iskalni niz mora imeti vsaj 3 znake').optional()
          .describe('Del naziva opreme, npr. "Arduino" (vsaj 3 znaki)'),
        kategorija: pozitivenId('Id kategorije iz orodja seznam_kategorij').optional(),
        od: isoCas('Začetek termina za preverjanje prostosti').optional(),
        do: isoCas('Konec termina za preverjanje prostosti').optional(),
        samoProsto: z.boolean().optional().describe('true = samo oprema, prosta v terminu od–do'),
        stran: z.number().int().positive().optional().describe('Številka strani, privzeto 1'),
      },
      annotations: { readOnlyHint: true, openWorldHint: false },
    },
    async ({ iskanje, kategorija, od, do: doCas, samoProsto, stran }) => {
      if (Boolean(od) !== Boolean(doCas)) return napaka('Podaj oba časa, "od" in "do", ali nobenega.');
      if (od && new Date(doCas) <= new Date(od)) return napaka('Čas "do" mora biti za časom "od".');
      if (samoProsto && !od) return napaka('Za "samoProsto" podaj tudi termin "od" in "do".');

      const parametri = new URLSearchParams();
      if (iskanje) parametri.set('iskanje', iskanje);
      if (kategorija) parametri.set('kategorija', String(kategorija));
      if (od) parametri.set('od', od);
      if (doCas) parametri.set('do', doCas);
      if (samoProsto) parametri.set('samoProsto', 'true');
      if (stran) parametri.set('stran', String(stran));

      return izvedi(async () => {
        const rezultat = await api.zahteva(`/oprema?${parametri}`);
        return uspeh(`Najdenih ${rezultat.skupaj} kosov opreme (stran ${rezultat.stran}).`, rezultat);
      });
    }
  );

  streznik.registerTool(
    'seznam_kategorij',
    {
      title: 'Seznam kategorij opreme',
      description: 'Vrne vse kategorije opreme (id in naziv). Id uporabi kot filter "kategorija" v iskanje_opreme.',
      inputSchema: {},
      annotations: { readOnlyHint: true, openWorldHint: false },
    },
    async () => izvedi(async () => {
      const kategorije = await api.zahteva('/oprema/kategorije');
      return uspeh(`${kategorije.length} kategorij.`, kategorije);
    })
  );

  streznik.registerTool(
    'moje_izposoje',
    {
      title: 'Moje izposoje',
      description:
        'Vrne vse zahtevke in izposoje uporabniškega računa agenta (id, oprema, termin, stanje, razlog zavrnitve). ' +
        'Uporabi, ko potrebuješ id izposoje, npr. za preklic, ali ko preverjaš stanje zahtevka.',
      inputSchema: {
        stanje: z.enum(['zahtevana', 'odobrena', 'zavrnjena', 'preklicana', 'izdana', 'vrnjena']).optional()
          .describe('Vrni samo izposoje v tem stanju'),
      },
      annotations: { readOnlyHint: true, openWorldHint: false },
    },
    async ({ stanje }) => izvedi(async () => {
      const vse = await api.zahteva('/izposoje/moje');
      const izposoje = stanje ? vse.filter((i) => i.status === stanje) : vse;
      return uspeh(`${izposoje.length} izposoj${stanje ? ` v stanju "${stanje}"` : ''}.`, izposoje);
    })
  );

  // ---------- ORODJA ZA PISANJE ----------

  streznik.registerTool(
    'oddaj_zahtevek',
    {
      title: 'Oddaja zahtevka za izposojo',
      description:
        'Odda zahtevek za izposojo opreme v izbranem terminu. Zahtevek dobi stanje "zahtevana" in čaka na ' +
        'odobritev skrbnika. Najprej z iskanje_opreme (samoProsto: true) preveri, da je oprema prosta. ' +
        'Napake: 409 TERMIN_ZASEDEN (termin se prekriva z odobreno izposojo), 409 OPREMA_NI_IZPOSODLJIVA.',
      inputSchema: {
        opremaId: pozitivenId('Id opreme iz iskanje_opreme'),
        od: isoCas('Začetek izposoje, ne v preteklosti'),
        do: isoCas('Konec izposoje, za začetkom'),
        namen: z.string().trim().min(5, 'Namen mora imeti vsaj 5 znakov').max(500)
          .describe('Za kaj bo oprema uporabljena, npr. "Snemanje predstavitve projekta"'),
      },
      annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false },
    },
    async ({ opremaId, od, do: doCas, namen }) => {
      if (new Date(od) < new Date(Date.now() - 60 * 1000)) return napaka('Termin "od" ne sme biti v preteklosti.');
      if (new Date(doCas) <= new Date(od)) return napaka('Čas "do" mora biti za časom "od".');

      return izvedi(async () => {
        const izposoja = await api.zahteva('/izposoje', {
          method: 'POST',
          telo: { opremaId, od, do: doCas, namen },
        });
        return uspeh(`Zahtevek ${izposoja.id} je oddan in čaka na odobritev skrbnika.`, izposoja);
      });
    }
  );

  streznik.registerTool(
    'preklici_izposojo',
    {
      title: 'Preklic zahtevka ali izposoje',
      description:
        'Prekliče zahtevek ali odobreno izposojo agenta (stanje "zahtevana" ali "odobrena"), da se termin sprosti. ' +
        'Izdane izposoje ni mogoče preklicati (409 NEDOVOLJEN_PREHOD). Id dobiš z orodjem moje_izposoje. ' +
        'Dejanja ni mogoče razveljaviti.',
      inputSchema: {
        izposojaId: pozitivenId('Id izposoje iz moje_izposoje'),
      },
      annotations: { readOnlyHint: false, destructiveHint: true, idempotentHint: false, openWorldHint: false },
    },
    async ({ izposojaId }) => izvedi(async () => {
      const izposoja = await api.zahteva(`/izposoje/${izposojaId}/preklic`, { method: 'POST' });
      return uspeh(`Izposoja ${izposoja.id} je preklicana.`, izposoja);
    })
  );

  // ---------- VIRI (resources) ----------

  streznik.registerResource(
    'podatkovni-model',
    'sposodimsi://podatkovni-model',
    {
      title: 'Podatkovni model SposodimSI',
      description: 'Entitete, atributi, stanja izposoje in dovoljeni prehodi. Preberi pred delom z izposojami.',
      mimeType: 'text/markdown',
    },
    async (uri) => ({ contents: [{ uri: uri.href, mimeType: 'text/markdown', text: PODATKOVNI_MODEL }] })
  );

  streznik.registerResource(
    'pravila-izposoje',
    'sposodimsi://pravila-izposoje',
    {
      title: 'Poslovna pravila in kode napak',
      description: 'Kdaj je termin zaseden, kaj sme član, kaj pomenijo kode napak API-ja.',
      mimeType: 'text/markdown',
    },
    async (uri) => ({ contents: [{ uri: uri.href, mimeType: 'text/markdown', text: PRAVILA_IZPOSOJE }] })
  );

  streznik.registerResource(
    'oprema',
    new ResourceTemplate('sposodimsi://oprema/{id}', { list: undefined }),
    {
      title: 'Podrobnosti opreme',
      description: 'Naziv, kategorija, inventarna številka, opis in status enega kosa opreme.',
      mimeType: 'application/json',
    },
    async (uri, { id }) => {
      if (!/^\d+$/.test(String(id))) throw new Error('Id opreme mora biti pozitivno celo število');
      const oprema = await api.zahteva(`/oprema/${id}`);
      return { contents: [{ uri: uri.href, mimeType: 'application/json', text: JSON.stringify(oprema, null, 2) }] };
    }
  );

  return streznik;
}
