# 05: Edit player names and participation

**What to build:** From People, a host can open a Player card's slide-up editor to change the name or participation. The name saves automatically, and participation can be set to Active or View-only.

**Blocked by:** 04: Standardize slide-up sheets

**Status:** ready-for-human

- [x] People shows player cards with a pencil action.
- [x] The pencil opens the standardized slide-up sheet for that Player.
- [x] Changing the Player's name saves automatically without a Rename button.
- [x] The host can change participation between Active and View-only.
- [x] Name and participation changes update the current Game while preserving existing score/history behavior.
- [ ] Device checks verify the edit flow and saved values.

## Comments

- Implementation merged in `eae602b`. The existing player editor on the integrated ticket 04 tip covers the requested People flow, and a domain behavior test covers renaming and changing participation while retaining the Player's score record. Device acceptance remains pending; UI checks could not be performed in this environment. The targeted test command could not run because `vitest` is not installed in this worktree.
