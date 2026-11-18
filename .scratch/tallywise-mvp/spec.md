# Tallywise MVP product and build plan

Status: ready-for-agent
Product scope: Accepted

## Problem Statement

Casual tabletop groups need a fast way to keep scores without forcing every player to install an app or create an account before play. Existing sessions must survive interruptions, support several kinds of games, and remain understandable when players submit scores from their own phones or when the host loses connectivity. The group needs a reliable record of scores, corrections, and results without setting up a custom rules system.

## Solution

Build an iOS and Android scorekeeper in which a host can start locally, save a game, and turn it into a shared game without losing its history. Guests can host or join, while optional accounts carry saved games and presets across devices. Configurable integer trackers, rounds, score review, and four explicit win rules cover common tabletop games. The host remains the sole administrator and confirms each result.

## User Stories

1. As a host, I want quick setup to start with a usable local individual game, so that my group can begin scoring immediately.
2. As a host, I want to choose individual or team scoring, so that scores belong to the right participants.
3. As a host, I want to name multiple integer trackers, so that I can record scores and other game quantities together.
4. As a host, I want to set a shared starting value for each tracker, so that life and other nonzero totals start correctly.
5. As a host, I want signed score changes and negative totals, so that the scorekeeper fits games that use penalties or damage.
6. As a host, I want to choose the primary tracker, so that the calculated result uses the right quantity.
7. As a host, I want to save a private game preset with players or teams, trackers, rounds, and a win rule, so that I can reuse a setup.
8. As a host, I want a game created from a preset to keep its own settings, so that later preset edits do not change play already underway.
9. As a host, I want to change a session's primary tracker without editing its preset, so that one game can use a different result tracker.
10. As a host, I want to change the primary tracker, win rule, or future round count during play after seeing the effect, so that I can correct setup mistakes.
11. As a team member, I want exactly one team assignment in a game, so that my scoring permissions are clear.
12. As a host, I want to choose and replace one team score submitter per team, so that each team has an accountable scorer.
13. As a host, I want to enter scores for any player or team, so that play continues when a submitter is absent.
14. As a host, I want to score with no rounds, open-ended rounds, or a fixed round count, so that the app fits different games.
15. As a scorer, I want one signed score change per tracker and round, so that a round has a clear value for each participant.
16. As a host, I want to see who lacks a primary round score before advancing, so that I do not overlook a participant.
17. As a host, I want to continue past the missing-score warning by recording explicit zeros, so that the round can advance when scores are absent.
18. As a host, I want to advance each round myself, so that the group finishes scoring together.
19. As a host, I want to add a tiebreak round for everyone or only the tied leaders, so that the group can choose how to settle a tie.
20. As a player, I want to revise a pending submission before approval, so that I can correct a mistake without creating another request.
21. As a host, I want to review the latest pending value and its earlier revisions, so that I can make an informed decision.
22. As a player in direct mode, I want to revise my latest score on each tracker during an open round, so that I can fix a recent mistake promptly.
23. As a player, I want to request a correction to an older or closed-round score, so that a mistake can still be resolved.
24. As a host, I want to correct prior scores directly, so that the recorded totals reflect play.
25. As a participant, I want score history to retain original entries and corrections, so that I can understand a changed total.
26. As a host, I want high-score and low-score win rules, so that the app can identify the relevant leader when play ends.
27. As a host, I want a target race to identify the first player or team to reach or pass the target, so that order matters when rounds are off.
28. As a host, I want a round-scored target game to compare final totals after everyone has scored, so that all participants get equal opportunities.
29. As a host, I want a last-standing rule with an elimination threshold, so that life-based games can identify survivors.
30. As a host, I want the default elimination threshold to be zero and other values in advanced settings, so that common games are quick to configure.
31. As a host, I want to preview who a threshold change would eliminate, so that a mid-game adjustment is deliberate.
32. As a host, I want an advanced setting for restoration and an explicit restore action, so that I can return a participant to play when allowed.
33. As an eliminated participant, I want my scores to remain visible without future score prompts, so that the game record stays clear.
34. As a host, I want co-winners or no winner where appropriate, so that the result matches how the game ended.
35. As a host, I want to choose the highest current score instead of first arrival in a target race, so that later scoring can determine the result when our group prefers it.
36. As a host, I want uncertain first-arrival order after offline play to be flagged, so that I can resolve it rather than trust an unreliable timestamp.
37. As a host, I want to confirm the game end myself, so that a calculated leader does not end play automatically.
38. As a host, I want to reopen a confirmed game while retaining its earlier result in history, so that I can correct a mistake.
39. As a host, I want to finish with a warning about pending corrections and reject them if I continue, so that the final result has a defined review state.
40. As a host, I want to turn a local game into a shared game during play, so that people can join without resetting scores.
41. As a player, I want to join through a QR code, short code, or app link, so that I can use the easiest method available.
42. As a person without the app, I want a join link to show install links and the game code, so that I can join after installing.
43. As a host, I want Open, Approval required, and Closed join policies, so that I can control new entry.
44. As a host, I want to rotate invitations without removing current participants, so that an old link can stop admitting people.
45. As a spectator, I want to join without a score or winner eligibility, so that I can follow the game without affecting it.
46. As a view-only player, I want to see the leaderboard without submitting scores, so that I can participate without managing entry.
47. As a host, I want to confirm claims to an existing player name or a replacement device, so that no one takes another player's scoring permissions by name alone.
48. As a host, I want to assign and move players between teams while keeping past scores with their teams, so that roster changes do not rewrite results.
49. As a player, I want to change my name when the host allows it, so that my displayed name stays accurate.
50. As a host, I want to make individual players view-only and edit their names, so that I can manage participation.
51. As a player, I want departure to be explicit rather than triggered by disconnection, so that a dropped connection does not remove me from play.
52. As a host, I want to reinstate a departed player with their history intact, so that an accidental departure is recoverable.
53. As a host, I want host-only, direct, or approval-required scoring modes, so that I can choose the right review level for a game.
54. As a player, I want to submit only for myself or my designated team, so that other scores remain protected.
55. As a host, I want to change scoring mode during play for future submissions, so that permissions can adapt without rewriting confirmed scores.
56. As a participant, I want confirmed and provisional leaderboards to be distinct, so that I know which totals are official.
57. As a spectator, I want to see the leaderboard and score history, so that I can follow and understand the game.
58. As a host, I want to pause scoring while retaining review and management controls, so that play can stop cleanly.
59. As a host, I want to keep scoring, advancing rounds, changing settings, and ending a game offline across app restarts, so that connectivity does not stop play.
60. As an online player, I want to submit while the host phone is offline, so that my own connection remains useful.
61. As a participant, I want to see that the host is offline and which round and settings are last synced, so that I understand why my view differs.
62. As a host, I want nonconflicting offline and server scores to merge and conflicting scores to be reviewable, so that reconnection preserves valid play.
63. As a host, I want to accept all host-device values or choose per conflicting score, so that I can resolve discrepancies efficiently.
64. As a host, I want stale submissions after an offline pause, setting change, round closure, or game end surfaced for review, so that they receive an explicit outcome.
65. As a host, I want one active editing device and a takeover path, so that two devices cannot silently diverge.
66. As a guest, I want to host and join without an account, so that account setup never delays a game.
67. As a guest, I want my presets, saved games, memberships, and permissions to follow me when I sign in, so that I can continue on another device.
68. As an account holder, I want guest items merged without replacing my existing items, so that signing in preserves both collections.
69. As an account holder, I want email one-time code sign-in, so that I can recover my games without managing a password.
70. As a host, I want saved shared games to remain available for later resumption, so that a long game can continue another day.
71. As a late entrant, I want missed earlier rounds marked Not played rather than zero, so that my history accurately shows when I joined.
72. As a host, I want to decide whether a late entrant is result-eligible and compare actual totals, so that our group can include them deliberately.
73. As a participant, I want score changes that were superseded during reconciliation to remain in history, so that official totals are explainable.
74. As a host, I want invitations to stop admitting new people after confirmation and resume if I reopen, so that the finished game remains readable without new entrants.

