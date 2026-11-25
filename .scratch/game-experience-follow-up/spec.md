# Game experience follow-up

Status: ready-for-human
Product scope: Accepted

## Problem Statement

Game setup and play still have friction around keyboard visibility, Saved player selection, score history, navigation, and deleting an Ongoing game. The accepted game-experience refinement already covers independent Table rules and the pinned game header; this follow-up adds the remaining requested behavior and records those existing requirements without duplicating their tickets.

## Solution

Keep focused text inputs visible when the keyboard opens across mobile sheets and the browser-based join flow. Make the setup roster distinct from the device's Saved players, and provide a searchable, sortable picker that remembers the host's local sort choice. Make Score history compact and directly actionable while preserving its round and correction semantics. Use platform-native app navigation and a concise, clickable game header. Let the Host permanently delete an Ongoing game, including a shared game, with explicit confirmation and offline deletion queued until the server accepts it.

## User Stories

1. As a player, I want every focused text input to remain visible when the keyboard opens, including in sheets and the browser-based join flow, so that I can see what I am typing.
2. As a host, I want setup to show only the Players added to this Game session and prompt me to tap **Add Player** when the roster is empty, so that the current roster is clear.
3. As a host, I want to search and sort Saved players by **Most recently used** or **Alphabetical A–Z**, so that I can find participants quickly.
4. As a host, I want the picker to remember my sort choice on this phone and order equal recent-use times alphabetically, so that the list behaves consistently.
5. As a host, I want a created Player saved for future games and added to this Game session, so that I can use a new participant immediately.
6. As a host, I want a Saved player's recent-use time updated only when a Game session is successfully created with that Player, so that abandoned setup does not change sorting.
7. As a player, I want Score history columns to use only the space their content needs, omit the Entry column, and keep existing round grouping, alignment, corrections, and running totals, so that the score sequence is compact and readable.
8. As a person allowed to add a Score change for a Player or Team, I want a plus button under that column's total even before any scores exist, so that I can open the existing scoring flow from Score history.
9. As a player, I want plus buttons only under columns I can update and only while the current game rules allow me to add a score, so that unavailable scoring actions are not shown.
10. As a player, I want **‹ My Games** at the top left of the game header as clickable text without a button background, and leaderboard, share, and settings actions at the top right, so that the header remains compact and clear.
11. As a player, I want the app's bottom menu to use the platform-native navigation appearance, including iOS Liquid Glass where supported and the native Android equivalent, so that navigation feels at home on my device.
12. As a Host, I want to swipe left on an Ongoing game, confirm deletion, and permanently remove the Game session and its game-specific data, so that I can remove a game I no longer need.
13. As a Host of a shared game, I want confirmed deletion to remove the Game session for all participants, so that everyone sees the same game state.
14. As a Host who is offline, I want a confirmed deletion hidden from my Ongoing Games list immediately and kept pending until sync, so that the game is removed locally without losing the deletion request.
15. As a Host, I want a game restored with a clear error only if the server permanently rejects the pending deletion, so that transient connectivity failures do not undo my request.

## Implementation Decisions

- Keep Game session roster Players separate from device-level Saved players. The picker supports multi-select. Creating a Player saves them for future games and adds them to the current setup. Update last-used time only after successful Game session creation; persist the Host's sort choice on that phone and use alphabetical order as the tie-break for equal recent-use times.
- Score history removes the Entry column and sizes Player or Team columns to their content. Preserve round grouping, ordinal alignment, score corrections, and running totals. Render a plus button under a column total only when the current person is allowed to add a Score change for that subject under the current game permissions and scoring state; open the existing scoring flow.
- Keep the pinned game header actions and make **‹ My Games** clickable text without button chrome. The leaderboard, share, and settings actions remain at the right.
- Replace the custom bottom menu with native platform navigation while retaining the app's existing destinations and order. Use iOS Liquid Glass where supported and the platform-native Android equivalent.
- Game deletion is a distinct domain action from Player removal. It is available only to the Host from Ongoing Games, requires explicit confirmation that states a shared game will be removed for everyone, and deletes game-specific data without deleting device-level Saved players. While offline, hide the Game session from the Host's list and keep deletion pending through transient failures. Restore the Game session with a clear error only if the server permanently rejects deletion.
- Keep the existing accepted requirements for independent Table rules and the game header; reference their existing tickets instead of duplicating them. Add/retain tests proving Player Scoring and New Arrivals are independently configurable and that self-renaming and older-score-edit permissions can both remain enabled.

## Testing Decisions

- Add domain behavior tests proving updates to Player Scoring preserve New Arrivals and vice versa, and that self-renaming and direct edits of older scores can both remain enabled.
- Ticket acceptance criteria describe observable behavior. Use the existing device acceptance workflow for native keyboard, navigation, gesture, and layout behavior; do not introduce a broad visual snapshot or mobile UI test harness.

## Out of Scope

- Deleting a device-level Saved player when deleting a Game session.
- Changing score authorization rules beyond hiding actions the current person cannot perform.
- Changing the app's existing bottom-menu destinations or order.
- Changing score-history grouping, ordinal alignment, correction retention, or running-total semantics.

## Related Existing Work

- [Keep Table rules independent](../game-experience-refinements/issues/02-keep-table-rules-independent.md) already includes the requested independent-setting tests; this follow-up does not duplicate that ticket.
- [Pin the game header and use native icons](../game-experience-refinements/issues/09-pin-game-header-and-use-native-icons.md) covers the header placement and actions; ticket 06 in this follow-up adds the requested text-only **‹ My Games** styling after it.
