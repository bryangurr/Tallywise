# 02: Keep the browser join input visible

**What to build:** A person joining through the browser can see the focused text input while the keyboard is open and can complete the join flow without the keyboard covering the active field.

**Blocked by:** None (can start immediately)

**Status:** complete

- [x] Focusing any text input in the browser-based join flow keeps it visible when the keyboard opens.
- [x] The page adjusts or scrolls as needed when the keyboard opens and closes.
- [x] The join flow remains usable on supported mobile browsers.

## Comments

- 2026-11-21: Added visual viewport handling to scroll focused fields into view and verified with the join keyboard tests (2 passed) and join production build. Full test suite has one unrelated existing failure in `packages/domain/test/session.test.ts`; repository format check also flags `apps/mobile/src/GameScreen.tsx`, outside this ticket.
