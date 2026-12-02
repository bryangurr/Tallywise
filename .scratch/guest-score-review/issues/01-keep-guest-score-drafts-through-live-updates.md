# 01: Keep guest score drafts through live updates

**What to build:** A guest entering a score in the browser can keep typing while the game updates and can retry a failed submission without re-entering the score.

**Blocked by:** None (can start immediately)

**Status:** complete

- [x] Routine refreshes and updates from other players preserve the draft, cursor position, and keyboard focus. Game updates continue to appear while the guest types.
- [x] The draft retains its sign through updates, including when the guest uses the sign toggle or a quick adjustment.
- [x] When the open round or primary tracker changes, the draft stays in the field. The regular Submit score button submits it for the current round and tracker without an extra confirmation.
- [x] A failed submission shows the error and keeps the draft available to retry. A successful submission clears the submitted value.

## Comments

- 2026-12-01: Browser score forms now update in place through polling. Regression checks cover live totals, input identity/focus/selection, sign controls, round/tracker changes, failure/retry, and new text entered during a slow submission. Physical-device checks are recorded in `docs/device-checks.md` and remain to be run.
