# Plan 002 – Marking equipment as not lendable (US-11)

Technical plan prepared by the agent from `spec.md`, reviewed by the developer.
Skills used: `add-api-endpoint` and `write-backend-test`.

## Approach

Only the "change status" action is new. Everything that reacts to the status already exists, so
the tests mainly prove that the existing rules work together with the new action. No migration,
no new library, no ADR (follows ADR 0008 and 0009).

## Backend

### Service – `backend/src/services/oprema.js`

New constant `NASTAVLJIVI_STATUSI = ['na_voljo', 'v_popravilu', 'izgubljena']` and function
`spremeniStatus(id, status)`:

1. Run in `vTransakciji`, lock the row: `SELECT id, status FROM oprema WHERE id = $1 FOR UPDATE`.
2. Not found → `404 NI_NAJDENO`.
3. Current status `arhivirana` → `409 NEDOVOLJEN_PREHOD`.
4. `UPDATE oprema SET status = $2 WHERE id = $1 RETURNING id, naziv, status`.

Setting the same status again simply returns the row (idempotent, no error).
The value check (`isIn`) is done in the route; the service checks it again with
`NASTAVLJIVI_STATUSI`, so `arhivirana` can never be set even if the service is called directly.

### Route – `backend/src/routes/oprema.js`

`POST /:id/status` with `zahtevajVlogo('skrbnik', 'admin')`, `param('id')`,
`body('status').isIn(NASTAVLJIVI_STATUSI)`, `preveriVnos`. Not `PATCH`, because of ADR 0009.

### Tests – `backend/test/status-opreme.test.js`

- manager sets `v_popravilu`, then `izgubljena`, then back to `na_voljo`
- equipment in repair is not in `katalog({ samoProsto: true, od, do })`, but is listed without the filter
- a request for equipment in repair → `409 OPREMA_NI_IZPOSODLJIVA`; after `na_voljo` it works again
- issued loan, equipment goes to repair → loan stays `izdana`, return works, status of loan `vrnjena`
- archived equipment → `409 NEDOVOLJEN_PREHOD`
- `arhivirana` passed directly to the service → `400 NEVELJAVEN_VNOS`
- missing id → `404`
- route access: member → `403`, manager passes (middleware tested with a fake session, as in `avtentikacija.test.js`)

## Frontend

- `frontend/src/oblika.js`: `STATUSI_OPREME` (labels for all four values) and
  `NASTAVLJIVI_STATUSI` (the three that can be chosen) + Vitest tests.
- `OpremaView.vue`: for `skrbnik`/`admin` a card "Status opreme" with a select of the three
  statuses, a **Shrani status** button, success/error alert; the page then shows the new status.
  The existing notice "Oprema trenutno ni izposodljiva" now also names the status.

## Risks

- Manager changes the status while a member is submitting a request: the service locks the
  equipment row and `oddajZahtevek` reads the status inside its own transaction, so one of them
  wins and the rule stays correct.
- Approved loans of equipment in repair can no longer be issued (`409`) – documented in the
  spec; the manager cancels them (US-08).

## Review notes (developer)

- Confirmed `POST /:id/status` instead of `PATCH /:id` (ADR 0009).
- Confirmed that approved loans are not cancelled automatically – less surprising for members, and
  US-08 already covers it.
