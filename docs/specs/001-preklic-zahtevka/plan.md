# Plan 001 – Cancelling a loan request (US-08)

Technical plan prepared by the agent from `spec.md`, reviewed by the developer.
Skills used: `add-api-endpoint` (structure of the endpoint) and `write-backend-test` (tests).

## Approach

Add one state transition to the existing loan workflow, exactly like `odobri` and `zavrni`:
a service function with the rules, a thin route, tests against the real database and two
buttons in the frontend. No new tables, columns, migrations or libraries – `preklicana`
already exists in the enum `status_izposoje`, so no ADR is needed.

## Backend

### Service – `backend/src/services/izposoje.js`

New exported function `preklici(id, uporabnik)`:

1. Run in `vTransakciji`, lock the row with `SELECT * FROM izposoja WHERE id = $1 FOR UPDATE`
   (same as `zakleniIzposojo`, but the allowed state depends on the user, so a separate
   check is used instead of `zakleniIzposojo(…, pricakovanoStanje)`).
2. Not found → `404 NI_NAJDENO`.
3. Decide allowed states:
   - own loan (`clan_id === uporabnik.id`) → `['zahtevana', 'odobrena']`
   - someone else's loan and role `skrbnik`/`admin` → `['odobrena']`
   - otherwise → `403 NI_DOVOLJENJA`
4. Manager + someone else's loan in `zahtevana` → `403 NI_DOVOLJENJA` with a message that a
   pending request is rejected, not cancelled.
5. State not in allowed list → `409 NEDOVOLJEN_PREHOD` (same message style as `zakleniIzposojo`).
6. `UPDATE izposoja SET status = 'preklicana' WHERE id = $1 RETURNING id, status`.

Order of checks: existence → ownership/role → state, so a member never learns the state of
someone else's loan.

The overlap check needs no change: `preveriPrekrivanje` only counts `odobrena` and `izdana`.

### Route – `backend/src/routes/izposoje.js`

`POST /:id/preklic` with `zahtevajPrijavo`, `preveriId`, `preveriVnos`; the handler calls
`preklici(id, req.session.uporabnik)` and returns JSON. Placed after `/:id/zavrnitev`.

### Tests – `backend/test/preklic.test.js` (skill `write-backend-test`)

One test per acceptance criterion and error code:

- member cancels own `zahtevana` → `preklicana`
- member cancels own `odobrena` → `preklicana`, then an overlapping request of another member
  can be approved (slot is free – criterion 2)
- own `izdana` → `409 NEDOVOLJEN_PREHOD` (criterion 1)
- already `preklicana` → `409`
- member cancels another member's request → `403` (criterion 3)
- manager cancels another member's `odobrena` → `preklicana` (criterion 3)
- manager cancels another member's `zahtevana` → `403`
- non-existing id → `404`
- cancelled loan is listed in *Moje izposoje* with state `preklicana`

## Frontend

- `frontend/src/oblika.js`: `lahkoPreklice(izposoja)` – `true` for `zahtevana`/`odobrena`.
  Shared rule for the button, tested in `frontend/tests/oblika.test.js`.
- `MojeIzposojeView.vue`: new last column with a **Prekliči** button (only when
  `lahkoPreklice`), `confirm()` before the call, success/error alert, reload the list.
- `ZahtevkiView.vue`: **Prekliči** button next to **Izdaj** in the *Odobreni* tab, with confirm.

## Documentation

- `docs/05-uporabniske-zgodbe.md`: add a *Stanje* line to US-08 that points to this spec
  (the overview table only has an MVP column, so it stays unchanged).
- `docs/07-pregled-projekta.md` is a snapshot from Task 5 and is not changed.

## Risks

- Two simultaneous actions on the same loan (e.g. manager issues while member cancels):
  solved by `FOR UPDATE` – the second transaction waits and then sees the new state → `409`.
- `confirm()` is a browser dialog; acceptable for this project (no modal component exists).

## Review notes (developer)

- Agreed that the manager rejects instead of cancelling pending requests (matches the
  state diagram in `docs/03-podatkovni-model.md`).
- Agreed to check ownership before state (no information leak through `409`).
