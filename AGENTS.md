# AGENTS.md – SposodimSI

Instructions for coding agents (Claude Code, Codex, OpenCode …) working on this repository.
SposodimSI is a web app for borrowing equipment in a student club: members search the
catalogue and request a loan, the equipment manager (skrbnik) approves, issues and takes
back equipment and records its condition.

## Commands

Run everything from the folder shown. The database must be running before backend tests.

| What | Command |
|---|---|
| Start database (PostgreSQL 18, port 5433) | `docker compose up -d` (repo root) |
| Backend install | `cd backend && npm install` (first time also `cp .env.example .env`) |
| Backend start (dev, port 3000) | `cd backend && npm run dev` |
| Backend lint | `cd backend && npm run lint` |
| Backend tests | `cd backend && npm test` |
| Frontend install | `cd frontend && npm install` |
| Frontend start (dev, port 5173, proxies `/api`) | `cd frontend && npm run dev` |
| Frontend lint | `cd frontend && npm run lint` |
| Frontend tests | `cd frontend && npm test` |
| Frontend build | `cd frontend && npm run build` |
| MCP server install / lint / tests | `cd mcp-server && npm install && npm run lint && npm test` |
| Create the agent's user account | `cd backend && npm run ustvari-agenta` (needs `SPOSODIMSI_AGENT_*` env vars) |
| E2E tests (Playwright, DB running) | `cd frontend && npm run build`, then `cd e2e && npm install && npx playwright install chromium && npm test` |

If almost all backend tests fail with `ECONNREFUSED` or "relation does not exist", the
database is not running or empty: run `docker compose up -d` (a fresh volume loads `backend/db/*.sql`).
This is not a bug in the code – do not change code or tests because of it.

## Project structure

```
backend/                 Express 5 REST API (ES modules, plain SQL with pg, no ORM)
  src/app.js             middleware, routes under /api, serves built frontend in production
  src/routes/*.js        HTTP layer: validation (express-validator) + calling a service
  src/services/*.js      business rules and SQL; state changes run in vTransakciji()
  src/middleware/        zahtevajPrijavo, zahtevajVlogo(...) and preveriVnos
  src/napake.js          ApiNapaka(status, koda, sporocilo) and the shared error handler
  db/01-schema.sql       tables and enums; 02-seed.sql test data; 03-*.sql trigger
  test/*.test.js         node:test tests against the real database; helpers in test/pomocnik.js
frontend/                Vue 3 + Vite + Bootstrap, no state library
  src/views/*View.vue    one view per page; routes in src/router.js
  src/api.js             api(pot, moznosti) – the only place that calls fetch
  src/oblika.js          shared formatting helpers and labels (STANJA, OCENE)
  tests/*.test.js        Vitest unit tests
docs/                    concept, requirements, data model, user stories, ADRs
docs/specs/NNN-<name>/   spec.md, plan.md, tasks.md for features built with an agent
mcp-server/              our own MCP server: tools + resources that call the backend REST API
e2e/tests/               Playwright E2E tests of the main user flows (helpers + test data notes in pomocnik.js)
eslint-pravila-agentov.mjs  shared ESLint rules (agent shortcuts, complexity) imported by every eslint.config.js
.github/workflows/       ci-cd.yml (lint, build, test, mcp-server, e2e, megalinter, deploy), agent-scan.yml
```

## Documentation – read before you change things

- `docs/05-uporabniske-zgodbe.md` – user stories US-01…US-14 with acceptance criteria.
  Read the story you are implementing first; acceptance criteria are the definition of done.
- `docs/03-podatkovni-model.md` – tables, loan states and allowed transitions.
- `docs/adr/` – architecture decisions. Read before adding a library, changing auth, the API
  format or the database access. Do not contradict an ADR; propose a new one instead (skill `write-adr`).
- `docs/adr/0008-poslovna-pravila.md` and `0009-REST-S-HTTP-in-enotni-format.md` – business
  rules and the REST/error format every endpoint must follow.
- `docs/specs/` – specification, plan and task list of features developed with an agent.

## Conventions

- Language: identifiers, comments, UI texts and commit bodies are in **Slovene** without
  diacritics in identifiers (`preklici`, `izposoja`, `zahtevek`). Keep this style.
- Backend: ES modules, semicolons, single quotes, 2 spaces. Frontend: no semicolons.
- Routes only validate and call a service. SQL and rules live in `src/services/`.
  Changing one field (e.g. a status) is also its own `POST /:id/<noun>` route, never `PATCH` (ADR 0009).
- Errors: `throw new ApiNapaka(status, 'KODA_NAPAKE', 'Sporočilo za uporabnika')`.
  JSON shape `{ napaka: { koda, sporocilo } }`. Use 400 validation, 401 no login,
  403 no permission, 404 not found, 409 conflict / forbidden state transition.
