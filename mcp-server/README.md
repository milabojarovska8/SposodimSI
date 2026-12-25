# MCP strežnik SposodimSI

MCP strežnik, prek katerega kodirni agent (npr. Claude Code) **uporablja** aplikacijo SposodimSI:
išče opremo, odda zahtevek za izposojo, pregleda svoje izposoje in prekliče zahtevek.
Agent tako aplikaciji ne le piše kode, ampak jo tudi uporablja.

- Uradni SDK: [`@modelcontextprotocol/sdk`](https://github.com/modelcontextprotocol/typescript-sdk) (TypeScript SDK, uporabljen iz JavaScripta, ES moduli) + `zod` za sheme argumentov.
- Transport: **stdio** – Claude Code strežnik zažene lokalno iz `.mcp.json`.
- Strežnik **ne dostopa do baze**. Vsako orodje kliče obstoječi REST API backenda (`/api/...`),
  zato za agenta veljajo ista poslovna pravila, validacija in pravice vlog kot za frontend.

## Avtentikacija in varnost

- Agent ima **ločen uporabniški račun** z vlogo **`clan`** (najmanjše pravice): ne more odobriti, izdati ali vrniti opreme.
- Strežnik se prijavi prek obstoječe poti `POST /api/auth/prijava`, hrani sejni piškotek in se ob poteku seje (`401`) sam ponovno prijavi.
- E-naslov in geslo se berejo **samo iz spremenljivk okolja** – nista v repozitoriju, ne v `.mcp.json`.

| Spremenljivka | Obvezna | Pomen |
|---|---|---|
| `SPOSODIMSI_AGENT_EMAIL` | da | e-naslov računa agenta, npr. `agent@sposodimsi.si` |
| `SPOSODIMSI_AGENT_GESLO` | da | geslo računa agenta (vsaj 12 znakov) |
| `SPOSODIMSI_API_URL` | ne | naslov API-ja, privzeto `http://localhost:3000/api` |

## Zagon

1. Zaženi bazo in backend (glej glavni `README.md`, *Lokalni zagon*): `docker compose up -d`, nato `cd backend && npm run dev`.
2. Nastavi spremenljivke okolja (samo v tem terminalu):
   - PowerShell
     ```powershell
     $env:SPOSODIMSI_AGENT_EMAIL = "agent@sposodimsi.si"
     $env:SPOSODIMSI_AGENT_GESLO = "izberi-svoje-dolgo-geslo"
     ```
   - bash
     ```bash
     export SPOSODIMSI_AGENT_EMAIL=agent@sposodimsi.si
     export SPOSODIMSI_AGENT_GESLO=izberi-svoje-dolgo-geslo
     ```
3. Enkrat ustvari račun agenta (v istem terminalu; ponovni zagon posodobi geslo):
   ```bash
   cd backend && npm run ustvari-agenta
   ```
4. Namesti odvisnosti strežnika: `cd mcp-server && npm install`
5. Preizkus brez agenta (MCP odjemalec prek stdio izvede celoten primer uporabe): `npm run preizkus`
6. Z agentom: v korenu repozitorija v istem terminalu zaženi `claude`, potrdi strežnik `sposodimsi`
   iz `.mcp.json` in z ukazom `/mcp` preveri, da je povezan.

Za ročno raziskovanje orodij lahko uporabiš tudi MCP Inspector: `npm run inspector`.

## Orodja (tools)

| Orodje | Vrsta | Kliče API | Argumenti (validacija) |
|---|---|---|---|
| `iskanje_opreme` | branje | `GET /api/oprema` | `iskanje` (≥ 3 znaki), `kategorija` (id > 0), `od`, `do` (ISO 8601, `do` za `od`, oba ali nobeden), `samoProsto` (zahteva termin), `stran` |
| `seznam_kategorij` | branje | `GET /api/oprema/kategorije` | – |
| `moje_izposoje` | branje | `GET /api/izposoje/moje` | `stanje` (eno od šestih stanj izposoje) |
| `oddaj_zahtevek` | pisanje | `POST /api/izposoje` | `opremaId` (id > 0), `od` (ISO, ne v preteklosti), `do` (za `od`), `namen` (5–500 znakov) |
| `preklici_izposojo` | pisanje (nepovratno) | `POST /api/izposoje/:id/preklic` | `izposojaId` (id > 0) |

- Vsako orodje ima opis, ki pove, **kdaj** ga uporabiti in katere napake lahko vrne.
- Sheme so v `zod`; neveljavni argumenti se zavrnejo, **preden** strežnik pokliče API.
- Orodja imajo oznake (`readOnlyHint`, `destructiveHint`), da agent ve, katera spreminjajo podatke.
- Napaka backenda (npr. `409 TERMIN_ZASEDEN`) se vrne kot rezultat z `isError`, zato jo agent prebere
  in se odzove (izbere drug termin ali drugo opremo).

## Viri (resources)

| URI | Vsebina |
|---|---|
| `sposodimsi://podatkovni-model` | entitete, statusi opreme, stanja izposoje in dovoljeni prehodi |
| `sposodimsi://pravila-izposoje` | kdaj je termin zaseden, kaj sme vloga `clan`, pomen vseh kod napak |
| `sposodimsi://oprema/{id}` (predloga) | podrobnosti enega kosa opreme iz `GET /api/oprema/:id` |

## Primer uporabe z agentom

Poziv v Claude Code (strežnik `sposodimsi` povezan):

> Najprej preberi vir sposodimsi://pravila-izposoje. Nato poišči Arduino, ki je prost naslednji
> ponedeljek od 10:00 do 12:00, in zanj oddaj zahtevek z namenom "Robotska delavnica".
> Na koncu preveri med mojimi izposojami, da zahtevek čaka na odobritev.

Pričakovan potek (najmanj trije klici orodij):

1. branje vira `sposodimsi://pravila-izposoje`
2. `iskanje_opreme` z `{ iskanje: "Arduino", od, do, samoProsto: true }` → *Arduino Uno R3 (id 4)*
3. `oddaj_zahtevek` z `{ opremaId: 4, od, do, namen: "Robotska delavnica" }` → *Zahtevek … je oddan*
4. `moje_izposoje` z `{ stanje: "zahtevana" }` → zahtevek je na seznamu

Nadaljevanje: *"Prekliči ta zahtevek."* → `preklici_izposojo`. Če je termin zaseden, agent dobi
`409 TERMIN_ZASEDEN` in predlaga drug termin ali drugo opremo.

Izpis `npm run preizkus` (isti potek prek pravega stdio odjemalca):

```
Orodja: iskanje_opreme, seznam_kategorij, moje_izposoje, oddaj_zahtevek, preklici_izposojo
Viri: sposodimsi://podatkovni-model, sposodimsi://pravila-izposoje
=== 1. iskanje_opreme (Arduino, prosto v terminu) ===
Najdenih 1 kosov opreme (stran 1).
=== 2. oddaj_zahtevek ===
Zahtevek 116 je oddan in čaka na odobritev skrbnika.
=== 3. moje_izposoje (zahtevana) ===
1 izposoj v stanju "zahtevana".
=== 4. preklici_izposojo ===
Izposoja 116 je preklicana.
=== 5. preklici_izposojo še enkrat (pričakovana napaka 409) (NAPAKA) ===
Napaka API-ja 409 NEDOVOLJEN_PREHOD: Izposoje v stanju "preklicana" ni mogoče preklicati
```

## Struktura

```
mcp-server/
  src/index.js       zagon prek stdio, branje spremenljivk okolja
  src/streznik.js    definicije orodij in virov (ustvariStreznik(api))
  src/api.js         odjemalec REST API-ja: prijava, sejni piškotek, ponovna prijava, napake
  src/viri.js        besedila virov (podatkovni model, pravila)
  scripts/preizkus.js  preizkus od konca do konca s pravim stdio odjemalcem
  test/              node:test – MCP odjemalec prek InMemoryTransport + testi odjemalca API-ja
```

## Testi

```bash
cd mcp-server
npm run lint
npm test
```

Testi ne potrebujejo baze: strežnik preizkusijo s pravim MCP odjemalcem (`InMemoryTransport`) in
ponarejenim API-jem. Tečejo tudi v CI (job `mcp-server`).
