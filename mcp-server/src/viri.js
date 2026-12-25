// Besedila virov (resources), ki agentu dajo kontekst o aplikaciji.
// Povzeto po docs/03-podatkovni-model.md in ADR 0008/0009. Ob spremembi modela posodobi tudi to datoteko.

export const PODATKOVNI_MODEL = `# Podatkovni model SposodimSI

SposodimSI je aplikacija za izposojo opreme v študentskem klubu. Pet entitet:

| Entiteta | Pomen | Ključni atributi |
|---|---|---|
| uporabnik | član, skrbnik ali admin | id, email, ime, priimek, vloga (clan / skrbnik / admin), aktiven |
| kategorija | razvrstitev opreme | id, naziv (Kamere, Mikrokontrolerji, Merilniki, Zvok …) |
| oprema | en fizični kos opreme | id, kategorija_id, naziv, inventarna_st, opis, status |
| izposoja | en zahtevek in njegov življenjski krog | id, clan_id, oprema_id, termin_od, termin_do, namen, status, razlog_zavrnitve |
| zapis_stanja | ocena stanja ob izdaji in vrnitvi | izposoja_id, tip (izdaja / vrnitev), ocena, opomba |

Povezave: kategorija 1–N oprema; uporabnik (član) 1–N izposoja; oprema 1–N izposoja; izposoja 1–2 zapis_stanja.

## Status opreme
- \`na_voljo\` – edini status, ki ga je mogoče rezervirati
- \`v_popravilu\`, \`izgubljena\` – začasno ali trajno neizposodljiva
- \`arhivirana\` – odstranjena iz kataloga

## Stanja izposoje in prehodi

\`\`\`
zahtevana ──odobritev (skrbnik)──▶ odobrena ──izdaja (skrbnik)──▶ izdana ──vrnitev (skrbnik)──▶ vrnjena
    │                                  │
    ├─zavrnitev z razlogom (skrbnik)─▶ zavrnjena
    └─preklic (član)─▶ preklicana ◀─preklic (član ali skrbnik)─┘
\`\`\`

- **Zamuda** ni stanje: izposoja je zamujena, če je \`izdana\` in je \`termin_do\` že mimo.
- **Poškodba** ni stanje: ocena ob vrnitvi je slabša od ocene ob izdaji
  (\`brez_poskodb\` < \`manjse_poskodbe\` < \`poskodovano\`).
`;

export const PRAVILA_IZPOSOJE = `# Poslovna pravila SposodimSI

## Kaj sme agent
Agent je prijavljen z ločenim računom z vlogo **clan** (najmanjše pravice). Sme:
iskati opremo, oddati zahtevek, pregledati svoje izposoje in preklicati svoj zahtevek
v stanju \`zahtevana\` ali \`odobrena\`. Ne more odobriti, izdati ali vrniti opreme – to dela skrbnik.

## Termini
- Termin je zaseden, če se prekriva z izposojo v stanju \`odobrena\` ali \`izdana\` iste opreme.
  Zahtevki v stanju \`zahtevana\` termina ne zasedajo (več članov lahko zaprosi za isti termin,
  skrbnik odobri enega).
- Izdana oprema je zasedena, dokler ni vrnjena, tudi po izteku termina.
- \`od\` ne sme biti v preteklosti, \`do\` mora biti za \`od\`. Časi so v obliki ISO 8601 s časovnim pasom.
- Namen zahtevka ima vsaj 5 znakov.

## Kode napak API-ja (oblika: { napaka: { koda, sporocilo } })
| HTTP | Koda | Pomen in kaj narediti |
|---|---|---|
| 400 | NEVELJAVEN_VNOS | napačni podatki – popravi vnos po sporočilu |
| 401 | NI_PRIJAVE | seja je potekla – strežnik se sam ponovno prijavi |
| 403 | NI_DOVOLJENJA | dejanje ni dovoljeno vlogi clan ali izposoja ni agentova |
| 404 | NI_NAJDENO | oprema ali izposoja ne obstaja |
| 409 | TERMIN_ZASEDEN | termin se prekriva z odobreno izposojo – predlagaj drug termin ali drugo opremo |
| 409 | OPREMA_NI_IZPOSODLJIVA | oprema je v popravilu, izgubljena ali arhivirana |
| 409 | NEDOVOLJEN_PREHOD | izposoja ni v stanju, ki dovoli to dejanje (npr. preklic izdane) |
`;
