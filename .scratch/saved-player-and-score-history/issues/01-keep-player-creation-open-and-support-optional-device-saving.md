# 01: Keep Player creation open and support optional device saving

**What to build:** During setup and during an Ongoing game, a Host can create a Player, choose whether to save that name on the device, and add multiple Players without reopening the creation screen.

**Blocked by:** None (can start immediately)

**Status:** complete

- [x] Setup and in-game creation show a **Save player to device** checkbox that is checked by default.
- [x] Creating with the checkbox unchecked adds a game-only Player without creating a Saved player.
- [x] After successful creation, keep the creation screen open and clear the name field for the next Player.
- [x] If a checked save matches an existing Saved player name, warn and offer **Add existing player to this game**, **Create for this game only**, and **Cancel**.
- [x] Choosing the existing Saved player adds that name to the current game without creating a duplicate Saved player; cancel leaves the current game and Saved players unchanged.
- [x] A duplicate Saved player name does not block creation of a game-only Player.
- [x] Device-level Saved player names retain their existing case-insensitive uniqueness rule.
