# SposodimSI

[![CI/CD](https://github.com/milabojarovska8/SposodimSI/actions/workflows/ci-cd.yml/badge.svg?branch=main)](https://github.com/milabojarovska8/SposodimSI/actions/workflows/ci-cd.yml)

**Nameščena aplikacija:** https://sposodimsi.onrender.com

Spletna aplikacija za upravljanje izposoje opreme v študentskih klubih, laboratorijih in društvih. Nadomešča Excelove tabele in neformalne dogovore: člani rezervirajo opremo za izbrani termin, skrbnik zahtevke odobri, opremo izda in prevzame ter zapiše njeno stanje, sistem pa preprečuje podvojene rezervacije in označuje zamude.

Uporabniške vloge: **član**, **skrbnik** in **administrator**.

## Tehnologije

| Področje | Tehnologija |
| --- | --- |
| Frontend | Vue 3, Vue Router, Vite, Bootstrap 6 (alpha) |
| Backend | Node.js, Express (REST API, JSON) |
| Podatkovna baza | PostgreSQL 18 (`pg`, brez ORM) |
| Avtentikacija | `express-session`, `bcrypt` |
| Zaščita in validacija | `express-validator` |
| QR kode | `qrcode`, `qr-scanner` |
| Razvoj in testiranje | Compose, `nodemon`, `dotenv`, `node:test` |

## Dokumentacija

- [01 – Zasnova ideje](docs/01-zasnova-ideje.md)
- [02 – Funkcionalnosti in obseg](docs/02-funkcionalnosti-in-obseg.md)
- [03 – Podatkovni model](docs/03-podatkovni-model.md)
- [04 – Arhitektura in tehnološki sklad](docs/04-arhitektura-in-tehnoloski-sklad.md)
- [05 – Uporabniške zgodbe](docs/05-uporabniske-zgodbe.md)
- [06 – Wireframes](docs/06-wireframes.md)
- [07 – Pregled projekta](docs/07-pregled-projekta.md)
- [Arhitekturne odločitve (ADR)](docs/adr/)

## Lokalni zagon

1. Baza: `docker compose up -d`
2. Backend:
   ```bash
   cd backend
   cp .env.example .env
   npm install
   npm run dev
   ```
   API teče na `http://localhost:3000`, preizkus: `http://localhost:3000/api/health`.
3. Frontend (v drugem terminalu):
   ```bash
   cd frontend
   npm install
   npm run dev
   ```
   Aplikacija teče na `http://localhost:5173`, zahteve na `/api` Vite posreduje backendu.
4. Testi backenda: `cd backend && npm test` (potrebuje zagnano bazo), testi frontenda: `cd frontend && npm test`.
5. Preverjanje sloga kode: `npm run lint` v mapi `backend` ali `frontend`.

Testni uporabniki (geslo `geslo123`): `admin@sposodimsi.si`, `skrbnik@sposodimsi.si`, `clan@sposodimsi.si`, `maja@sposodimsi.si`, `blokiran@sposodimsi.si` (vrne obvestilo, da je račun blokiran - testirano).

## CI/CD

Cevovod GitHub Actions (`.github/workflows/ci-cd.yml`) se zažene ob vsakem pull requestu v `main`, v Merge Queue (`merge_group`) in ob vsakem pushu v `main`. Ima te faze:

| Faza | Kaj naredi |
| --- | --- |
| **lint** | ESLint preveri slog in kakovost kode backenda in frontenda (`eslint.config.js` v obeh mapah). Ob napaki job pade. |
| **build** | Zgradi frontend (`vite build`), namesti produkcijske odvisnosti backenda in oboje sestavi v paket aplikacije. Odvisnosti npm so v predpomnilniku (`actions/setup-node` s `cache: npm`). Zgrajeni frontend (`frontend-dist`) in paket aplikacije (`app-package`) se shranita kot artefakta. |
| **test** | Zažene teste backenda (`node:test`) na pravi bazi PostgreSQL v storitvi GitHub Actions in teste frontenda (Vitest). Poročilo o pokritosti kode se shrani kot artefakt `coverage-report`. Če pade en sam test, pade cel cevovod. |
| **mcp-server** | ESLint in testi MCP strežnika (`mcp-server/`). |
| **e2e** | Ob pull requestu in v Merge Queue. 5 E2E testov Playwright (`e2e/tests/`) v brskalniku Chromium proti backendu, ki streže zgrajeni frontend. Ob neuspehu se videoposnetek naloži kot artefakt `e2e-videoposnetki`; povzetek s povezavo do videa se doda kot komentar k PR. |
| **megalinter** | Samo ob pull requestu (v Merge Queue se preskoči). [MegaLinter](https://megalinter.io) (`.mega-linter.yml`): ESLint za spremenjeno kodo (skupna pravila v `eslint-pravila-agentov.mjs`), jscpd za podvojeno kodo (prag 3 %, `.jscpd.json`), Semgrep z varnostnimi pravili in lastnimi pravili za bližnjice agentov (`.semgrep/`) ter Trivy za znane ranljivosti v odvisnostih in Dockerfile (`trivy.yaml`). Rezultate doda kot komentar k PR. |
| **deploy** | Samo ob pushu v `main` in samo, če so `lint`, `build`, `test` in `mcp-server` uspeli. Prenese paket iz joba `build` (aplikacije ne gradi znova), ga zapakira v Docker sliko, jo objavi v GitHub Container Registry in sproži namestitev na [Render](https://render.com). Uporablja okolje `production` s skrivnostjo `RENDER_DEPLOY_HOOK_URL`. |

V produkciji en strežnik Express streže API in zgrajeni frontend na istem naslovu (ADR 0003), zato frontend kliče API na `/api` (nastavljivo z okoljsko spremenljivko `VITE_API_URL` ob gradnji). Ob zagonu skripta `backend/src/init-db.js` v prazni bazi ustvari tabele in testne podatke.

Pull request v `main` je mogoče združiti šele, ko so obvezna preverjanja `lint`, `build`, `test`, `mcp-server`, `e2e`, `megalinter` in `pravila-zdruzevanja` uspešna (ruleset veje `main` z Merge Queue).

Ločen workflow `.github/workflows/agent-scan.yml` ob pull requestu, ki spremeni konfiguracijo agenta (`SKILL.md`, `.mcp.json`, `AGENTS.md` …), zažene **Snyk Agent Scan** brez zagona strežnikov MCP in rezultat doda kot komentar k PR. Potrebuje skrivnost `SNYK_TOKEN`.

E2E teste lokalno zaženeš (baza mora teči): `cd frontend && npm run build`, nato `cd e2e && npm install && npx playwright install chromium && npm test`.

## Agentno programiranje

Projekt je pripravljen za delo s kodirnim agentom **Claude Code** (model Claude Opus 5.5).
Agent v repozitoriju najde navodila, kontekst, ponovljive postopke, povratno zanko (lint, testi) in dostop do GitHuba prek MCP.

### Zagon

1. Namesti Claude Code (potrebuje Node.js 18+): `npm install -g @anthropic-ai/claude-code`
2. Zaženi bazo in namesti odvisnosti (glej *Lokalni zagon*), da agent lahko poganja teste.
3. Za MCP strežnik GitHub ustvari *fine-grained* žeton, omejen na ta repozitorij
   (Issues, Pull requests: read/write; Contents, Actions, Metadata: read), in ga nastavi samo v okolju:
   - PowerShell: `$env:GITHUB_MCP_TOKEN = "github_pat_..."`
   - bash: `export GITHUB_MCP_TOKEN=github_pat_...`
4. Za lasten MCP strežnik `sposodimsi` nastavi še `SPOSODIMSI_AGENT_EMAIL` in `SPOSODIMSI_AGENT_GESLO`,
   enkrat zaženi `cd backend && npm run ustvari-agenta` in `cd mcp-server && npm install` (podrobno v `mcp-server/README.md`).
5. V korenu repozitorija zaženi `claude`. Ob prvem zagonu potrdi uporabo `.mcp.json`,
   z ukazom `/mcp` preveri povezavo s strežnikom `github`, s `/skills` pa seznam veščin.

### Pregled datotek za agenta

| Datoteka / mapa | Namen |
|---|---|
| `AGENTS.md` | glavna navodila: ukazi, struktura, dokumentacija, konvencije, omejitve |
| `CLAUDE.md` | samo `@AGENTS.md`, da Claude Code prebere ista navodila |
| `.claude/settings.json` | dovoljeni, prepovedani in potrditveni ukazi ter kljuke (hooks) |
| `.claude/hooks/lint-changed.mjs` | po vsakem urejanju zažene ESLint `--fix` na spremenjeni datoteki |
| `.claude/hooks/guard-bash.mjs` | pred izvedbo blokira nevarne ukaze (`rm -rf`, `git push --force` …) |
| `.claude/skills/add-api-endpoint/` | veščina: dodajanje REST končne točke (z vzorcem in seznamom kod napak) |
| `.claude/skills/write-backend-test/` | veščina: pisanje testov backenda po naših konvencijah |
| `.claude/skills/write-adr/` | veščina: zapis arhitekturne odločitve |
| `.mcp.json` | MCP strežnika: GitHub (žeton iz `GITHUB_MCP_TOKEN`) in naš `sposodimsi` |
| `mcp-server/` | lasten MCP strežnik: agent prek njega uporablja aplikacijo (glej `mcp-server/README.md`) |
| `docs/05-uporabniske-zgodbe.md`, `docs/adr/` | uporabniške zgodbe in arhitekturne odločitve |
| `docs/specs/NNN-ime/` | specifikacija, plan in naloge funkcionalnosti, razvitih z agentom |
| `.github/workflows/pullfrog.yml` | workflow agenta Pullfrog (doda ga Pullfrog konzola) |

## Zanka agenta (Pullfrog)

Issue-je rešuje agent **Pullfrog** (Claude Code v GitHub Actions) v zanki issue → PR → pregled → popravki → združitev (ADR 0012).

1. Issue dobi tip (**Bug**, **Task**, **Feature**) in natanko eno oznako **`size:small`** ali **`size:large`** (oznake ustvari workflow *Nastavi oznake*).
2. Komentar `@pullfrog` na issue sproži agenta. Ta najprej prebere tip in velikost in se po `AGENTS.md` (razdelek *Working on a GitHub issue*) odloči: majhen Bug/Task = omejena sprememba in preverjanje; velik = najprej načrt in seznam preverjanj; Feature = `spec.md`, `plan.md`, `tasks.md` v obsegu, ki ustreza velikosti. Odpre PR s `Closes #N`.
3. PR samodejno pregleda **ločen pregled Pullfrog** (vloga pregledovalca, drug model, navodila v `AGENTS.md`, razdelek *When you are the reviewer*); odločitev objavi kot preverjanje `pullfrog-approval`. Ob padlem CI ali ugotovitvah pregleda agent PR popravi sam – **največ 3 poskusi** (`zanka-popravkov.yml`), nato dobi PR oznako **`needs-human`** in agent se ustavi.
4. Obvezni status **`pravila-zdruzevanja`** (`pravila-zdruzevanja.yml`, logika in testi v `.github/scripts/`) odloči:
   - **samodejno**: Bug/Task + `size:small`, pregled brez ugotovitev, brez `needs-human`, brez občutljivih datotek (`.github/`, nastavitve agenta, `deploy/`, `backend/db/`, odvisnosti …);
   - **človek**: `size:large`, Feature, `needs-human` ali občutljive datoteke → odobritev (Approve) človeka na **zadnjem** commitu.
5. Agentovi PR-ji imajo vklopljeno samodejno združitev; ko so testi in `pravila-zdruzevanja` zeleni, jih **Merge Queue** združi v `main`. Človek lahko kadarkoli poseže: izklopi samodejno združitev, doda `needs-human`, zahteva spremembe ali PR zapre.

Nastavitve: Pullfrog konzola (model, odziv na omembe, pregled lastnih PR-jev z drugim modelom in preverjanjem `pullfrog-approval`, popravljanje CI in pregledov na lastnih PR-jih), ruleset veje `main` (obvezni statusi, Merge Queue) in skrivnost `ZANKA_TOKEN` (fine-grained žeton samo za ta repozitorij: Contents, Pull requests, Commit statuses – Read and write), da združitev, ki jo vklopi workflow, sproži Merge Queue in deploy.

## Avtor
- BP