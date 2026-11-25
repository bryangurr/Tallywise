# 09: Reduce top spacing in the pinned game header

**What to build:** Move the pinned game header closer to the top of the game screen while preserving the device safe area. Keep “‹ My Games” on the left and the trophy, share, and settings actions together on the right in one row across all game tabs.

**Blocked by:** None (can start immediately)

**Status:** ready-for-human

- [x] The header actions appear on one horizontal row, with “‹ My Games” at the left and trophy, share, and settings at the right in that order.
- [x] The row sits about 8 points below the safe-area inset, reducing the excess space above it.
- [x] The layout applies consistently across Scores, History, and other game views while the header remains pinned during scrolling.
- [ ] iOS and Android device checks confirm the safe-area spacing and alignment.

## Comments

- 2026-11-24: Reduced the game content's top padding so the pinned header's own safe-area spacing places it about 8 points below the inset. Device acceptance remains for human verification.
- 2026-11-24: Follow-up fix anchors “‹ My Games” at the top left and the three actions at the top right on the same line. Verified on the open iPhone 18 Pro simulator; Android device acceptance remains.
