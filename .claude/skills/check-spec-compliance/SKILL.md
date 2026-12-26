---
name: check-spec-compliance
description: Use when asked to review a pull request, a merged PR or a set of commits for compliance with the specifications (docs/specs, user stories) and architecture decisions (docs/adr) of SposodimSI – e.g. "check PR #7 against the spec and ADRs", "is this change compliant", or after a merge into main. Produces a short report with every deviation, its location, the violated requirement or ADR and a proposed fix. Read-only: does not change code.
---

# Spec and ADR compliance review

You review **changes**, not the whole project. You do **not** fix anything during the review –
you only report. The user decides what to fix.

## 1. Get the changes

Pick the first source that works:

- PR number given → GitHub MCP server (`github`): read the PR title, description and changed files
  with their patches.
- Commit or range given (or no MCP) → `git show --stat <commit>` / `git diff <base>..<head>` and
  `git show <commit> -- <file>` per file.
- Merged PR without MCP → find its commit with `git log --oneline --grep "#<number>"` on `main`.

List every changed file and group it: backend (routes, services, db), frontend, tests, docs, CI, agent config.

## 2. Find the requirements that apply

Read only what applies to the changed files:

| Source | When it applies |
|---|---|
| `docs/specs/NNN-*/spec.md`, `plan.md`, `tasks.md` | the PR adds or names this spec, or changes code it describes |
| `docs/05-uporabniske-zgodbe.md` | the user story the PR implements (US-xx in title, spec or commit) – acceptance criteria |
| `docs/03-podatkovni-model.md` | changes to SQL, states or transitions |
| `docs/adr/*.md` | always check the checklist below; open the full ADR when a point is touched |
| `AGENTS.md` | conventions (naming, error format, tests, protected files) |

### ADR checklist (open the ADR for details)

| ADR | Check in the diff |
|---|---|
| 0001 separate frontend + REST API | frontend talks to the backend only through `/api` (via `api()`), no server-rendered pages |
| 0003 one origin | no CORS, no absolute API URLs in the frontend, cookie stays `sameSite=lax` |
| 0004 Express routes/services/db | new code respects the folder roles |
| 0005 plain SQL via `pg` | no ORM; every value is a parameter (`$1`), never string-concatenated into SQL |
| 0007 sessions, not JWT | auth uses `req.session.uporabnik`, no tokens in `localStorage` |
| 0008 rules in `services/` | business rules and SQL only in services, state changes in `vTransakciji` with `FOR UPDATE`; routes only validate and call |
| 0009 REST + error format | one route per action (`POST /:id/<noun>`), **no general `PATCH`**, correct status codes, errors as `ApiNapaka` → `{ napaka: { koda, sporocilo } }` |
| 0010 deploy | Dockerfile/deploy job still use the build artifact, no build on Render |
| 0011 MCP server | `mcp-server/` calls only the REST API, credentials only from environment variables |

## 3. Compare

For each requirement / acceptance criterion / ADR point that the change touches decide:
**compliant**, **deviation**, or **cannot judge** (documentation unclear or missing).
Also check:

- every acceptance criterion has a test (name the test, or report the missing test);
- the API in the code matches the API table in `spec.md` (paths, roles, status codes, error codes, response body);
- out-of-scope items in the spec were not implemented;
- docs that should change did change (user story status, `tasks.md` checkboxes, README if it lists endpoints).

Point to exact places: `path/to/file.js:LINE` (line in the file after the change). Quote at most one line of code.

## 4. Write the report

Save it as `docs/pregledi/pr-<number>-skladnost.md` (or `commit-<sha>-skladnost.md`) using
`templates/porocilo.md`. Keep it short:

1. **Summary** – 2–4 sentences: what was reviewed, overall verdict, number of deviations.
2. **Deviations** – table: # · place in code · requirement / ADR · what is wrong · proposed fix · severity (high / medium / low).
3. **Cannot judge** – each item with *why* (which document is unclear or missing) and what should be added to the docs.
4. **Checked and compliant** – short list, so the reader sees what was covered.

Rules: no deviation without a concrete requirement or ADR behind it; personal preferences are
not deviations. If there are none, say so explicitly. Finish by telling the user where the report is.
