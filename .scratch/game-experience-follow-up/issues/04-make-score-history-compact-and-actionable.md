# 04: Make Score history compact and actionable

**What to build:** Players can read a compact Score history and open the existing scoring flow directly from a Player or Team total when they are allowed to add a score.

**Blocked by:** None (can start immediately)

**Status:** complete

- [x] Remove the **Entry** column and its contents.
- [x] Reduce spacing between Player and Team columns so each column uses only the width its content requires.
- [x] Preserve round grouping, score alignment, corrections, and running totals.
- [x] Show a plus button beneath each column's total, including when no scores have been recorded, only when the current person can add a Score change for that subject under the current permissions and game state.
- [x] Tapping a plus button opens the existing scoring flow for that Player or Team and obeys the game's current scoring rules.

## Verification

- 2026-11-21: The focused Score history and score-entry availability tests passed (5 tests). Full test suite remains blocked by existing failures: a confirmed-game Player removal assertion expects a different error, and this worktree lacks `@supabase/supabase-js` and `@electric-sql/pglite` for client/server test imports. Mobile typecheck is also unavailable because the worktree has no installed Expo and React Native dependencies. Formatting passed for the changed domain implementation and test; the screen file has pre-existing formatting in the ScoreEditor block outside this ticket.
