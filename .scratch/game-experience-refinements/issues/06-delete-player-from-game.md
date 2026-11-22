# 06: Delete a Player from an ongoing game

**What to build:** A host can permanently remove a Player from an ongoing Game from the Player editor. After confirmation, the Player and their individual score entries are removed from that Game, while the device's Saved player and any Team-owned score entries remain.

**Blocked by:** 05: Edit player names and participation

**Status:** ready-for-agent

- [ ] The Player editor has a red trash icon in the top-right corner, separate from participation choices.
- [ ] Deletion requires this exact confirmation, replacing “<player>” with the current name: “<player>'s scores will be permanently deleted from this game. This cannot be undone.”
- [ ] Canceling confirmation leaves the Player and game scores unchanged.
- [ ] Confirming removes the Player and their individual score entries from the ongoing Game and recalculates affected individual totals and results.
- [ ] The matching device-level Saved player remains available for future games.
- [ ] In team games, the Player is removed from the roster and team assignment, while Team score entries remain.
- [ ] Domain and server tests verify authorization, removal, and resulting totals/history.
