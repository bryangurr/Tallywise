# 03: Make browser joining follow device appearance

**What to build:** Invitations, browser joining, and browser-based participation use the same Confetti Garden colors as the native app and follow the browser's light or dark appearance, including changes made while the page is open.

**Blocked by:** 01: Make native setup follow device appearance.

**Status:** complete

- [ ] Invitation, join, waiting, error, and browser-game screens use the shared semantic colors in both modes.
- [ ] Browser color-scheme changes update the page without a reload.
- [ ] Browser theme color and interactive controls match the active appearance.
- [ ] Text and controls remain readable across normal, selected, disabled, and error states.

## Comments

- 2026-12-01: Browser joining now consumes the shared tokens through CSS variables, follows live `prefers-color-scheme` changes, and updates the browser theme color. The production join build passes.
