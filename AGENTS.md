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
.github/workflows/       ci-cd.yml (lint, build, test, mcp-server, e2e, megalinter, deploy), agent-scan.yml,
                         pullfrog.yml (agent), pravila-zdruzevanja.yml + zanka-popravkov.yml (merge rules, fix limit)
.github/scripts/         logic of the workflows above, tested with `node --test .github/scripts/test/*.test.cjs`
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

## Working on a GitHub issue (Pullfrog loop)

When you are started from an issue (someone wrote `@pullfrog` on it), or you fix your own PR
after CI or a review, follow these rules. **First read the issue's type and labels** (`get_issue`).

### 1. Decide the approach from type + size

| Issue | What you do before coding | What you check after the change |
|---|---|---|
| **Bug**, `size:small` | Reproduce or locate the cause. Change as little as possible, only the files the bug needs. | A test that fails without the fix, lint + tests of the touched part. |
| **Task**, `size:small` | Do only what the issue asks, no refactoring around it. | Lint + tests of the touched part. |
| **Bug/Task**, `size:large` | Write a short plan **as a comment on the issue**: cause/goal, files you will change, risks, **list of checks** you will run after the change. Then implement step by step. | Every check from your plan, plus all tests of the touched parts. |
| **Feature**, `size:small` | Create `docs/specs/NNN-<name>/spec.md` (goal, acceptance criteria) and a short `tasks.md`. | Each acceptance criterion is covered by a test. |
| **Feature**, `size:large` | Create `docs/specs/NNN-<name>/` with `spec.md` (user story, acceptance criteria, API, edge cases), `plan.md` (backend/frontend/DB changes, ADRs that apply, test plan) and `tasks.md` (checklist T1…Tn). Commit the spec first, then implement task by task and tick them off. | Every acceptance criterion has a backend and/or frontend test; E2E if a main flow changed; docs updated (user story status). |

- `NNN` = next free number in `docs/specs/` (001, 002 … already exist). Follow the existing specs as examples.
- If the issue has **no type or no size label**, or both `size:small` and `size:large`, do not guess:
  comment on the issue asking for it and stop.
- If the issue asks for something that needs a file from "Do not change without explicit
  confirmation" below, do the rest, explain it in the PR and add the label `needs-human` to the PR.

### 2. Open the pull request

- Branch `fix/<issue-number>-<short-name>` for Bug, `feat/…` for Feature, `chore/…` for Task.
- The PR body **must** contain `Closes #<issue-number>` (the merge rules read the issue from it),
  then sections: **Type and size**, **What changed**, **How it was checked** (commands you ran and the result),
  and for large changes a link to the plan comment or spec.
- Never merge, approve or enable auto-merge yourself. Merging is decided by the merge rules
  (`.github/workflows/pravila-zdruzevanja.yml`): small Bug/Task with a clean review merge
  automatically, everything else waits for a human.

### 3. Fixing after CI or review – at most 3 attempts

- The reviewer is a separate Pullfrog review run (reviewer role, different model; its verdict is the
  `pullfrog-approval` check). Fix only findings that are real; if you disagree, reply to the comment
  with the reason instead of changing code.
- **One fix attempt = one commit** with the message `fix(review): …` or `fix(ci): …`, pushed after the PR was opened.
- Before you start a fix, count the commits pushed after the PR was opened. If there are already **3**,
  do not change anything: add the label `needs-human` to the PR and comment what is still wrong.
  The workflow `zanka-popravkov.yml` also adds the label automatically.
- If the PR **or** the issue has the label `needs-human`, do no more work on it. A human takes over.
- Never make a test pass by deleting/skipping it, loosening an assertion or disabling a lint rule.

### 4. When you are the reviewer (Pullfrog review run)

You review a PR you did **not** write in this run. Judge it as a strict but fair reviewer:
your verdict decides whether a small Bug/Task merges automatically. Mark as blocking (P0/P1) only real problems:

1. The PR does not solve the linked issue (`Closes #N`) or changes unrelated things.
2. It breaks a rule from *Conventions* above (route/service split, no `PATCH`, `ApiNapaka` format,
   404 → 403 → 409 order, `FOR UPDATE` in `vTransakciji`, role checks with `zahtevajVlogo`).
3. Security: SQL without parameters, missing role check, secrets in code, reading `.env`.
4. Missing or weakened tests: new endpoint/rule without a `node:test` test, new frontend helper without
   a Vitest test, deleted/skipped tests or loosened assertions.
5. For a Feature: missing `docs/specs/NNN-…/` or code that does not meet its acceptance criteria.

Do not block on formatting (ESLint handles it), Slovene names without diacritics (our convention) or
"could also be done differently" suggestions; put those in the non-blocking list.

### 5. Environment in GitHub Actions

The runner has Docker: start the database with `docker compose up -d` in the repo root and wait
until `docker compose exec db pg_isready -U sposodimsi` succeeds, then `cd backend && cp .env.example .env && npm ci`
before backend tests. Use `npm ci` (not `npm install`) everywhere so lock files stay unchanged.

## Before you finish a change

1. Run lint **and** tests for every part you touched (`npm run lint`, `npm test`; frontend also `npm run build`).
2. Fix all errors yourself; do not disable lint rules or skip/delete tests to make them pass.
   The PR pipeline also runs E2E tests and MegaLinter (ESLint, jscpd ≤ 3 % duplication, Semgrep,
   Trivy); empty `catch`, `throw new Error('Not implemented')` and `test.only`/`test.skip` fail it.
3. Update docs if behaviour changed (user story status, ADR, README).
4. Summarise what you changed and which commands you ran.

## Do not change without explicit confirmation from the user

- `.github/**` – CI/CD pipeline, deploy, merge rules and the agent loop (`pullfrog.yml`, `pravila-zdruzevanja.yml`).
- `AGENTS.md`, `CLAUDE.md`, `package.json` / `package-lock.json` (new dependencies), ESLint/MegaLinter/Semgrep/Trivy config.
  Changing any of these always requires a human approval before merge.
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
