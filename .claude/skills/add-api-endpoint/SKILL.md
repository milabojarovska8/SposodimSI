---
name: add-api-endpoint
description: Use when adding or changing a REST endpoint in the SposodimSI backend (a new route under /api, a new state transition of a loan, a new action for clan/skrbnik/admin). Covers route, validation, service with transaction, error codes, tests and the frontend call.
---

# Adding a REST API endpoint

Follow these steps in order. File and function names are in Slovene (see AGENTS.md).

## 1. Read first

- The user story and its acceptance criteria in `docs/05-uporabniske-zgodbe.md`
  (or `docs/specs/NNN-*/spec.md` if it exists). Every criterion must become a test.
- `docs/adr/0009-REST-S-HTTP-in-enotni-format.md` for URL, HTTP method and error format.
- The existing router (`backend/src/routes/<resource>.js`) and service for the same resource.

## 2. Design the endpoint

- Actions on one object are `POST /api/<resource>/:id/<action-noun>`, e.g.
  `/api/izposoje/:id/odobritev`, `/api/izposoje/:id/preklic`. Reading is `GET`.
- Changing a single field is an action too: `POST /api/oprema/:id/status { status }`.
  **Never** add `PATCH` – ADR 0009 rejected a general update route because roles and allowed
  transitions could not be checked per route.
- Choose access: `zahtevajPrijavo` (any logged-in user) or `SKRBNIK` = `zahtevajVlogo('skrbnik', 'admin')`.
  Rules that depend on *who owns the object* belong in the service, not in middleware.
- List the error codes you will return (see `templates/error-codes.md`).

## 3. Service (`backend/src/services/<resource>.js`)

- Export an async function with a Slovene verb name (`preklici`, `odobri`).
- A state change runs in `vTransakciji(async (odjemalec) => { … })` and first locks the row
  with `SELECT … FOR UPDATE` (reuse `zakleniIzposojo` when it fits).
- Throw `new ApiNapaka(status, 'KODA', 'Sporočilo')` for every rule violation.
- Return only the columns the client needs (`RETURNING id, status, …`).

## 4. Route (`backend/src/routes/<resource>.js`)

Use `templates/route.js` as a pattern: access middleware → `preveriId` / `body(...)`
validators → `preveriVnos` → handler that calls the service with `matchedData(req)` and
`req.session.uporabnik`. No SQL in routes.

## 5. Tests

Use the `write-backend-test` skill. Minimum: the happy path, every error code from step 2,
and the effect on other rules (e.g. the slot is free again after cancelling).

## 6. Frontend (if the story has UI)

- Call it through `api()` from `frontend/src/api.js`:
  `await api(\`/izposoje/${id}/preklic\`, { method: 'POST' })`.
- Show `e.message` from the caught error in `<div class="alert theme-danger">`; show success in
  `<div class="alert theme-success">`, then reload the list.
- Put reusable logic (e.g. "which states allow this button") in `frontend/src/oblika.js` and test it with Vitest.

## 7. Check

`npm run lint` and `npm test` in `backend/` (and `frontend/` + `npm run build` if touched).
Update the user story status and README API list if they mention endpoints.
