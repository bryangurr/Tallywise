# 04: Remove legacy colors and confirm cross-client coverage

**What to build:** Tallywise presents one consistent Confetti Garden theme across native and browser experiences, with no stale interface palette left to cause colors to drift later.

**Blocked by:** 02: Keep active Game sessions readable in both appearances; 03: Make browser joining follow device appearance.

**Status:** complete

- [ ] Mobile and browser interface colors come from the shared theme; temporary duplicate palette values are removed.
- [ ] Fixed launcher-icon artwork remains intentionally stable across modes.
- [ ] Text, buttons, status colors, overlays, and all score-card tints have been checked for readability in both modes.
- [ ] Light and dark appearance changes work live across the complete native and browser experiences.

## Comments

- 2026-12-01: Removed duplicate mobile and browser interface palettes. Remaining fixed colors are shared token definitions, test expectations, and the intentionally stable launcher/theme-color fallback. Full typecheck, tests, browser build, and formatting checks pass.
- 2026-12-01: User-approved light-mode primary buttons use the shared teal `#16806B`; filled labels are white and outlined labels/borders use the same teal. Contrast checks cover both uses on their light surfaces.
