# 06: Style My Games as a text action

**What to build:** The pinned game header presents **‹ My Games** as clickable text without a button background, with the leaderboard, share, and settings actions at the top right.

**Blocked by:** The existing “Pin the game header and use native icons” ticket in `game-experience-refinements`.

**Status:** ready-for-human

- [x] **‹ My Games** appears at the top left and remains clickable.
- [x] The **‹ My Games** action has no button background and its text looks interactive.
- [x] Leaderboard, share, and settings actions appear at the top right.

## Comments

- 2026-11-21: Implemented as a text-only pressable with visible pressed feedback and a 40-point touch target. The leaderboard icon now exposes the “Leaderboard” accessibility label. Manual device acceptance remains.
- 2026-11-21: Focused checks: `git diff --check` passed. Mobile TypeScript verification could not run in the isolated worktree because its dependencies were not linked there; using the main checkout's `tsc` produced missing dependency/configuration errors.
