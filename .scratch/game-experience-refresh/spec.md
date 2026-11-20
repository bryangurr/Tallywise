# Tallywise game experience refresh

Status: ready-for-agent
Product scope: Accepted

## Problem Statement

Tallywise’s main game flows use promotional copy and long forms that compete with the actions people need during game night. My games makes it harder than necessary to resume an ongoing game, game setup collects too many choices on one screen, and score entry, history, review, settings, and sharing are spread across a crowded game screen.

People without the app currently cannot participate in a game from a browser. Shared games also use anonymous identities for hosts even though the new account policy requires hosts of shared games to sign in. These changes need a clear account boundary, while keeping local play and account-free joining available.

## Solution

Simplify My games around starting or resuming a game. Replace the long setup form with a short guided flow, reusable Rule presets, a local Saved player list, and optional team assignment. Rework active game scoring into a simple Score view and a hand-style History grid, with a separate leaderboard, clearer end-game actions, and consolidated People, Table rules, and Adjustments settings.

Allow guests to join and participate from either the app or a browser. The browser invitation page should make the game name and the app/browser choice immediately clear, then provide the same participant capabilities and permission checks as the app. Require a signed-in account to host a shared game; local games and guest joining remain account-free.

## User Stories

1. As a host, I want My games to show ongoing games first, so that I can resume play without scanning promotional content.
2. As a host, I want a prominent Start a game action above the ongoing games, so that I can begin a new session quickly.
3. As a host, I want My games to show no more than the three most recently active ongoing games, so that the screen stays focused.
4. As a host with more than three ongoing games, I want a See all ongoing link, so that older sessions remain accessible.
5. As a host, I want paused games and games awaiting offline review to remain in the ongoing list, so that I can resume them.
6. As a host, I want ongoing games sorted by latest activity, with creation time used for games that have no activity, so that the list reflects what I was playing most recently.
7. As a host, I want each ongoing game card to show only its name and player/team count, so that I can identify a session without extra labels.
8. As a host, I want tapping an ongoing game card to open that game directly, so that resuming takes one action.
9. As a host, I want a brief no-games message when there are no ongoing games, so that the empty list is clear without adding more promotional copy.
10. As a host, I want finished games available through Past games only when finished games exist, so that completed sessions remain accessible without crowding My games.
11. As a host, I want My games to show a loading state before an empty state, so that a delayed load is not mistaken for having no games.
12. As a host, I want the Start a game action available while games load, so that I can start a session without waiting for the list.
13. As a player, I want the bottom navigation to retain its current tabs and destinations while using platform-native glass styling where available, so that navigation feels familiar and native.
14. As a host, I want a new game name to default to “Game Night” plus the local date, so that each session has a useful name without typing.
15. As a host, I want to change or clear the default game name, so that I can use a name that fits the game.
16. As a host, I want game setup split into name, rules, and players/teams steps, so that I can make decisions one group at a time.
17. As a host, I want setup to omit the app’s promotional header and unnecessary copy, so that the form has room for the choices I need.
18. As a host, I want the Rules step to provide a Score or Life choice, so that I can configure the two supported scoring styles quickly.
19. As a host, I want a Score game to ask whether high or low score wins, so that the result rule is explicit.
20. As a host, I want a Score tracker to start at zero with an editable numeric value, so that a game with a different starting score is still easy to configure.
21. As a host, I want a Life game to end at zero and start at 20 lives by default, with an editable numeric starting value, so that common life games need fewer setup steps.
22. As a host, I want to choose no rounds, open-ended rounds, or a fixed count, so that setup supports different ways of keeping score.
23. As a host, I want the fixed-round count to default to five and accept numeric input, so that fixed-round games are quick to configure.
24. As a host, I want an individual game to start with at least one player and allow a one-player game, so that I can use Tallywise alone when needed.
25. As a host, I want team games to start with two named teams and allow reducing to one or adding more, so that team scoring can be configured with little typing.
26. As a host, I want a team game to be valid with at least one team and no players, so that team scores can be recorded without assigning people to teams.
27. As a host, I want to add players to teams only when useful, so that team membership remains optional.
28. As a host, I want to select several Saved players at once, so that I can add returning participants efficiently.
29. As a host, I want to create a player individually and add them to the current game whether or not I save them, so that new participants do not require a comma-separated name list.
30. As a host, I want new players saved to this phone by default with an opt-out checkbox, so that returning participants are quick to select.
31. As a host, I want Saved player names unique on the device, so that identical entries do not make the selection list confusing.
32. As a host, I want to rename or delete Saved players, so that the phone’s reusable list stays accurate.
33. As a host, I want saved-player edits and deletion to leave current and past game rosters unchanged, so that records of played games remain stable.
34. As a host, I want a team’s player picker to create a new player as well as select Saved players, so that I can add the whole team in one place.
35. As a host, I want adding a player to a different team to move that player rather than create a duplicate participant, so that a player belongs to at most one team.
36. As a host, I want team removal to confirm when players are assigned and leave those players unassigned, so that removing a team does not remove participants.
37. As a host, I want Rule presets to store scoring format, win rule, starting value, and round settings without storing game or player names, so that rules can be reused with a new roster.
38. As a host, I want a Rule preset to have its own name, defaulted from the game name when saved, so that rule sets can be named after games such as Uno.
39. As a host, I want loading a Rule preset to replace the current rule choices after confirmation when I have edited them, so that applying a preset is deliberate.
40. As a host, I want loading a preset to leave selected players and a manually entered game name alone, so that preset rules do not unexpectedly replace my roster or title.
41. As a host, I want a generated or empty game name to change to the selected Rule preset name plus the local date, so that a game created from Uno rules is named for Uno.
42. As a host, I want to browse Rule presets in a scrollable list with concise rule summaries, so that I can choose the correct rules before play.
43. As a host, I want an empty preset list to explain that no Rule presets are saved yet, so that the load action is understandable on first use.
44. As a host, I want saving a Rule preset to ask for a separate preset name and return me to setup, so that I can save rules without abandoning the new game.
45. As a host, I want the Presets tab to start, edit, rename, and delete Rule presets, so that existing presets remain manageable.
46. As a host, I want starting a game from the Presets tab to open setup at Rules with that preset loaded and allow returning to the name step, so that I can adjust the generated game name.
47. As a host, I want editing a Rule preset to update it only after Save changes, while preserving its current name, so that an accidental edit does not change reusable rules.
48. As a host, I want preset renaming to update only the preset name, so that it remains separate from a game name.
49. As a host, I want preset deletion to require confirmation with a red Delete action, so that I do not remove a preset accidentally.
50. As a host, I want the active game to open on a simple Score view, so that current totals are immediately visible.
51. As a player, I want a split-pill switch between Score and History, so that I can move between current totals and their history without navigating away.
52. As a host, I want Score view rows to remain in setup order and show only participant/team names and primary totals, so that rows do not jump and remain easy to scan.
53. As a host, I want to record positive or negative score changes with the existing quick adjustments and manual signed entry, so that score entry stays fast and flexible.
54. As a player, I want to submit scores only for myself or my designated team when the game permits it, so that the game’s existing permissions remain enforced.
55. As a host, I want to score any player or team, so that I can keep the game moving for the group.
56. As a player, I want the score-entry sheet to swipe down to close or close with an X, so that I can leave it quickly.
57. As a player, I want a numeric keypad with a visible sign control, so that I can enter a negative change without a full keyboard.
58. As a player, I want a separate podium view with rank, name, and total, so that I can see the leaderboard without adding rankings to Score view.
59. As a player, I want the History grid to show each player/team as a column with horizontally scrollable, pinned names, so that wide games remain understandable.
60. As a player, I want round-based history grouped by round, so that I can follow how each round changed the totals.
61. As a player, I want unrounded history to show one shared chronological sequence, so that the order of score changes is clear.
62. As a player, I want each signed change followed by the resulting running total, so that the grid resembles a handwritten score sheet.
63. As a player, I want explicit zero, no score yet, and Not played to appear differently, so that the history does not confuse missing scores with actual zeros.
64. As a host, I want authorized people to correct older scores from the change entry, so that mistakes can be fixed without making running totals editable.
65. As a player, I want corrections to remain unmarked in the grid until I inspect the entry, so that the History view stays uncluttered.
66. As a player, I want a corrected-score card to show only the original and current values under the label Corrected, so that I can understand the active correction without reading every intermediate revision.
67. As a participant, I want pending score proposals indicated in both scoring views but excluded from confirmed totals, so that I can distinguish proposed from approved scores.
68. As a host, I want to tap a pending indicator to approve or reject the proposal, so that score review happens in context.
69. As a host, I want a single End round action when another round can follow, so that the game advances without several similar buttons.
70. As a host, I want the final fixed round to offer End round and finish game, so that closing the final round leads directly to result confirmation.
71. As a host, I want to end a fixed-round game early after confirming that remaining rounds will be skipped, so that the group can stop when it needs to.
72. As a host, I want End game during an open round to close the round and resolve missing scores before result confirmation, so that the final history is coherent.
73. As a host, I want tiebreak choices in result review instead of separate score-screen buttons, so that the main scoring controls stay simple.
74. As a host, I want settings in a host-only full-screen view with People, Table rules, and Adjustments tabs, so that game management is grouped and accessible.
75. As a host, I want People to open first and each settings tab to have a labeled icon, so that I can identify its contents quickly.
76. As a host, I want pending join requests to appear under People and badge the settings gear, so that I do not miss a request.
77. As a participant, I want the header to show the game name and current round/status without device/share labels or rule summaries, so that I know which game I am in without extra text.
78. As a participant, I want the top controls to include a podium, share, and settings action in that order, so that the main game actions are easy to find.
79. As a participant, I want the share menu to use a native action menu with Show code and Send as text, so that invitation sharing uses familiar platform behavior.
80. As a participant, I want Show code to open a sheet with the invitation code and QR code, so that I can share it in person.
81. As a host, I want to rotate the invitation from the code sheet, so that I can invalidate an old invitation without leaving the game.
82. As a participant, I want Send as text to open the native share sheet with an invitation message, so that I can choose a recipient and messaging app.
83. As a host, I want sharing a local game to publish it before showing invitation options, so that other people can join without resetting the game.
84. As a host, I want a temporary join notification with an action to open People, so that I can respond to a new request quickly.
85. As a participant, I want open joins announced to everyone and approval-required requests announced only to the host, so that notifications match the join policy.
86. As a host, I want to dismiss a request banner while keeping its People badge until the request is handled, so that notifications do not obscure scoring.
87. As a guest, I want to open an invitation in either Tallywise or a browser without being forced to download the app, so that I can participate with the device I have.
88. As a guest, I want the browser invitation page to show the game name, a primary Open in Tallywise action, and a Use web browser link, so that I can choose my preferred path immediately.
89. As a guest, I want the invitation code carried into either path, so that I do not have to re-enter it.
90. As a guest, I want an optional app-store link if Tallywise is unavailable, while retaining browser access, so that installation is never required.
91. As a guest, I want a clear unavailable state for an invalid or expired invitation, so that I know why I cannot join.
92. As a browser participant, I want to join as a Player or Spectator with a display name, so that the browser offers the same participation choices as the app.
93. As a browser participant, I want browser score and name actions to obey game permissions, so that using a browser does not bypass host settings.
94. As a browser participant, I want Score, History, and leaderboard access, so that I can follow a game without installing Tallywise.
95. As a guest, I want Approval required joins to show a waiting state, enter the game when approved, and offer a retry after rejection, so that the request outcome is clear in either client.
96. As a host, I want to create and share games only while signed in, so that shared-game hosting is tied to an account.
97. As a host, I want to keep creating and playing local games without an account, so that local play remains low friction.
98. As a guest, I want to join a shared game without an account, so that hosts can invite people who do not have Tallywise accounts.
99. As an account holder, I want Account to contain only Log in or Log out plus the shared-game account note, so that the screen stays simple.
100. As a host, I want Log in to use email one-time-code sign-in and merge/restore this device’s library, so that the signed-in account retains existing games and presets.
101. As an account holder, I want Log out to keep local games, presets, and Saved players on the device, so that leaving an account does not erase local data.
102. As a product maintainer, I want account-free guest scoring covered in both app and web tests, so that a participant can reliably update scores without an account.

