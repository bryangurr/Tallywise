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

- Existing app behavior already updates settings from individual patches, and Adjustments already hides Primary Tracker when there is only one tracker. Added a domain regression test for preserving unrelated settings, combining the two permissions, and rejecting invalid choice values.
- Manual iOS and Android acceptance remains in `docs/device-checks.md`.
