# Compliance review – PR #7: feat: allow equipment managers to change equipment status (US-11)

- Reviewed: squash commit `60676e9` on `main` (PR #7), 13 changed files
- Specifications: `docs/specs/002-status-opreme/` (spec, plan, tasks), US-11 in `docs/05-uporabniske-zgodbe.md`, `docs/03-podatkovni-model.md`
- ADRs checked: 0001, 0003, 0004, 0005, 0007, 0008, 0009 (0010 and 0011 not touched)
- Date: 2026-12-26 · Reviewer: agent (skill `check-spec-compliance`)

## Summary

PR #7 adds `POST /api/oprema/:id/status`, the service `spremeniStatus`, a status card for the
manager on the equipment page, 9 backend tests and 2 frontend tests. The implementation matches
the specification (all 6 requirements, all 3 acceptance criteria, the API table) and the ADRs.
One **low** deviation was found (the manual check task is not ticked), and two points
**cannot be judged** because the documentation does not describe them.

## Deviations

| # | Place in code | Requirement / ADR | What is wrong | Proposed fix | Severity |
|---|---|---|---|---|---|
| 1 | `docs/specs/002-status-opreme/tasks.md:10` | spec flow (`tasks.md` = state of the work), AGENTS.md *Before you finish a change* point 3 | T8 *Manual check* is still `[ ]` although the PR is merged, so the task list does not show whether the manual check was done. | After doing the check (as skrbnik put equipment in repair, as clan confirm it is not in "Samo prosto" and a request is refused), tick T8; or note in `tasks.md` that it is covered by the E2E test `05-status-opreme.spec.js`. | low |

## Cannot judge

| # | Topic | Why | What to add to the documentation |
|---|---|---|---|
| 1 | Allowed transitions of equipment status (e.g. may *izgubljena* go straight back to *na_voljo*?) | `docs/03-podatkovni-model.md` lists the four values of `oprema.status`, but – unlike loans – has no transition rules. The spec allows any change between the three values, the data model neither confirms nor forbids it. | A short "Prehodi statusa opreme" section in `docs/03-podatkovni-model.md` (who may change it, which transitions are allowed, that `arhivirana` is final). |
| 2 | Approved loans of equipment that goes to repair | The spec puts automatic cancelling *out of scope* and says the manager cancels them manually (US-08), but no user story or spec says whether the manager should be **warned** when such loans exist. The code does not warn. | Decide in the user story/spec whether a warning is required (e.g. "Oprema ima 2 odobreni izposoji") and add it as an acceptance criterion or as explicitly out of scope. |

## Checked and compliant

- **Requirement 1 / AC 1** – manager/admin can set `na_voljo`, `v_popravilu`, `izgubljena`: `backend/src/routes/oprema.js:61-71` (`zahtevajVlogo('skrbnik', 'admin')`), test `status-opreme.test.js:18`.
- **Requirement 2** – `arhivirana` cannot be set or changed: `backend/src/services/oprema.js:67-68` (400) and `:76-77` (409), tests `:65`, `:70`.
- **Requirement 3** – member cannot change status (403): HTTP test `status-opreme.test.js:79`.
- **Requirement 4 / AC 2** – not in "Samo prosto" and request refused with `409 OPREMA_NI_IZPOSODLJIVA`: tests `:33`, `:44` (rules already existed in `katalog` and `oddajZahtevek`).
- **Requirement 5 / AC 3** – issued loans unchanged, return works: test `:53`.
- **Requirement 6** – manager sees the card with a select and *Shrani status*, member only the notice: `frontend/src/views/OpremaView.vue:100`, `:103-113`.
- **API table** – path, roles, `200 { id, naziv, status }`, 401/403/400/404/409 with the listed codes: route + service + tests.
- **Out of scope** respected – no archiving, no automatic cancelling, no status history.
- **ADR 0008** – rule in the service, `vTransakciji` + `SELECT … FOR UPDATE` (`services/oprema.js:70-71`); route only validates and calls.
- **ADR 0009** – own route `POST /:id/status`, **no `PATCH`**; errors via `ApiNapaka` in the `{ napaka: { koda, sporocilo } }` format.
- **ADR 0005** – SQL with parameters `$1`, `$2` only (`services/oprema.js:71`, `:80`).
- **ADR 0001 / 0003 / 0007** – frontend calls the API only through `api()` with a relative path; session-based roles (`req.session.uporabnik` via `zahtevajVlogo`).
- **Documentation** – US-11 has a *Stanje* line; `AGENTS.md` and two skills updated with lessons learned; README does not list endpoints, so no change needed.
