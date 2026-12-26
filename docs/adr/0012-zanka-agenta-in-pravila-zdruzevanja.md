# Zanka agenta s Pullfrog in pravila združevanja v obveznem statusu

- Status: predlagano

## Kontekst in problem

Issue-je želimo reševati v zanki: človek na issue napiše `@pullfrog`, agent pripravi rešitev in odpre PR,
ločen pregledovalec PR pregleda, agent napake popravi, PR pa se združi v `main`. Odločiti se moramo,
(1) kateri agent piše kodo in kdo jo pregleda, (2) kako omejimo število popravkov in (3) kje so zapisana
pravila, kdaj se PR združi samodejno in kdaj mora zadnjo različico potrditi človek (size:large, Feature,
needs-human, občutljive datoteke). GitHubova pravila repozitorija (ruleset) znajo zahtevati odobritev
le za **vse** PR-je enako, ne glede na oznake issue-ja.

## Obravnavane alternative

* Pullfrog za kodo, Copilot code review za pregled, pravila v lastnem obveznem statusu (`pravila-zdruzevanja`)
* Pullfrog za kodo, ločen pregled Pullfrog (vloga pregledovalca, drug model), pravila v lastnem obveznem statusu
* Pullfrog za kodo in pregled, pravila v Pullfrogovem samodejnem združevanju
* Ruleset z obvezno 1 odobritvijo za vse PR-je, brez samodejne združitve

## Sprejeta odločitev

Izbrana alternativa: "Pullfrog za kodo, ločen pregled Pullfrog (vloga pregledovalca, drug model), pravila v
lastnem obveznem statusu", ker za Copilot code review potrebujemo plačljiv paket Copilot, pregled Pullfrog pa
teče v ločenem zagonu z vlogo pregledovalca, svojimi navodili in drugim modelom, zato avtor ne ocenjuje svojega
dela v istem kontekstu. Pravila so zapisana v kodi z enotskimi testi (`.github/scripts/pravila-zdruzevanja.cjs`)
in jih lahko kadarkoli preberemo in spremenimo. Copilot bi lahko kasneje dodali brez spremembe pravil (skripta
upošteva tudi pregled Copilot brez komentarjev).

- **Pullfrog** (GitHub App + `.github/workflows/pullfrog.yml`) poganja Claude Code v GitHub Actions z
  naročnino Claude (brez API ključa v repozitoriju). Način dela glede na tip in velikost je v `AGENTS.md`,
  razdelek "Working on a GitHub issue". Pullfrog sam popravlja svoje PR-je ob padlem CI in ob pregledu.
- **Ločen pregled Pullfrog** samodejno pregleda vsak PR agenta in vsak nov push (konzola: Review PRs, review
  Pullfrog-authored PRs, re-review, approval check). Navodila za vlogo pregledovalca so v `AGENTS.md`
  (razdelek "When you are the reviewer") in v polju za navodila pregleda v konzoli. Odločitev objavi kot
  preverjanje `pullfrog-approval` (success = brez odprtih ugotovitev), ki ga beremo v pravilih.
- **Omejitev popravkov**: `zanka-popravkov.yml` po vsakem pushu, pregledu in CI prešteje commite po odprtju PR-ja;
  po 3 neuspešnih poskusih doda `needs-human`, agent pa po `AGENTS.md` na takem PR-ju ne dela več.
- **Pravila združevanja**: `pravila-zdruzevanja.yml` (prek `pull_request_target`, torej vedno različica iz `main`)
  zapiše status `pravila-zdruzevanja`. Ruleset ga zahteva skupaj s testi, zato se PR brez zelenega statusa ne
  more združiti. Samodejna pot: Bug/Task + size:small + brez občutljivih datotek + brez needs-human +
  brez ugotovitev pregledovalca (`pullfrog-approval` = success) na zadnjem commitu. Sicer status čaka na odobritev človeka s pravico pisanja na **zadnjem** commitu.
- **Merge Queue** združuje PR-je enega za drugim; CI teče tudi ob dogodku `merge_group`, da se testira koda,
  kot bo v `main` po združitvi.

### Posledice

* Pozitivno, ker se majhni popravki združijo brez človeka, večje spremembe pa nikoli brez njegove potrditve zadnje različice.
* Pozitivno, ker so pravila testirana in vidna v komentarju na vsakem PR-ju (odločitev in razlogi).
* Pozitivno, ker omejitev popravkov prepreči neskončno zanko in porabo žetonov.
* Negativno, ker Merge Queue in tipi issue-jev delujejo le v repozitoriju organizacije, zato je bil repozitorij prenesen v organizacijo (spremeni se pot slike v GHCR).
* Negativno, ker pregledovalec uporablja isto orodje (Pullfrog) kot avtor; neodvisnost zagotavljata le ločen zagon z vlogo pregledovalca in drug model. Če pregleda ni, PR čaka in ga mora potrditi človek.
* Negativno, ker GITHUB_TOKEN ne sproži novih workflowov – za samodejno združitev je potreben `ZANKA_TOKEN` (fine-grained, samo ta repozitorij).
