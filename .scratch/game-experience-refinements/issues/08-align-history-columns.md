# 08: Align History by each player's score sequence

**What to build:** Players can read each Player or Team's score sequence vertically. A signed change and its resulting “=” total occupy successive lines, corresponding entries align by sequence position across columns, and each column ends with its total.

**Blocked by:** None (can start immediately)

**Status:** ready-for-human

- [x] Each History column shows its Player or Team name, followed by score changes such as “+10” and resulting totals such as “=10” on successive lines.
- [x] Without rounds, the first score entry for each Player/Team aligns with the others' first entries, the second with the second, and so on; alignment does not use global event time.
- [x] A column with no entry at a sequence position leaves that position blank.
- [x] Round-scored games remain grouped by round, with ordinal alignment within each round.
- [x] Each column shows its current total at the bottom.
- [x] Corrections remain revisions of their original entry and retain the existing effective-value display behavior.
- [ ] Device checks verify sequence alignment, round groups, corrections, and column totals.

## Comments

- The existing domain History seam already aligns entries by each Player or Team's ordinal sequence, preserves round groups, and displays corrected effective values in their original sequence position. Mobile and browser History renderers now print the resulting total with the requested “=10” format.
- Device-only iOS and Android acceptance remains pending in `docs/device-checks.md`.