## Implementation Decisions

### My games and app navigation

- Keep the existing bottom tabs and destinations. Use platform-native icons and a native glass-style tab bar where supported. Remove the decorative star symbol everywhere it appears in the app and join website.
- Remove promotional copy from My games and remove the private-preset section from that screen. Keep the Tallywise wordmark without the star, but remove both the online tagline and offline header message there.
- Place the prominent Start a game action before the ongoing-game list in normal scroll content. It is not pinned to the bottom and remains usable while the list loads.
- Show a loading state until sessions and activity timestamps load. Show a small “No games are happening right now” message only after loading completes with no active game.
- Treat any game not confirmed as ongoing, including paused and reconciling games. Show up to three most recently active games; use persisted last-activity time, with creation time for games that have no activity. Show See all ongoing only when more than three exist.
- Ongoing cards show the game name and player/team count only. Tapping a card opens the game. Do not show paused/review/shared/local state on these cards.
- Show Past games only when at least one finished game exists. See all ongoing and Past games open the same simple filtered list. Finished games remain accessible there, not in the main ongoing list.
- Persist creation and last-activity timestamps with each game so list ordering is chronological, including untouched games.

### New game setup, Saved players, and Rule presets

- Remove the global app header and promotional setup copy for both new-game setup and preset editing. Retain task labels and concise conditional instructions.
- Use three setup steps: Game name, Rules, and Players/Teams. Back navigation returns to the previous step, and backing out from the name step returns to the origin screen.
- Default the optional game name to “Game Night M/D/YYYY” using the device’s local date. The user can edit or clear it. If a Rule preset is loaded, use “Preset name M/D/YYYY” only when the name is empty or still generated; preserve a name the user entered.
- The Rules step provides Score or Life. Score selects high or low win rule and has an editable numeric starting value defaulted to zero. Life has an editable numeric starting value defaulted to 20 and an elimination threshold of zero. Both support no rounds, open-ended rounds, and fixed rounds. Fixed rounds default to five and use numeric input.
- Create one tracker per new game: Points for Score and Lives for Life. Do not expose the old custom multi-tracker editor in the new setup flow. Existing games must continue to retain their stored tracker data.
- The Players/Teams step chooses individual or team scoring. Individual games require at least one player; one-player games are valid. Team games require at least one team, default to two teams named Team 1 and Team 2, allow adding or reducing to one, and may start with no players.
- Individual games start with an empty roster and use a multi-select list of Saved players. A new player is entered individually; a checked-by-default Save to this phone option stores it for later, and it joins the current game either way. Saved player names are unique per device. Saved players can be renamed or deleted; deletion is confirmed and never changes current or past game rosters.
- In team mode, each team has an optional Add players action. It opens the Saved player picker and can create a new player in place. A player can belong to at most one team; adding them to another moves them. Removing a populated team requires confirmation and leaves its players unassigned. Teams can remain empty, and a team game can start with no players.
- Rule presets are named reusable rule configurations, separate from game and participant names. They store scoring format, Score/Life, score direction, starting value, and round format/count; they do not store game names, Saved players, team names, or team assignments.
- Save as a private preset appears on the Rules step and opens a separate editable preset-name prompt defaulted to the current game name. Saving leaves the user in setup and shows a brief saved confirmation.
- The Rules header has Back on the left and a preset button on the right. The button opens a scrollable list modal with preset name and a concise summary of scoring format, Score/Life, and rounds. If none exist, show “No rule presets saved yet.”
- Selecting a Rule preset replaces its rule choices. If rule choices were edited, confirm before replacing. Do not overwrite a manually entered game name or player choices. A generated or empty game name changes to the preset name plus local date.
- Retain existing presets and their names, migrate their stored rules into Rule presets, and ignore their old game and roster names in the new flow.
- Keep the Presets tab and its agreed management actions: start a game, edit rules, rename, and delete. Starting opens setup at Rules with the preset loaded and allows Back to the name step. Editing changes the stored preset only on Save changes and keeps its name. Rename updates only the preset name. Deleting requires a confirmation with a red Delete action.