## Implementation Decisions

### Game setup and presets

- Quick setup defaults to a local individual high-score game, one tracker starting at zero, and no rounds. The host can change these choices before play.
- A game scores either individual players or teams. A player belongs to at most one team in that game; team totals belong to the team.
- Each tracker has a name and a shared integer starting value. Signed changes and negative totals are allowed. One tracker is primary for the calculated result; other trackers remain available for play and display.
- A private preset can save player or team names, trackers, round settings, and a win rule. Starting a game copies those settings into a separate session. Later preset edits do not change existing games. The host can choose a different primary tracker for one session without changing the preset.
- Team score submitters are assigned for each game, not inherited from presets. The designated submitter must belong to that team, and the host can change the designation. The host can always score for any player or team. If a team has no submitter, only the host can submit for it until reassignment.
- During play, the host can change the primary tracker, win rule, and planned number of future rounds. The app previews result or elimination changes and records the change. Completed rounds are never removed by reducing the planned count.

### Rounds and score entry

- A game can have no rounds, an open-ended sequence of rounds, or a fixed round count. The host alone advances rounds and may add a tiebreak round after the planned final round.
- In a round, each player or team has one signed change per tracker. For example, taking three damage on a life tracker is entered as `-3`, not as the new life total. The primary round score is required; secondary trackers may be left blank.
- Before advancing, the host sees an alert naming each active player or team missing a primary round score. Cancel keeps the round open. Continue records an explicit zero for each missing score. Locally known pending submissions for that round must be approved or rejected before advancing.
- Players can revise a pending submission until host approval; the host reviews its latest value, and earlier revisions remain in history. A host score is official immediately and bypasses approval. A player entry that differs from a host-entered score for the same round and tracker is a correction request requiring approval, even in direct mode.
- In direct mode, a player can revise their own latest submission on each tracker without approval while its round remains open. In a game without rounds, this applies to the latest submission on each tracker until the game ends. Earlier or closed-round corrections require host approval by default. The host can enable direct edits of older scores per game; this setting is off by default.
- A host can correct prior scores directly. Players may propose prior-round corrections for approval. If the host confirms the game's end with pending corrections, an alert gives the count and warns that continuing closes all of them as rejected.
- Score history exists even when rounds are off. Corrections preserve the original confirmed entry. Everyone in the game, including spectators, can inspect score changes, pending and rejected entries, and corrections with clear status labels.

