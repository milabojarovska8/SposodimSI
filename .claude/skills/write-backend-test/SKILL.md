---
name: write-backend-test
description: Use when writing or extending backend tests in SposodimSI (backend/test/*.test.js) – for a new endpoint, service function, business rule or bug fix. Explains our node:test conventions, test data helpers, users and how to run the tests.
---

# Writing a backend test

Backend tests use the built-in `node:test` runner against the **real PostgreSQL database**
(no mocks for SQL). Business rules live in services, so tests call service functions directly.

## Rules

1. One file per feature: `backend/test/<feature>.test.js` (Slovene name, e.g. `preklic.test.js`).
2. Start the file exactly like `templates/primer.test.js`: `import 'dotenv/config'` must be the
   first import, then `after(pocisti)` so created data is deleted and the pool is closed.
3. Create fresh equipment for every test with `await ustvariOpremo()` – never use seeded
   equipment, tests must not depend on each other or on the seed.
4. Dates: `cez(1)` = tomorrow at this time, `cez(2)` = in two days. Never hard-code dates.
5. Users from the seed: `2` = skrbnik, `3` = clan, `4` = maja (second clan), `1` = admin.
   When a service needs the user object, pass `{ id: 3, vloga: 'clan' }`.
6. Test names are Slovene sentences describing the behaviour and the expected HTTP status,
   e.g. `'član ne more preklicati tujega zahtevka (403)'`.
7. Errors: `await assert.rejects(promise, { status: 409, koda: 'NEDOVOLJEN_PREHOD' })`.
8. Cover each acceptance criterion with at least one test, plus every error code the
   function can throw, plus the side effect on other rules (e.g. overlap check).
9. Overlap: `oddajZahtevek` already rejects a request that overlaps an *approved* loan.
   To test a conflict on approval, submit both overlapping requests first, then approve one.
10. Race conditions: open two pool connections first, then run both actions with
   `Promise.allSettled` and assert that exactly one succeeded (see `test/odobritev.test.js`).
11. Access through the real route (401/403/400): start the app on a free port with
   `const streznik = app.listen(0)`, log in with `fetch('/api/auth/prijava')`, send the session
   cookie from `set-cookie` with the next request, and `streznik.close()` in `finally`
   (see `test/status-opreme.test.js`).
12. Middleware (`zahtevajPrijavo`, `zahtevajVlogo`) is tested without a DB with a fake
   `req.session` – see `test/avtentikacija.test.js`.

## Run

```bash
docker compose up -d          # once, from the repo root
cd backend
npm test                      # all tests
node --test test/preklic.test.js   # one file
npm run lint
```

If ~30 tests fail at once with connection errors, the database is not running – it is not your code.
Never skip, delete or weaken an existing test to make the suite pass.
