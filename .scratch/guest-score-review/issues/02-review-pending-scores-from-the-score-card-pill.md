# 02: Review pending scores from the score-card pill

**What to build:** The Host can spot pending scores in the Score view and approve or deny each one from a pill beside the relevant Player or Team name.

**Blocked by:** None (can start immediately)

**Status:** complete

- [x] The pill shows the pending count beside the Player name in an individual game and beside the Team name in a team game. The count updates as submissions arrive or are resolved, and the pill disappears when none remain.
- [x] Tapping the pill opens the review sheet for that Player or Team. Each pending score shows its signed change, tracker and round where applicable, and the original value for a correction.
- [x] Only the Host can approve or deny a pending score. Each decision applies to the submission the Host reviewed. Approval updates the official total, and denial leaves the official total as it was.
- [x] After a decision, the sheet stays open while any scores for that Player or Team are pending. It updates as submissions arrive or are revised. For example, a revision from `+5` to `+7` replaces the old proposal in the sheet.
- [x] The pill follows the game's existing approval rules, including corrections that require approval in Direct mode. Direct submissions that qualify for immediate scoring update the official total immediately.

## Comments

- 2026-12-01: Host-only count pills now open a live Player/Team pending-score list. Decisions target immutable submission IDs, preserve the sheet while entries remain, and show tracker/round/correction details. Domain checks cover individual/team approval and denial, superseded submissions, and Direct-mode correction rules. Physical-device checks are recorded in `docs/device-checks.md` and remain to be run.
