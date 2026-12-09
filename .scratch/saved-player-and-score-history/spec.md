# Saved player and Score history refinements

Status: complete
Product scope: Accepted

## Problem statement

Player creation always saves the new name to the device in setup, while in-game player creation does not offer device saving. The app has no dedicated page for managing Saved players. The in-game Score history grid can clip long values and is constrained by rounded-card spacing. Hosts cannot permanently remove a confirmed Score change and its correction history from an Ongoing game.

## Solution

Make device saving optional during player creation, with a default-on checkbox and duplicate-name choices. Add a Players destination between Presets and Join for managing device-level Saved players. Make Score history use the available screen width and size its columns to their longest displayed values. Let Hosts delete confirmed score entries from Ongoing games with confirmation, including their derived correction history.

## Accepted behavior

- During setup and in-game player creation, **Save player to device** starts checked. Unchecking it creates a game-only Player.
- After creating a Player, keep the creation screen open and clear the name field so another Player can be added.
- When a checked save encounters an existing Saved player with the same name, offer to add the existing Saved player to the game, create a game-only Player, or cancel. Preserve the existing Saved player entry.
- The Players page creates, renames, and deletes device-level Saved players. Delete requires confirmation. These changes do not alter existing game rosters or scores.
- Place the Players destination between Presets and Join.
- In-game Score history spans the available screen width, uses square corners, sizes columns to the longest displayed value, and scrolls horizontally when needed.
- A Host may delete a confirmed Score change from its History details while the game is Ongoing. After confirmation, remove that Score change and all derived corrections, then recalculate totals and results.
- Pending scores remain subject to the existing review flow. Past games remain read-only.

## Domain decisions

- Saved players remain device-level reusable entries, separate from Players in a Game session.
- Score deletion is a Host-confirmed exception to score-history retention, alongside Player deletion. See ADR-0016.
- Preserve existing score-history grouping, correction display, and scoring permissions outside the accepted deletion behavior.

## Out of scope

- Changing how Rule presets or game setup rules are stored.
- Renaming or removing Players from existing game rosters through the Saved player manager.
- Deleting pending score proposals through the Score history delete action.
- Editing Score history in Past games.
