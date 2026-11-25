# Game experience refinements

Status: ready-for-agent
Product scope: Accepted

## Problem Statement

The current game experience makes preset management harder than necessary, can recreate a player when a guest joins, and does not keep independent table rules independent in the interface. Player management requires a separate rename action and cannot permanently remove an individual player from an ongoing game. The score-entry interface shifts when controls are pressed, and the History layout does not make each player's sequence easy to follow. Some controls use decorative symbols instead of native platform icons, and the game header takes up space with information the host does not want while playing.

## Solution

Refine preset, join, player-management, score-entry, History, and active-game navigation flows. Use a remembered card/list switcher for presets, link joiners to existing roster players with approval only for identities already claimed, preserve independent settings, and let hosts edit or permanently remove a player from an ongoing game. Make scoring controls stable and concise, display each player's score sequence vertically with entries aligned by ordinal position, use native icons and dismissible slide-up sheets, and keep a compact pinned header containing only the requested game actions.

## User Stories

1. As a host, I want a pencil icon on each Rule preset card, so that I can open that preset's edit page directly.
2. As a host, I want to rename a Rule preset from its edit page, so that its reusable name stays with its rules.
3. As a host, I want a trash icon in the top-right corner of a preset's edit page, so that deletion is available where I edit the preset.
4. As a host, I want preset deletion to require confirmation, so that an accidental tap does not remove a reusable Rule preset.
5. As a host, I want a pill switcher with native card and list icons on the Presets tab, so that I can choose the layout that is easiest to scan.
6. As a host, I want the Presets tab to remember my last card or list choice on this device, so that my preferred layout is ready next time.
7. As a guest joining a game, I want to choose an existing player from the roster or enter a name for a new player, so that I can use the identity the host already created for me.
8. As a guest, I want to link to an unclaimed roster player without claim-specific host approval, so that I can begin participating without creating a duplicate player.
9. As a guest, I want a claim for a player already linked to another identity to require host approval, so that one player identity is not silently reassigned.
10. As a guest, I want the game's Join policy to apply independently of player claims, so that Open, Approval required, and Closed admission continue to govern entry to the game.
11. As a host, I want changing Player Scoring to leave New Arrivals unchanged, so that editing one rule does not silently change another.
12. As a host, I want changing New Arrivals to leave Player Scoring unchanged, so that join choices and scoring permissions remain independent.
13. As a host, I want each setting's own choices to remain mutually exclusive, so that Player Scoring cannot be both Host Only and Direct at once.
14. As a host, I want to enable both player self-renaming and direct edits of older scores, so that those independent permissions can be combined.
15. As a host, I want Primary Tracker hidden when Points is the only available choice, so that Adjustments does not present a control with no effect.
16. As a host of a game with multiple trackers, I want to choose its Primary Tracker, so that result calculation remains configurable where there is a real choice.
17. As a host, I want the People list to show player cards with a pencil icon, so that I can quickly identify and edit a player.
18. As a host, I want the player pencil to open a slide-up editor, so that player details are manageable without leaving People.
19. As a host, I want a player's name to save automatically as I edit it, so that I do not need a separate Rename button.
20. As a host, I want to set a player to Active or View-only, so that I can change whether they participate in scoring while keeping their game record.
21. As a host, I want a red trash icon in the top-right corner of the player editor, so that permanent removal is distinct from changing participation.
22. As a host, I want player deletion to show the exact confirmation “<player>'s scores will be permanently deleted from this game. This cannot be undone.”, so that the consequence is clear before I proceed.
23. As a host, I want deletion to remove the player and their individual score entries from this ongoing game, so that the game no longer includes that player or their scores.
24. As a host, I want deleting a player from a game to leave the device's Saved player entry intact, so that I can add them to a future game.
25. As a host, I want a player's team assignment removed when I delete that player, while keeping scores owned by the team, so that other team members' results remain intact.
26. As a host, I want individual totals and the current result calculation to reflect a deleted player's removed scores, so that the game reflects its remaining roster.
27. As a host, I want the score-entry interface to remain in the same position when I press an adjustment control, so that scoring does not shift the rest of the page.
28. As a player, I want the same quick score adjustments as the host—−10, −5, −1, +1, +5, and +10—so that I can submit a change without extra steps.
29. As a player, I want negative quick adjustments shown in red, so that their direction is clear.
30. As a player entering a manual score change, I want the negative sign control to turn red when selected, so that the selected direction is clear.
31. As a player, I want the score-entry page to show only the player's name, current score, score change, sign control, quick adjustment buttons, and record-score buttons, so that I can focus on entering a score.
32. As a player, I want each History column to show a player's name, then each signed score change and its resulting total prefixed with “=” on successive lines (for example, “+10” followed by “=10”), so that the score sequence reads vertically.
33. As a player, I want each player's first score entry aligned with every other player's first entry, and each following entry aligned by its position in that player's sequence, so that the columns can be compared without a shared cross-player timestamp order.
34. As a player, I want blank space in a column when another player has an entry at that position and I do not, so that later entries remain aligned by sequence position.
35. As a player, I want a total shown at the bottom of each History column, so that the current total is easy to find after the entries.
36. As a player, I want round-scored History to remain grouped by round, with entries aligned by position within the round, so that the round structure stays clear.
37. As a player, I want a pinned in-game header with “‹ My Games” on the left and Podium, Share, and Settings icons on the right, so that those actions remain available while I scroll.
38. As a player, I want the in-game header to omit the game name and round status, so that it contains only the requested buttons.
39. As a player, I want all game-interface decoration to use native platform icons rather than emoji or decorative Unicode symbols, so that the interface feels native on iOS and Android.
40. As a player, I want player, game, and Rule preset names to accept any characters, including emoji, so that names remain under the user's control.
41. As a player, I want slide-up sheets to close by dragging down, so that I can dismiss them with a familiar gesture.
42. As a player, I want editable slide-up sheets to show a native X at top left and a native checkmark at top right, so that closing and completing an edit are clear.
43. As a player, I want the X and drag-down gesture to warn me only when unsaved changes would be lost, so that I can close sheets without unnecessary prompts.

