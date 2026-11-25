# 06: Delete a Player from an ongoing game

**What to build:** A host can permanently remove a Player from an ongoing Game from the Player editor. After confirmation, the Player and their individual score entries are removed from that Game, while the device's Saved player and any Team-owned score entries remain.

**Blocked by:** 05: Edit player names and participation

**Status:** ready-for-human

- [x] The Player editor has a red trash icon in the top-right corner, separate from participation choices.
- [x] Deletion requires this exact confirmation, replacing “<player>” with the current name: “<player>'s scores will be permanently deleted from this game. This cannot be undone.”
- [x] Canceling confirmation leaves the Player and game scores unchanged.
- [x] Confirming removes the Player and their individual score entries from the ongoing Game and recalculates affected individual totals and results.
- [x] The matching device-level Saved player remains available for future games.
- [x] In team games, the Player is removed from the roster and team assignment, while Team score entries remain.
- [x] Domain and server tests cover host authorization, removal, and resulting totals/history.
- [ ] Host and second-device acceptance checks confirm the editor action, exact prompt, cancel behavior, and post-delete roster/results.

## Comments

- The editor action and confirmation were already present on the integrated ticket 05 tip. This ticket completes the ongoing-game boundary in the domain and adds domain/server coverage for removal, roster links, preserved Team scores, and recalculated totals/results. Device acceptance is still pending. The targeted tests could not be run because the worktree has no installed Vitest binary and npm could not complete the command in this network-restricted environment.
