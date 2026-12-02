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
- 2026-11-24: Signed-in iPhone testing isolated the failure to account backup. A backup retry could receive an existing server snapshot, ignore queued local settings, then clear the queue and mark the stale snapshot as current. Backup now fetches an existing copy or syncs queued changes before marking it backed up; new games still publish their queued changes. Added a regression for preserving all four Table rules through backup. Full tests and typecheck pass; rebuild and signed-in iPhone acceptance remain.
- 2026-11-24: User reports the recovery build still resets rules immediately after changing a setting on existing games; the same change works on a newly created game. The backup-only regression is insufficient. Investigating the existing cloud game's dispatch/sync path with targeted state logging.
- 2026-11-24: Device logs showed an existing game's sync response replacing its local settings. A regression modeling a stale sync base with only the latest setting in the outbox reproduced the reset. Sync now queues any settings delta missing between the saved game and the base plus queued operations before sending; the regression failed before and passes after. Awaiting device confirmation.
- 2026-11-24: A newer device trace showed the local base and queue matched the local game, but the server response still changed New Arrivals. Sync now retries with a settings operation for any local rules that differ from a successful response. A regression for the already-applied-operation response failed before and passes after.
- 2026-11-24: SQLite logs identified overlapping `set` transactions from save paths. Added a serialized write queue to `SqliteStore`; its overlap regression failed before and passes after. Full test suite passes (101 tests), typecheck and formatting pass. Awaiting device confirmation.
- 2026-11-24: Latest device trace still showed the server changing New Arrivals and self-renaming after the first reassertion, with no SQLite lock. Sync now reasserts the complete mutable settings snapshot and keeps local settings queued if the retry response still differs. The regression covers a second response changing a different rule; full tests and typecheck pass. Awaiting device confirmation.
- 2026-11-24: User confirmed Table Rules now persist on existing games in the iOS build. Removed temporary diagnostic logs. Full test suite passes (101 tests); typecheck and formatting pass.