### Active game scoring and history

- Replace the current Scores/History/Review/Controls choice with a split-pill Score/History switch, defaulting to Score. Pending-score review moves to in-context indicators; join requests move to People settings.
- Score view uses stable setup order and shows participant/team names and primary totals only, plus permitted score-entry and pending-review controls. Do not show rank, participation status, or secondary tracker summaries there. Keep Score view permissions: the host can score any participant/team; other players can submit only for themselves or their designated team, subject to game settings.
- Keep the current quick score controls (+/-10, 5, and 1) and manual signed change. Use a draggable score-entry sheet with an X close control. Use a digits-only number pad with a visible sign control so negative values remain easy to enter on both platforms.
- The podium button opens a full-screen leaderboard overlay containing rank, participant/team name, and total only. All players can open it.
- History is a player/team-column grid with participant names pinned across the top and horizontal scrolling for wide games. When rounds are enabled, group entries by round. Without rounds, use one shared chronological ledger, leaving other participants’ cells blank for a score that applies to someone else.
- For each score entry, show the signed change followed by its resulting running total. Keep explicit zero, no score entered, and Not played distinct. Pending proposals appear as separate marked changes and do not affect confirmed totals.
- Only signed change entries are editable; running totals are read-only. Preserve existing score permissions: the host may correct any score, while a non-host may correct only their own score when older edits are allowed and the current scoring mode permits it. Approval-required corrections remain pending.
- Keep the existing score-correction data history. In the grid show only the effective value with no correction marker. Tapping a corrected value opens a card labeled Corrected showing the original and latest value only; intermediate correction steps remain stored but are not shown in that card.
- Show pending-score indicators in both Score and History for all participants. The host can tap an indicator to see and approve/reject the proposal. Until approval, the official displayed total remains unchanged.

