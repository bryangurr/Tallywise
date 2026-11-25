# 07: Stabilize and simplify score entry

**What to build:** Hosts and players authorized to score see the same quick adjustments and a concise score-entry page. Pressing an adjustment never shifts the layout; negative choices use red to make their direction clear.

**Blocked by:** 04: Standardize slide-up sheets

**Status:** ready-for-human

- [x] Authorized hosts and players see −10, −5, −1, +1, +5, and +10 adjustments.
- [x] Negative quick adjustments are red.
- [x] The manual negative sign control is red while selected.
- [x] Pressing a quick adjustment does not move or reflow the score-entry layout.
- [x] The page shows only the player's name, current score, score change, sign control, quick adjustment buttons, and record-score buttons.
- [x] Existing score permissions remain enforced.
- [ ] Device checks cover host and player entry, control colors, and layout stability.

## Comments

- 2026-11-21: Kept the existing score permission checks and quick adjustments for both host and player entry. The mobile adjustment controls now use fixed-size buttons without the loading spinner that previously changed their width on press; negative choices use the red score color. The selected negative sign already uses red. Device acceptance on iOS and Android remains pending.
