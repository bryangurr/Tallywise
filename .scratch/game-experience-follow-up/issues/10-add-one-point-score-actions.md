# 10: Add one-point score actions to score cards

**What to build:** Let people make a one-point score change directly from every Player or Team score card, using the same score rules as the existing Record score action.

**Blocked by:** None (can start immediately)

**Status:** complete

- [x] Every Player and Team score card offers −1 and +1 actions.
- [x] Each action records a normal Score change on the Primary tracker and, when rounds are enabled, the open round.
- [x] The actions follow the current game's scoring permissions and state rules, including paused or confirmed games and round availability.
- [x] Score totals and History reflect the changes under the existing direct or pending score-submission behavior.

## Comments

- 2026-11-24: Added accessible −1/+1 actions beside Record score. They use the existing score eligibility and submission flow. Focused score availability and session tests passed (14 tests); mobile typecheck could not run because Expo dependencies are missing from the isolated worktree.