### Game actions, settings, and sharing

- Replace the multiple round/finish controls with End round and End game. End round appears only when rounds are enabled and advances to the next round. End game opens result confirmation. Missing scores must be resolved before a round closes; pending submissions must be reviewed.
- On the last fixed round, use one combined End round and finish game action that closes the final round and opens result confirmation. Permit a host to end a fixed-round game early after confirming that remaining rounds are skipped. Ending during an open round closes it and resolves missing scores before result confirmation.
- Move tiebreak choices into result review instead of showing separate tiebreak buttons on the scoring view. Retain the host’s ability to confirm a result, reopen a game, and resolve pending submissions.
- Keep a compact game name and current round/status visible. Remove “At the Table,” “On this Device,” and the win-rule/tracker summary. The top-left action returns to My games. The right-side controls are podium, share, and host-only settings, in that order.
- The host-only gear opens a full-screen settings view with icon-and-label tabs People, Table rules, and Adjustments; People opens first. People contains participants, teams, join requests, and score submitters. Table rules contains pause/resume, score permissions, join policy, self-renaming, and older-score permissions. Adjustments contains win rules, life threshold, and round count.
- The share icon is available to all game members and opens a platform-native action menu with Show code and Send as text. Show code opens a sheet with the invitation code and QR; the host can rotate the code there. Send as text opens the native share sheet prefilled with the invitation message.
- Sharing a local game publishes it before showing invitation options. Because only signed-in accounts can host shared games, prompt an unsigned host to sign in and resume the share action after authentication; do not lose the local game.
- Pending join requests badge the host’s settings gear and appear in People. Show clearable, auto-dismissing join messages: announce an actual Open join to everyone; show an approval request only to the host with a button to open People. Closed joining produces no request message. Clearing the message does not remove the request or badge.

