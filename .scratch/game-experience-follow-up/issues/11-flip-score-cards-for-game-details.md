# 11: Flip score cards to manage Game session names and Player status

**What to build:** Let people flip a Player or Team score card to manage its name within the current Game session. The Player card also gives the Host access to the existing Active/View-only choice.

**Blocked by:** None (can start immediately)

**Status:** complete

- [x] Tapping a card's name or score area flips it; tapping the card body again returns it to the score side.
- [x] A Player's Game session name appears throughout that game and does not change the device's Saved player name.
- [x] The Host can rename any Player. A non-Host can rename only their own Player when the game's self-naming setting allows it.
- [x] A Team card allows its assigned players to rename their own Team; the Host can rename any Team.
- [x] The Host can switch a Player between Active and View-only from an individual Player card. Team member status remains managed through People settings.
- [x] Card actions remain independently usable and do not trigger a flip when pressed.

## Comments

- 2026-11-24: Added flipped Player/Team score cards with session-only name changes and Host Player status controls. Permission tests, typecheck, and changed-file formatting checks passed.
