# 08: Align History by each player's score sequence

**What to build:** Players can read each Player or Team's score sequence vertically. A signed change and its resulting “=” total occupy successive lines, corresponding entries align by sequence position across columns, and each column ends with its total.

**Blocked by:** None (can start immediately)

**Status:** ready-for-agent

- [ ] Each History column shows its Player or Team name, followed by score changes such as “+10” and resulting totals such as “=10” on successive lines.
- [ ] Without rounds, the first score entry for each Player/Team aligns with the others' first entries, the second with the second, and so on; alignment does not use global event time.
- [ ] A column with no entry at a sequence position leaves that position blank.
- [ ] Round-scored games remain grouped by round, with ordinal alignment within each round.
- [ ] Each column shows its current total at the bottom.
- [ ] Corrections remain revisions of their original entry and retain the existing effective-value display behavior.
- [ ] Device checks verify sequence alignment, round groups, corrections, and column totals.