### Browser joining, account access, and compatibility

- Replace the browser invitation landing copy with a compact Tallywise wordmark without the decorative star, the game name, a primary Open in Tallywise action, and a Use web browser link. Keep only “No account needed to join” at the bottom. Remove the promotional text and all decorative star symbols from the mobile and web experiences.
- Carry the invitation code into either the app or browser path. The web page resolves the game name from the invitation. If the app is not installed, retain browser access and show an optional store link without forcing installation. Invalid or expired invitations show a clear unavailable state and no join actions.
- The browser supports the participant experience: join as Player or Spectator, view Score/History and the leaderboard, change a name when allowed, and submit scores only when permitted. Room creation and host settings remain app-only. Browser and app join flows share the same Open, Approval required, and Closed policies.
- Approval-required joiners see a waiting state, enter the game when approved, and see a clear rejected state with a retry option when declined. Apply the same behavior in the app and browser.
- Require a signed-in account to host or share a shared game. Local games remain account-free, and joiners may remain anonymous. Keep email one-time-code login and automatically merge/restore the device’s existing library. The Account screen contains only Log in or Log out and the note: “An account is required to host a shared game. Local games and joining as a guest do not require an account.” Logging out keeps local games, Rule presets, and Saved players on the device; shared hosting and syncing require sign-in.
- Existing local games and score histories remain readable after the new setup flow creates one primary tracker by default. New setup choices must not discard historical data from games created under older rules.

