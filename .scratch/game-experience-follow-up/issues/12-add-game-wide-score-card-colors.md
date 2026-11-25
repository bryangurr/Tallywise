# 12: Add shared colors to score cards

**What to build:** Let people choose a color for a Player or Team in a Game session, with the color visible consistently throughout that game and editable from the flipped score card.

**Blocked by:** 11 — Flip score cards to manage Game session names and Player status

**Status:** complete

- [x] Player and Team colors default to the current neutral appearance.
- [x] The flipped card offers an accessible preset palette with a neutral choice that restores the default appearance.
- [x] Choosing a color tints the whole card while keeping its text readable, and that color appears wherever the Player or Team is shown in the Game session.
- [x] A player can change their own Player card color or their own Team's color; the Host can change any Player or Team color.
- [x] Color changes persist with the Game session and synchronize to other members of a shared game, including after an offline change reconnects.

## Comments

- 2026-11-24: Added shared Player/Team card colors with permission checks, offline persistence and sync, and color tints in People settings and other game views. Focused domain/client tests passed (39); the review follow-up passed its focused test run (15 tests).
