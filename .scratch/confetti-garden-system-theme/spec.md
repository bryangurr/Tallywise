# Confetti Garden system theme

## Goal

Use one Confetti Garden palette across the iOS app, Android app, and browser join flow. Each client follows the device's light or dark appearance and updates while open.

## Decisions

- Ship one product palette; do not add an in-app palette chooser.
- Keep semantic light and dark color tokens in one platform-neutral theme package. The native appearance adapter and browser CSS-variable adapter consume those same values.
- Keep persisted score-card color names stable. Map each name to a readable tint for the active appearance; saved games need no migration.
- Use a moderately lighter teal `#16806B` with white text for light-mode primary actions and outlined-action labels/borders; reserve vivid teal `#13A885` for accents. In dark mode use `#47D7AD` with `#143329` text, and use that teal for outlined-action labels/borders.
- Keep the launcher icon background stable across appearance modes.
- Check text, controls, status colors, and score-card tints for contrast in both modes.

## Shared color roles

| Role               | Light                         | Dark                          |
| ------------------ | ----------------------------- | ----------------------------- |
| Screen             | `#F6FFF7`                     | `#15221D`                     |
| Card               | `#FFFFFF`                     | `#21312A`                     |
| Main text          | `#203B35`                     | `#F1FFF6`                     |
| Secondary text     | `#59736B`                     | `#B4C8BC`                     |
| Border             | `#D8E9DC`                     | `#40574A`                     |
| Soft fill          | `#D9F5EB`                     | `#294236`                     |
| Primary action     | `#16806B` with white text     | `#47D7AD` with `#143329` text |
| Sunshine highlight | `#FFCA3A` with `#203B35` text | `#FFCF4A` with `#2E321B` text |

## Reference

See [ADR 0013](../../docs/adr/0013-shared-cross-platform-theme-tokens.md).