## Testing Decisions

- Good tests verify behavior a player or host can observe: who can join, which scores become official or pending, what totals and histories show, and how local data survives sign-in/out. Avoid assertions about component structure, database columns, or internal helper call order unless needed to enforce a public contract.
- The primary integration seam is the existing server-backed join, score, and review flow. Add thin client-level behavior checks to verify that both mobile and browser guests reach that shared behavior correctly. The agreed test scope explicitly covers account-free guest scoring from both app and web.
- Cover host-only scoring denial for guests, direct authorized submissions, approval-required pending submissions, host approval/rejection, and confirmed totals remaining unchanged until approval. Also verify guests can join without accounts while a host must be signed in to create/share a shared game; local game creation and data retention remain account-free.
- Test join policies and invitation outcomes: Open, Approval required, Closed, invalid/expired code, app handoff, browser code carry-through, pending approval, rejection/retry, and spectator access.
- Test My games loading versus empty state, three-game limit, latest-activity ordering including untouched games, see-all/past-game filtering, and tap-to-resume behavior.
- Test setup defaults and transitions: local-date game name, preset-derived name behavior, Score/Life defaults and numeric editing, round defaults, one-player individual game, team game with no players, team creation/removal, optional assignment, player movement, and saved-player persistence/uniqueness.
- Test Rule preset save/load/edit/rename/delete behavior, including confirmation before overwriting edited rules and preservation of game name/player choices.
- Test score history for round grouping, chronological unrounded order, signed changes and running totals, blank versus explicit zero versus Not played, pending proposals, correction display of original/latest values, and allowed correction permissions.
- Test end-round/end-game behavior for no-round, open-ended, fixed-final, early fixed-game finish, missing scores, pending submissions, and tiebreak review.
- Existing test prior art is in the domain rule suite, server API integration suite, and client storage/session suite. The repository has no mobile or browser UI test harness today; use the approved server-backed integration seam plus focused client-level checks rather than introducing broad visual snapshot coverage in this spec.

## Out of Scope

- Creating or hosting a new game from the browser.
- Host game settings and administration from the browser.
- Requiring accounts for local games or guest joiners.
- Changing team score-submit permissions, server authorization rules, or offline reconciliation beyond the behaviors required by the new views and account boundary.
- Removing the existing Rules preset management actions; their behavior is defined above, but a separate visual redesign of the Presets tab is not included.
- Redesigning unrelated Join, Account, or Settings features beyond the interactions explicitly described here.

## Further Notes

- The agreed test seam is the server-backed join/score/review flow with thin mobile and browser client checks. There is no existing app/web UI test harness.
- The new host account requirement deliberately changes part of ADR-0005, which currently allows guests to host shared games. Update that decision record during implementation to require signed-in hosts while preserving account-free joining and local play.
- The glossary now defines Ongoing game, Saved player, Rule preset, and Team using the agreed distinctions.
- No implementation or test changes have been made as part of writing this spec.
