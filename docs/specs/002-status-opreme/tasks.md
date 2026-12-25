# Tasks 002 – Marking equipment as not lendable (US-11)

- [x] **T1 – Tests first** – `backend/test/status-opreme.test.js` (skill `write-backend-test`); fail, because `spremeniStatus` does not exist.
- [x] **T2 – Service** – `spremeniStatus` and `NASTAVLJIVI_STATUSI` in `backend/src/services/oprema.js`. Backend tests green.
- [x] **T3 – Route** – `POST /api/oprema/:id/status` for `skrbnik`/`admin` (skill `add-api-endpoint`). Lint.
- [x] **T4 – Frontend helpers** – `STATUSI_OPREME`, `NASTAVLJIVI_STATUSI` in `oblika.js` + Vitest tests.
- [x] **T5 – UI** – status card for the manager in `OpremaView.vue`.
- [x] **T6 – Checks** – lint, tests and build in `backend/` and `frontend/`.
- [x] **T7 – Docs** – US-11 status line, lessons learned in `AGENTS.md` and the `add-api-endpoint` skill.
- [ ] **T8 – Manual check** (developer) – as `skrbnik@sposodimsi.si` put a camera in repair; as `clan@sposodimsi.si` check it is not in "Samo prosto" and a request is refused.
