# 02: Keep Table rules independent

**What to build:** A host can change any Table rules setting without another setting changing unexpectedly. Each choice setting remains exclusive within its own options, while the self-renaming and older-score-edit permissions can both be on. Adjustments hides Primary Tracker when it has only one possible value.

**Blocked by:** None (can start immediately)

**Status:** ready-for-agent

- [ ] Changing Player Scoring does not change New Arrivals.
- [ ] Changing New Arrivals does not change Player Scoring.
- [ ] Updating any one Table rules value preserves the other settings' current values.
- [ ] Options within Player Scoring and New Arrivals remain single-choice.
- [ ] “Players can rename themselves” and “Allow direct edits of older scores” can both be enabled and remain enabled together.
- [ ] Adjustments hides Primary Tracker when only one tracker is available and shows it when there is a real choice.
- [ ] Domain behavior checks cover independent setting updates and preserved values.