- Every state change locks the row (`SELECT … FOR UPDATE`) inside `vTransakciji`.
- Loan states: `zahtevana → odobrena → izdana → vrnjena`, plus `zavrnjena` and `preklicana`.
  Only `odobrena` and `izdana` block the equipment slot (`preveriPrekrivanje`), and this is
  checked already when a request is **submitted** (`oddajZahtevek`), not only on approval.
- Equipment status: only `na_voljo` can be requested, approved or issued; returning ignores the
  status. `arhivirana` is never set through the API (`NASTAVLJIVI_STATUSI` in `services/oprema.js`).
- Who may do an action on a loan (owner vs. skrbnik/admin) is checked in the service.
  Check order: 404 → 403 (owner/role) → 409 (state), so users never learn the state of others' loans.
- Roles: `clan`, `skrbnik`, `admin` (`req.session.uporabnik.vloga`). Session auth, not JWT (ADR 0007).
- Tests: every new endpoint or rule gets a `node:test` test in `backend/test/`, every new
  frontend helper a Vitest test. Use `ustvariOpremo()` and `pocisti()` from `test/pomocnik.js`
  so tests clean up after themselves. Test users: 2 = skrbnik, 3 = clan, 4 = maja (clan).
- Seed equipment: GoPro (v_popravilu), ESP32 (izgubljena), Zoom H5 (arhivirana), Multimeter and
  Raspberry Pi (issued = busy until returned) can't be booked – don't use them in tests that request equipment.
- Git: branch per change (`feat/…`, `fix/…`, `docs/…`, `chore/…`), conventional commits
  (`feat: …`, `test: …`), merge to `main` only through a pull request with a green pipeline.

## Before you finish a change

1. Run lint **and** tests for every part you touched (`npm run lint`, `npm test`; frontend also `npm run build`).
2. Fix all errors yourself; do not disable lint rules or skip/delete tests to make them pass.
   The PR pipeline also runs E2E tests and MegaLinter (ESLint, jscpd ≤ 3 % duplication, Semgrep,
   Trivy); empty `catch`, `throw new Error('Not implemented')` and `test.only`/`test.skip` fail it.
3. Update docs if behaviour changed (user story status, ADR, README).
4. Summarise what you changed and which commands you ran.

## Do not change without explicit confirmation from the user

- `.github/workflows/**` – CI/CD pipeline and deploy.
- `backend/db/*.sql` – schema, seed and triggers (production DB is created from them).
- `deploy/`, `compose.yml`, `.claude/settings.json`, `.mcp.json` – environment and agent config.
- `.env`, any secrets or keys – never read, print or commit them. Use `.env.example` for variable names.
- Existing ADRs in `docs/adr/` – add a new ADR instead of rewriting an accepted one.

## Security restrictions (enforced in `.claude/settings.json`)

- Reading `.env` files, `*.pem` and `*.key` files is denied.
- `rm -rf`, `git push --force` / `-f`, `git reset --hard` and `docker compose down -v` are denied;
  a PreToolUse hook (`.claude/hooks/guard-bash.mjs`) also blocks other spellings of them.
- Editing workflows, SQL files, deploy config and agent config asks the user first; `git push` asks too.
- After every edit a PostToolUse hook (`.claude/hooks/lint-changed.mjs`) runs ESLint `--fix`
  on the changed file and reports remaining errors back to the agent.

## Skills (`.claude/skills/`)

- `add-api-endpoint` – adding a REST endpoint (route + service + error codes + test).
- `write-backend-test` – writing a backend test by our conventions.
- `write-adr` – recording an architecture decision.
- `check-spec-compliance` – reviewing a PR/commit against specs and ADRs; report in `docs/pregledi/`.

## MCP (`.mcp.json`)

- `github` – official GitHub MCP server (issues, pull requests, CI runs of this repository).
  Use it to read the issue/user story you work on and to check the pipeline status of a PR.
  The token comes from the environment variable `GITHUB_MCP_TOKEN` (fine-grained token limited
  to this repository). Never write a token into `.mcp.json` or any other file.
- `sposodimsi` – our own MCP server (`mcp-server/`, see its README). Lets the agent *use* the app as a
  member: `iskanje_opreme`, `seznam_kategorij`, `moje_izposoje`, `oddaj_zahtevek`, `preklici_izposojo`,
  resources `sposodimsi://podatkovni-model`, `sposodimsi://pravila-izposoje`. Needs the backend running and
  `SPOSODIMSI_AGENT_EMAIL` / `SPOSODIMSI_AGENT_GESLO` set in the environment (never in a file).
  When you change an API route the server calls, update `mcp-server/src/streznik.js` and its tests.
