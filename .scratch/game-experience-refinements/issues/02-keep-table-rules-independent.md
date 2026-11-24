# 02: Keep Table rules independent

**What to build:** A host can change any Table rules setting without another setting changing unexpectedly. Each choice setting remains exclusive within its own options, while the self-renaming and older-score-edit permissions can both be on. Adjustments hides Primary Tracker when it has only one possible value.

**Blocked by:** None (can start immediately)

**Status:** ready-for-human

- [x] Changing Player Scoring does not change New Arrivals.
- [x] Changing New Arrivals does not change Player Scoring.
- [x] Updating any one Table rules value preserves the other settings' current values.
- [x] Options within Player Scoring and New Arrivals remain single-choice.
- [x] “Players can rename themselves” and “Allow direct edits of older scores” can both be enabled and remain enabled together.
- [x] Adjustments hides Primary Tracker when only one tracker is available and shows it when there is a real choice.
- [x] Domain behavior checks cover independent setting updates and preserved values.

## Comments

- 2026-11-23: Clean-build reproduction reported: changing Player Scoring resets New Arrivals to its default; changing other Table rules reverts the switches; enabling either switch reverts the other switch and resets Player Scoring and New Arrivals to defaults. The earlier implementation note and checked acceptance criteria do not match this observed behavior; investigation is required.
- Follow-up requested: add and run a focused regression check through the app interaction path that reproduces these settings resets. Do not implement a fix until separately requested.
- Implemented after a separate request: settings actions now have a focused persistence regression, and older overlapping screen refreshes cannot replace newer game state. `npm run typecheck` and `npm test` pass. Awaiting host rebuild and iOS/Android device acceptance.
- Existing app behavior already updates settings from individual patches, and Adjustments already hides Primary Tracker when there is only one tracker. Added a domain regression test for preserving unrelated settings, combining the two permissions, and rejecting invalid choice values.
- Manual iOS and Android acceptance remains in `docs/device-checks.md`.