## Implementation Decisions

- Keep Rule presets as reusable rule configurations separate from Game sessions and Saved players. The preset card's pencil opens its edit page; rename and deletion live there. Preserve the existing explicit Save changes behavior for preset-rule edits and existing confirmation for deletion.
- Put the card/list control on the Presets tab, use platform-native card and list symbols, and persist the selected layout on the device.
- Keep player claims separate from game admission. A joiner can select an existing roster Player or enter a name for a new Player. Claim-specific host approval is required only when the roster Player is already claimed by another identity. Open, Approval required, and Closed Join policies still apply independently.
- Preserve a selection's identity when entering the join flow; do not treat matching display text alone as proof that a joiner owns a claimed player's scoring identity.
- Store and update each Table rules setting independently. Values within a single choice setting remain mutually exclusive; the self-renaming and older-score-edit permissions are independent booleans and may both be enabled.
- Hide Primary Tracker in Adjustments when only one tracker is available. Keep the control when multiple trackers are available, and preserve each game's existing primary tracker behavior.
- The player editor is a slide-up sheet with a name field and Active/View-only participation choice. Name edits save automatically. The red trash action is separate from participation changes and requires confirmation using the exact user-provided sentence, substituting the player's name for “<player>”.
- Player deletion is available during an ongoing game. It permanently removes the game participant and that player's individual score entries from the game, and recalculates affected individual totals/results. It does not delete the corresponding device-level Saved player. In team games, remove the player from the roster/team assignment but preserve score entries that belong to the Team.
- Use native platform icons for app-provided controls throughout the mobile and join experiences. Do not use emoji or decorative Unicode symbols in interface chrome. Do not filter or reject characters in player names, game names, or Rule preset names.
- Keep slide-up sheets draggable to dismiss. Use a native X at top left and checkmark at top right on editable sheets; X and drag-down request confirmation only when unsaved changes could be lost. The player name autosaves, so it has no pending name edit to discard.
- Keep the active-game header sticky while scrolling. It contains only the “‹ My Games” action on the left and Podium, Share, and Settings icons on the right, in that order. Omit the game name and round/status from this header.
- The score-entry experience presents the same −10, −5, −1, +1, +5, and +10 quick adjustments to hosts and players. Use red for negative quick adjustments and for the negative sign while selected. Pressing any quick adjustment must not cause the layout to move.
- Limit score-entry content to player name, current score, score change, sign control, quick adjustment controls, and record-score controls. Keep other explanatory or promotional copy out of this surface.
- History retains separate player/team columns and the existing round groups when rounds are enabled. Within each round, align a player's first score entry with every other player's first entry; without rounds, align entries by their ordinal position in each player's own sequence rather than by global event time. Each score entry shows the signed change and then the resulting running total prefixed with “=” on the next line; missing positions remain blank. Show each column's current total at its bottom.
- A score correction remains a revision of its existing score entry, not a new ordinal entry. Continue to show the effective score and running total under existing correction display rules.

## Testing Decisions

- Good tests assert observable outcomes: who can claim a Player, who can join, which settings remain unchanged, which records are removed, what totals and History show, and what controls remain visible or stable. Avoid assertions about component structure or internal call order.
- Use the existing domain behavior tests for claim states, independently patched Table rules, player removal, individual total/result recalculation, and History ordering/alignment.
- Use the existing server API test seam to verify server-enforced claim and mutation permissions, including that already-claimed identities require host approval while unclaimed roster identities do not require claim-specific approval.
- Use the existing iOS and Android device-acceptance checklist with a host and second device to inspect preset card/list behavior, edit and delete confirmation, native sheet gestures and icons, pinned header controls, score-entry layout stability and content, and History alignment and totals.
- Do not introduce a broad visual snapshot or mobile UI test harness as part of this scope; the repository currently uses domain/server/client Vitest suites and manual device acceptance for native interactions.

## Out of Scope

- Changing the general Rule preset data model, setup flow, or the fields stored by a preset.
- Deleting a Saved player from the device as a side effect of removing them from one game.
- Removing a Team's scores when one of its players is removed; team scores belong to the Team.
- Requiring claim approval for an unclaimed roster Player, independently of the game's Join policy.
- Changing scoring authorization beyond the already-supported Player Scoring choices.
- Redesigning unrelated game settings, account flows, or the overall game color and typography system.
- Filtering emoji or other Unicode characters from user-provided player, game, or Rule preset names.
- Building a new automated mobile UI test harness.

## Further Notes

- This follow-up refines the completed game-experience refresh and does not reopen unrelated work from that feature.
- Where this follow-up changes earlier game-experience-refresh decisions, it takes precedence for preset management controls, player claim approval, Table rules independence, player removal, score-entry content, History alignment, native sheet controls, and the active-game header.
- The current ADR for host-confirmed player claims must be qualified: approval applies to an already-claimed Player, while the game's Join policy remains a separate gate.
- The current score-history retention decision has a narrow exception: confirmed score history is retained for corrections, but a host-confirmed player deletion permanently removes that player's individual score entries from that Game session.
- The player deletion confirmation is intentionally irreversible and applies to one Game session. The device-level Saved player remains available for future games.
