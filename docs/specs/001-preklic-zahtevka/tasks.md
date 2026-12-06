# Tasks 001 – Cancelling a loan request (US-08)

Split of `plan.md` into small steps. Each step ends with lint + tests green.

- [x] **T1 – Tests first** – `backend/test/preklic.test.js` with all cases from the plan
  (skill `write-backend-test`). Expected to fail: `preklici` does not exist yet.
- [x] **T2 – Service** – `preklici(id, uporabnik)` in `backend/src/services/izposoje.js`
  (transaction, `FOR UPDATE`, 404 → 403 → 409, update to `preklicana`). Backend tests green.
- [x] **T3 – Route** – `POST /api/izposoje/:id/preklic` in `backend/src/routes/izposoje.js`
  (skill `add-api-endpoint`). `npm run lint` in `backend/`.
- [x] **T4 – Frontend helper** – `lahkoPreklice` in `frontend/src/oblika.js` + Vitest tests.
- [x] **T5 – Member UI** – button *Prekliči* in `MojeIzposojeView.vue` with confirm, alerts and reload.
- [x] **T6 – Manager UI** – button *Prekliči* in the *Odobreni* tab of `ZahtevkiView.vue`.
- [x] **T7 – Checks** – `npm run lint`, `npm test` in `backend/` and `frontend/`, `npm run build` in `frontend/`.
- [x] **T8 – Docs** – mark US-08 in `docs/05-uporabniske-zgodbe.md`, update `AGENTS.md` with lessons learned.
- [ ] **T9 – Manual check** (developer) – log in as `clan@sposodimsi.si`, cancel a request;
  log in as `skrbnik@sposodimsi.si`, cancel an approved loan; open the PR, wait for green pipeline.
