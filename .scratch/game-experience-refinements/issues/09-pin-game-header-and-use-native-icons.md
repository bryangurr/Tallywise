# 09: Pin the game header and use native icons

**What to build:** While playing, the pinned header contains only the My Games, Podium, Share, and Settings actions. Interface decoration uses native platform icons instead of app-provided emoji or decorative symbols; user-provided names remain unrestricted.

**Blocked by:** None (can start immediately)

**Status:** ready-for-human

- [x] The active-game header stays at the top while the user scrolls.
- [x] The header shows “‹ My Games” on the left and Podium, Share, and Settings icons on the right, in that order.
- [x] The header omits the game name and round/status.
- [x] Mobile and join experiences use native icons for app-provided interface decoration instead of emoji or decorative Unicode symbols.
- [x] Player, game, and Rule preset names continue to accept any characters, including emoji.
- [ ] Device checks cover header pinning, action order, icon appearance, and scrolling.

## Comments

- 2026-11-21: Code inspection confirms the active-game `ScrollView` pins its first child, which contains only the requested back action and native Podium, Share, and Settings symbols in order. Native symbols are used for mobile interface icons; the browser join flow uses text controls and no emoji or decorative Unicode icons. No name filtering was introduced. iOS and Android device acceptance remains pending.
