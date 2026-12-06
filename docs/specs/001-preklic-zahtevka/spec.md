# Spec 001 – Cancelling a loan request (US-08)

- User story: **US-08 – Preklic zahtevka** (`docs/05-uporabniske-zgodbe.md`), functionality F8
- Status: implemented in PR `feat/preklic-zahtevka`

## User story

**As** a member **I want** to cancel a request I no longer need **so that** the equipment
becomes free for other members.

## Context

- Loan states and transitions are defined in `docs/03-podatkovni-model.md` (section
  *Prehodi stanj izposoje*): `zahtevana → preklicana` (member cancels) and
  `odobrena → preklicana` (member or manager cancels).
- The state `preklicana` already exists in the database enum, so **no schema change** is needed.
- Only `odobrena` and `izdana` loans block a time slot (`preveriPrekrivanje`), so a loan in
  `preklicana` automatically stops blocking the slot.
- Business rules belong to the service layer and must run in a transaction (ADR 0008);
  the endpoint follows the REST and error format of ADR 0009.

## Requirements

1. A logged-in member can cancel **their own** loan in state `zahtevana` or `odobrena`.
2. A manager (`skrbnik`) or `admin` can additionally cancel **another member's** loan in state
   `odobrena` (e.g. the member called to say they will not come). A pending request of another
   member is not cancelled by the manager – it is rejected with a reason (`zavrnitev`, US-03).
3. After cancelling, the loan is in state `preklicana` and its time slot is free: another
   request for the same equipment and time can be approved.
4. A loan that is already `izdana` (or `vrnjena`, `zavrnjena`, `preklicana`) cannot be cancelled.
5. The member sees a **Prekliči** button next to each of their loans that can be cancelled on
   the page *Moje izposoje*, confirms the action, and sees the new state without reloading.
6. The manager sees a **Prekliči** button in the *Odobreni* tab of the *Zahtevki* page.

## API

`POST /api/izposoje/:id/preklic` – no body. Requires login.

| Case | Response |
|---|---|
| success | `200` `{ id, status: "preklicana" }` |
| not logged in | `401 NI_PRIJAVE` |
| invalid id (not a positive integer) | `400 NEVELJAVEN_VNOS` |
| loan does not exist | `404 NI_NAJDENO` |
| member cancels someone else's loan; manager cancels someone else's `zahtevana` | `403 NI_DOVOLJENJA` |
| loan is not in `zahtevana`/`odobrena` (e.g. `izdana`) | `409 NEDOVOLJEN_PREHOD` |

## Acceptance criteria (from US-08)

1. A member can cancel their request in state "zahtevana" or "odobrena"; a loan in state
   "izdana" cannot be cancelled (system returns `409`).
2. After cancelling, the loan is in state "preklicana" and its slot no longer counts as
   occupied; the equipment is free again in that slot.
3. A member cannot cancel other members' requests (system returns `403`); a manager can also
   cancel approved loans of other members.

## Out of scope

- Notifications (e-mail) to the manager or member about the cancellation.
- A cancellation reason field (not in the data model; would need a migration).
- Cancelling an already issued loan – that is a return (US-06).
