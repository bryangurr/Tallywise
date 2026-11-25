# 01: Keep focused mobile inputs visible

**What to build:** A player can keep seeing and editing a focused text input when the keyboard opens anywhere in the mobile app, including inside sheets.

**Blocked by:** None (can start immediately)

**Status:** ready-for-human

- [ ] Opening the keyboard keeps the focused text input visible on mobile screens.
- [ ] Focused inputs remain visible in slide-up sheets and other modal surfaces.
- [ ] Scrolling or resizing to reveal an input does not prevent normal keyboard dismissal or sheet interaction.

## Comments

- 2026-11-21: Implemented keyboard avoidance for app screens and input sheets, with drag dismissal and tap handling retained on scrollable inputs. Formatting and whitespace checks pass. iOS and Android device acceptance remains to be run. The existing full test/typecheck failures reproduce on integration commit `ebdebce`; the direct mobile typecheck also cannot resolve Expo dependencies from the available install.
