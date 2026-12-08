# 03: Handle rapid-fire score batches

**What to build:** The Host can dictate several Player or Team Score changes in one recording, review each row, resolve uncertain or repeated mentions, and record selected valid rows under the current game rules.

**Blocked by:** 02: Dictate and review one score on-device

Status: complete

- [x] A single recording can produce multiple ordered rows with names and signed values.
- [x] The interpreter supports the supplied English examples, including name-first and value-first phrases, “got/gained,” “lost/went down,” and explicit “negative/minus” values.
- [x] Each name matches a current Player in an individual game or a current Team in a team game; ambiguous or unknown matches are flagged instead of guessed silently.
- [x] Every batch requires Host review; the Host can edit or remove rows and confirm only selected valid rows.
- [x] Clear correction wording such as “Bryan got 5, actually make that 6” updates the earlier draft row.
- [x] Other repeated mentions are flagged: without rounds they can be kept as separate Score changes; with rounds the Host resolves them to one value for the current score slot.
- [x] A partially failing batch reports success or failure per row and retry skips rows already recorded.
- [x] Model output is schema-validated and cannot directly create a score or bypass existing game scoring rules.