### Results and game lifecycle

- The primary tracker calculates a suggested result. The host confirms the end; until then the game remains active. The host can reopen a confirmed game, correct it, and confirm a new result while retaining the previous confirmation in history. The host may confirm no winner for an abandoned game.
- High score and low score compare eligible final primary totals. Equal winning totals produce co-winners. The host can correct scores or play another round before confirming, and can confirm co-winners.
- In a target game without rounds, the first player or team to reach or pass the target is the calculated winner. Accepted player submissions retain their submission time for this purpose, regardless of approval time. If offline records make first arrival uncertain, the host chooses a winner or co-winners. The leaderboard still sorts by current score and marks the calculated winner.
- For a target game without rounds, the host may instead choose the highest current primary score. If that score is tied, the host can confirm co-winners or the first to reach that score. Other named winner changes require a score correction.
- In a round-scored target game, every played round gives participants a scoring opportunity. The target is a benchmark; highest final primary total wins even if no one reached the target. Ties follow the co-winner rule.
- A last-standing game uses the primary life tracker. A player or team is eliminated when life reaches or falls below a threshold, default zero. A different threshold is in advanced settings and can change mid-game, with a preview of newly affected participants. Eliminated participants remain visible but do not receive future round prompts or submit scores. Raising life alone does not restore them.
- Host restoration is allowed by default and can be disabled or enabled in advanced settings, including during play. If allowed, the host can restore an eliminated player or team with a life value above the threshold. Changing away from last standing lifts scoring restrictions while preserving elimination history; switching back restores previous elimination status unless the host explicitly restored the participant.
- For a tiebreak round, the host chooses whether all active participants or only tied leaders play. If only tied leaders play, only they can win through that round.
- A player or team joining after rounds have begun has earlier rounds marked `Not played`, distinct from zero. They are ineligible for the final result until the host fills those rounds or explicitly allows late-entry eligibility. An eligible late entrant is compared using actual cumulative totals, without averaging.

### Shared games and access

- A local game can become shared during play with its participants, settings, scores, rounds, and history intact. Shared games persist for host resumption.
- Joining uses a QR code, short code, or app link. An installed app opens the game directly. Without the app, the link shows install links and the short code for use after installation. The host can rotate invitations without ejecting existing participants. Invitations stop admitting new people when a game ends and resume under the current policy if it is reopened.
- Join policy is Open, Approval required, or Closed. Pending join requests have no leaderboard access. Closed blocks new entrants but allows existing participants to reconnect or transfer their existing player place to a replacement device.
- A person may join as a scored player or as a spectator. A spectator sees the game but has no player score, team membership, or winner eligibility. The same join policy applies to spectators, and the host can later assign one to a player place.
- A player remains distinct from their device and account. Claiming an existing player name from a preset or transferring a guest's existing place to a new device requires host confirmation, even under Open joining. A host can also play as an individual or team member.
- In team games the host assigns a new player to exactly one team. An unassigned player can view scores but cannot submit. The host can move players between teams during play; past scores stay with their teams, and a moved submitter loses the old team's designation.
- Players may rename themselves during play if the host enables self-naming; the host can correct names. The host can also make an individual player view-only. A player or host must explicitly mark a departure; disconnection alone leaves the player active and the host can score for them. A departed individual player's history remains, but they are excluded from the result until the host reinstates them.
- The host chooses host-only scoring, direct player submissions, or approval-required submissions. Player submissions are limited to their own individual score or their designated team's score, subject to per-player permissions. The host can change scoring mode during play; new rules apply to future submissions, confirmed scores stay confirmed, and pending submissions still need a decision.
- Every game member, including view-only players and spectators, can see the confirmed leaderboard and a separate provisional leaderboard reflecting pending changes. Approval makes a pending change official; rejection removes it from the provisional total. Pausing stops score changes by host and players while allowing the host to review submissions and manage the game.

### Offline play, sync, and accounts

