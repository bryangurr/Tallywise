# 02: Keep active Game sessions readable in both appearances

**What to build:** During a Game session, score entry, history, sheets, and the score-card picker use the active Confetti Garden colors. Existing score-card choices keep their identities while their tints adapt to light or dark appearance.

**Blocked by:** 01: Make native setup follow device appearance.

**Status:** complete

- [ ] Active-game screens, controls, dialogs, sheets, and overlays follow the device appearance and update live.
- [ ] All existing score-card color names remain stable and map to readable tints in both modes.
- [ ] Changing appearance does not alter saved scores, players, teams, or score-card color choices.
- [ ] Text and controls remain readable on score cards and other colored surfaces in both modes.

## Comments

- 2026-12-01: Active-game controls and sheets now read the live shared theme; saved score-card names map to appearance-specific tints. Theme tests check contrast for text, actions, statuses, and all score-card fills. Typecheck and the full test suite pass.
