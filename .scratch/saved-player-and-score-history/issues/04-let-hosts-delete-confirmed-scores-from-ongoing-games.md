# 04: Let Hosts delete confirmed Scores from Ongoing games

**What to build:** A Host can permanently remove a confirmed Score change and its correction history from an Ongoing game through the Score's History details, with affected totals and results recalculated.

**Blocked by:** None (can start immediately)

**Status:** complete

- [x] A Host can access **Delete score** from a confirmed Score's History details; other players cannot use this action.
- [x] Deletion is available only while the game is Ongoing; Past games remain read-only.
- [x] Confirmation explains that the Score change and its corrections will be permanently deleted and cannot be restored.
- [x] Canceling confirmation leaves the Score change, correction history, totals, and result unchanged.
- [x] Confirming deletion removes the selected Score change and all corrections derived from it, then recalculates affected totals, Score history, and the calculated result.
- [x] The deletion action does not delete pending score proposals; those remain in the Host's review flow.
- [x] Shared-game mutation is authorized for the Host and propagates through the existing game synchronization path without restoring the deleted Score change on replay.
- [x] Domain, client, and server behavior checks cover authorization, correction-lineage deletion, recalculation, and replay safety.
- [x] GLOSSARY.md and ADR-0009/ADR-0016 describe the score-history deletion exception consistently.