- Local games and the host's shared-game state persist in Expo SQLite. Host actions use a durable queue across app restarts and unique operation IDs for replay without duplication. The host can score, advance rounds, pause, change settings, and confirm the end offline.
- Online players may submit to the server while the host device is offline. Direct submissions become official and update server-connected leaderboards; approval-mode submissions remain pending. Other devices show that the host is offline and stay on the last host-synced round and settings until reconciliation.
- When the host reconnects with divergent state, new player submissions pause. Nonconflicting scores merge. For each conflicting round score, the host can choose the host-device or server value, or accept all host-device values. Pending scores for locally closed rounds, and submissions made under stale server settings after an offline pause or end, are presented for review or rejection. Superseded official values remain in score history. After resolution, all devices receive the reconciled state.
- Only one active host device controls a shared game. An account owner may switch or force a takeover on another device, with a warning about unsynced data on the old device. If the old device later returns, its queue does not replay automatically and remains available for review. An account-synced local game likewise has one active editing device.
- Guests may host and join without an account. Optional accounts use email one-time codes. Signing in to a new or existing account carries over guest presets, saved local and shared games, memberships, and permissions without replacing existing account items. Account access enables cross-device sync; guest access on another device requires host confirmation to reclaim an existing player place.
- Supabase Postgres, Auth, and Realtime hold shared and account data. Server-checked mutations and row-level security enforce permissions. Offline queuing and reconciliation belong to the app.

### Build sequence

1. Build the local game model, score history, result calculation, rounds, quick setup, presets, and SQLite persistence.
2. Add anonymous guest identity, account sign-in, shared-game persistence, join methods and policies, server permissions, and live leaderboards.
3. Add submission review, provisional totals, player and team permissions, host controls, and game completion and reopening.
4. Add the durable offline queue, one-device editing, reconciling divergent rounds and settings, and account data migration.
5. Verify the acceptance scenarios below on iOS and Android before the MVP release.

## Testing Decisions

- Good tests exercise behavior visible through game operations, leaderboards, histories, and permissions. They assert outcomes after actions, restarts, and reconnects rather than internal tables, helper functions, or queue ordering details.
- The primary test seam is the highest app-facing set of GameSession operations: create or resume, join, submit or correct a score, review a submission, advance a round, change settings, pause or resume, confirm or reopen a result, and subscribe to the resulting state. Exercise that seam with the real rule engine and persistence where practical; simulate network loss, app restart, and distinct host and player identities at the boundary.
- Test the scoring and result rules, session and preset behavior, round progression, join and permission checks, approval workflow, local persistence, offline replay and reconciliation, and account migration. Server permission tests must verify that unauthorized mutations fail even when a client bypasses the UI.
- Add a small set of iOS and Android user-flow checks for QR, short code, and app-link joining; spectator and view-only leaderboards; and the confirmed versus provisional display. Use integration scenarios for the durable queue, one-active-editor takeover, and exactly-once replay.
- There is no application code or existing test suite in this repository, so there is no local test prior art or established seam to reuse. The proposed game-operation boundary is the first shared seam for implementation and tests.

### Behavior scenarios

- Start a quick local game; score with high, low, target, and last-standing rules; confirm co-winners and no-winner outcomes; reopen and correct a result.
- Save and reuse a preset with multiple trackers and optional rounds; change a session's primary tracker and win rule without altering the preset.
- Run open-ended and fixed-round games, including missing-score warnings, explicit zeros, late entrants, correction approval, and both kinds of tiebreak round.
- Join through QR, short code, and app link under Open, Approval required, and Closed policies; verify spectator and view-only access, team assignment, and existing-player claim confirmation.
- Verify direct submissions, pending edits, provisional totals, approval, rejection, score history, and per-player and team submission permissions.
- Score and advance rounds on the host phone offline, restart, and reconnect while players submit to the server; resolve conflicts and verify each operation appears once.
- Pause, change settings, and confirm an end offline; reconcile submissions made against the last synced server state.
- Resume and take over saved games across signed-in devices; merge guest data into a new or existing account without losing game ownership or player identity.

## Out of Scope

- A custom rules language or arbitrary automatic win-condition scripting.
- Decimal tracker values.
- A public preset library; presets remain private to their owner.
- Mandatory accounts for hosting, joining, or spectating.
- Full web gameplay; the web join fallback only helps people install the app and retain the short code.
- Multiple hosts or simultaneous active editors for one game.
- Automatic game-end confirmation or an unrestricted host choice of a named winner outside the agreed target-game exception.

## Further Notes

The product scope was confirmed in conversation before this spec was prepared for implementation. See [the glossary](../../GLOSSARY.md) and [architecture decisions](../../docs/adr/) for the agreed terminology and reasons behind durable product choices. A separate data-structure draft exists in the workspace; its unconfirmed schema details should not override this spec or the decisions.
