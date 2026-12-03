# 02: Player entry and dark-mode sheet

**What to build:** The new-game Saved players sheet remains readable in iOS dark mode. When adding a Player from ongoing Game Settings → People, a checked-by-default Save Player checkbox appears beside the name field with its label underneath. Checked adds the name to device-local Saved players; unchecked adds it only to the current game. After an add, the checkbox returns to checked. An existing Saved player with the same name does not block adding the Player or create a duplicate.

**Blocked by:** None (can start immediately).

**Status:** ready-for-agent

- [ ] In iOS dark mode, the Saved players sheet background and text use readable theme colors.
- [ ] The Save Player checkbox is initially checked, sits beside the name field, and has “Save Player” beneath it.
- [ ] The checkbox resets to checked after a successful addition.
- [ ] Unchecked adds only to the current game; checked saves a new Saved player when needed.
- [ ] A duplicate Saved player is retained while the game Player is still added successfully.
