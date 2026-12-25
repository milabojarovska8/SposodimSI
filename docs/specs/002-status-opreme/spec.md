# Spec 002 – Marking equipment as not lendable (US-11)

- User story: **US-11 – Označitev opreme kot neizposodljive** (`docs/05-uporabniske-zgodbe.md`), functionality F11
- Status: implemented in PR `feat/status-opreme`

## User story

**As** an equipment manager **I want** to mark equipment as "in repair" or "lost" **so that**
nobody can book it until it is usable again.

## Context

- The column `oprema.status` and the enum `status_opreme` (`na_voljo`, `v_popravilu`,
  `izgubljena`, `arhivirana`) already exist (`docs/03-podatkovni-model.md`), so **no schema change**.
- The rules that *use* the status already exist and must keep working:
  - the catalogue filter "Samo prosto v terminu" (`samoProsto`) only returns `na_voljo` equipment;
  - `oddajZahtevek`, `odobri` and `izdaj` reject equipment that is not `na_voljo` with
    `409 OPREMA_NI_IZPOSODLJIVA`;
  - `vrni` (return) does not check the equipment status.
- What is missing is a way for the manager to **change** the status: an endpoint and UI.
- ADR 0009: no general `PATCH`; every change is its own `POST` route with its own access rules.
- ADR 0008: business rules live in `services/`.

## Requirements

1. A manager (`skrbnik`) or `admin` can set the status of a piece of equipment to
   `na_voljo`, `v_popravilu` or `izgubljena`.
2. `arhivirana` cannot be set or changed through this action (archiving is out of scope).
3. A member (`clan`) cannot change the status.
4. Equipment that is not `na_voljo` does not appear in the "Samo prosto v terminu" results, and a
   new request for it is rejected with `409 OPREMA_NI_IZPOSODLJIVA`.
5. Loans in state `izdana` are not changed; returning the equipment still works.
6. On the equipment page the manager sees the current status and can change it with a select and
   a **Shrani status** button; a member sees only the existing "ni izposodljiva" notice.

## API

`POST /api/oprema/:id/status` – body `{ "status": "na_voljo" | "v_popravilu" | "izgubljena" }`.
Requires role `skrbnik` or `admin`.

| Case | Response |
|---|---|
| success | `200` `{ id, naziv, status }` |
| not logged in | `401 NI_PRIJAVE` |
| logged in as member | `403 NI_DOVOLJENJA` |
| invalid id or status value | `400 NEVELJAVEN_VNOS` |
| equipment does not exist | `404 NI_NAJDENO` |
| equipment is `arhivirana` | `409 NEDOVOLJEN_PREHOD` |

## Acceptance criteria (from US-11)

1. The manager can change the status between "na voljo", "v popravilu" and "izgubljena".
2. Equipment that is not "na voljo" does not appear in the "Samo prosto v terminu" filter, and a
   request for it is rejected with `409` and code `OPREMA_NI_IZPOSODLJIVA`.
3. Loans in state "izdana" stay unchanged and returning them is still possible.

## Out of scope

- Archiving equipment (`arhivirana`).
- Automatically cancelling approved loans of equipment that goes to repair – the manager cancels
  them with the existing cancel action (US-08), because issuing them is already blocked (`409`).
- A history of status changes.
