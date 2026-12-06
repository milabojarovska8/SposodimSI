# Error codes already used in the API

Reuse an existing code before inventing a new one. Shape: `{ napaka: { koda, sporocilo } }`.

| HTTP | koda | When |
|---|---|---|
| 400 | `NEVELJAVEN_VNOS` | validation failed (`preveriVnos`) |
| 400 | `NEVELJAVEN_JSON` | body is not valid JSON |
| 401 | `NI_PRIJAVE` | not logged in |
| 401 | `NAPACNI_PODATKI` | wrong e-mail or password at login |
| 403 | `RACUN_BLOKIRAN` | blocked account tries to log in |
| 403 | `NI_DOVOLJENJA` | logged in, but not allowed (wrong role or not the owner) |
| 404 | `NI_NAJDENO` | object or route does not exist |
| 409 | `NEDOVOLJEN_PREHOD` | loan is not in a state that allows this action |
| 409 | `TERMIN_ZASEDEN` | time slot overlaps an approved/issued loan |
| 409 | `OPREMA_NI_IZPOSODLJIVA` | equipment is not available for loans |
| 500 | `NAPAKA_STREZNIKA` | unexpected error (never thrown on purpose) |
