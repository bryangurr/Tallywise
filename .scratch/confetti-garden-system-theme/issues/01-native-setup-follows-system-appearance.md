# 01: Make native setup follow device appearance

**What to build:** When someone opens Tallywise and sets up a Game session, the iOS and Android app uses Confetti Garden and follows the device's light or dark appearance, including changes made while the app is open.

**Blocked by:** None (can start immediately).

**Status:** complete

- [ ] Setup screens and shared controls use the active Confetti Garden colors in light and dark appearance.
- [ ] Changing device appearance while the app is open updates the native interface and status bar without a restart.
- [ ] Primary actions use readable foreground colors; the launcher icon background remains stable across modes.
- [ ] Setting up a Game session does not change existing saved data.

## Comments

- 2026-12-01: Implemented shared Confetti Garden tokens, native system appearance updates, and matching status-bar colors. The launcher background remains fixed. Typecheck and the full test suite pass.
- 2026-12-01: Follow-up screenshots exposed the outer SafeAreaView retaining the prior appearance because the system hook lived in its child. The route wrapper now subscribes before selecting its background, so the page and content switch together.
