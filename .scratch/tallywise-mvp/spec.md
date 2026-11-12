# Tallywise MVP product and build plan

Status: Accepted

## Goal

Build an iOS and Android scorekeeper for casual tabletop groups. A host can begin on one device, save the game, and turn it into a shared game without losing its history. Guests can host or join; accounts are optional for cross-device access. The first release uses configurable integer trackers and explicit win rules, without a custom rules language.

## Game setup and presets

- Quick setup defaults to a local individual high-score game, one tracker starting at zero, and no rounds. The host can change these choices before play.
- A game scores either individual players or teams. A player belongs to at most one team in that game; team totals belong to the team.
- Each tracker has a name and a shared integer starting value. Signed changes and negative totals are allowed. One tracker is primary for the calculated result; other trackers remain available for play and display.
- A private preset can save player or team names, trackers, round settings, and a win rule. Starting a game copies those settings into a separate session. Later preset edits do not change existing games. The host can choose a different primary tracker for one session without changing the preset.
- Team score submitters are assigned for each game, not inherited from presets. The designated submitter must belong to that team, and the host can change the designation. The host can always score for any player or team. If a team has no submitter, only the host can submit for it until reassignment.
- During play, the host can change the primary tracker, win rule, and planned number of future rounds. The app previews result or elimination changes and records the change. Completed rounds are never removed by reducing the planned count.

## Rounds and score entry

- A game can have no rounds, an open-ended sequence of rounds, or a fixed round count. The host alone advances rounds and may add a tiebreak round after the planned final round.
- In a round, each player or team has one signed change per tracker. For example, taking three damage on a life tracker is entered as `-3`, not as the new life total. The primary round score is required; secondary trackers may be left blank.
- Before advancing, the host sees an alert naming each active player or team missing a primary round score. Cancel keeps the round open. Continue records an explicit zero for each missing score. Locally known pending submissions for that round must be approved or rejected before advancing.
- Players can revise a pending submission until host approval; the host reviews its latest value, and earlier revisions remain in history. A host score is official immediately and bypasses approval. A player entry that differs from a host-entered score for the same round and tracker is a correction request requiring approval, even in direct mode.
- In direct mode, a player can revise their own latest submission on each tracker without approval while its round remains open. In a game without rounds, this applies to the latest submission on each tracker until the game ends. Earlier or closed-round corrections require host approval by default. The host can enable direct edits of older scores per game; this setting is off by default.
- A host can correct prior scores directly. Players may propose prior-round corrections for approval. If the host confirms the game's end with pending corrections, an alert gives the count and warns that continuing closes all of them as rejected.
- Score history exists even when rounds are off. Corrections preserve the original confirmed entry. Everyone in the game, including spectators, can inspect score changes, pending and rejected entries, and corrections with clear status labels.

## Results and game lifecycle

- The primary tracker calculates a suggested result. The host confirms the end; until then the game remains active. The host can reopen a confirmed game, correct it, and confirm a new result while retaining the previous confirmation in history. The host may confirm no winner for an abandoned game.
- High score and low score compare eligible final primary totals. Equal winning totals produce co-winners. The host can correct scores or play another round before confirming, and can confirm co-winners.
- In a target game without rounds, the first player or team to reach or pass the target is the calculated winner. Accepted player submissions retain their submission time for this purpose, regardless of approval time. If offline records make first arrival uncertain, the host chooses a winner or co-winners. The leaderboard still sorts by current score and marks the calculated winner.
- For a target game without rounds, the host may instead choose the highest current primary score. If that score is tied, the host can confirm co-winners or the first to reach that score. Other named winner changes require a score correction.
- In a round-scored target game, every played round gives participants a scoring opportunity. The target is a benchmark; highest final primary total wins even if no one reached the target. Ties follow the co-winner rule.
- A last-standing game uses the primary life tracker. A player or team is eliminated when life reaches or falls below a threshold, default zero. A different threshold is in advanced settings and can change mid-game, with a preview of newly affected participants. Eliminated participants remain visible but do not receive future round prompts or submit scores. Raising life alone does not restore them.
- Host restoration is allowed by default and can be disabled or enabled in advanced settings, including during play. If allowed, the host can restore an eliminated player or team with a life value above the threshold. Changing away from last standing lifts scoring restrictions while preserving elimination history; switching back restores previous elimination status unless the host explicitly restored the participant.
- For a tiebreak round, the host chooses whether all active participants or only tied leaders play. If only tied leaders play, only they can win through that round.
- A player or team joining after rounds have begun has earlier rounds marked `Not played`, distinct from zero. They are ineligible for the final result until the host fills those rounds or explicitly allows late-entry eligibility. An eligible late entrant is compared using actual cumulative totals, without averaging.

## Shared games and access

- A local game can become shared during play with its participants, settings, scores, rounds, and history intact. Shared games persist for host resumption.
- Joining uses a QR code, short code, or app link. An installed app opens the game directly. Without the app, the link shows install links and the short code for use after installation. The host can rotate invitations without ejecting existing participants. Invitations stop admitting new people when a game ends and resume under the current policy if it is reopened.
- Join policy is Open, Approval required, or Closed. Pending join requests have no leaderboard access. Closed blocks new entrants but allows existing participants to reconnect or transfer their existing player place to a replacement device.
- A person may join as a scored player or as a spectator. A spectator sees the game but has no player score, team membership, or winner eligibility. The same join policy applies to spectators, and the host can later assign one to a player place.
- A player remains distinct from their device and account. Claiming an existing player name from a preset or transferring a guest's existing place to a new device requires host confirmation, even under Open joining. A host can also play as an individual or team member.
- In team games the host assigns a new player to exactly one team. An unassigned player can view scores but cannot submit. The host can move players between teams during play; past scores stay with their teams, and a moved submitter loses the old team's designation.
- Players may rename themselves during play if the host enables self-naming; the host can correct names. The host can also make an individual player view-only. A player or host must explicitly mark a departure; disconnection alone leaves the player active and the host can score for them. A departed individual player's history remains, but they are excluded from the result until the host reinstates them.
- The host chooses host-only scoring, direct player submissions, or approval-required submissions. Player submissions are limited to their own individual score or their designated team's score, subject to per-player permissions. The host can change scoring mode during play; new rules apply to future submissions, confirmed scores stay confirmed, and pending submissions still need a decision.
- Every game member, including view-only players and spectators, can see the confirmed leaderboard and a separate provisional leaderboard reflecting pending changes. Approval makes a pending change official; rejection removes it from the provisional total. Pausing stops score changes by host and players while allowing the host to review submissions and manage the game.

## Offline play, sync, and accounts

- Local games and the host's shared-game state persist in Expo SQLite. Host actions use a durable queue across app restarts and unique operation IDs for replay without duplication. The host can score, advance rounds, pause, change settings, and confirm the end offline.
- Online players may submit to the server while the host device is offline. Direct submissions become official and update server-connected leaderboards; approval-mode submissions remain pending. Other devices show that the host is offline and stay on the last host-synced round and settings until reconciliation.
- When the host reconnects with divergent state, new player submissions pause. Nonconflicting scores merge. For each conflicting round score, the host can choose the host-device or server value, or accept all host-device values. Pending scores for locally closed rounds, and submissions made under stale server settings after an offline pause or end, are presented for review or rejection. Superseded official values remain in score history. After resolution, all devices receive the reconciled state.
- Only one active host device controls a shared game. An account owner may switch or force a takeover on another device, with a warning about unsynced data on the old device. If the old device later returns, its queue does not replay automatically and remains available for review. An account-synced local game likewise has one active editing device.
- Guests may host and join without an account. Optional accounts use email one-time codes. Signing in to a new or existing account carries over guest presets, saved local and shared games, memberships, and permissions without replacing existing account items. Account access enables cross-device sync; guest access on another device requires host confirmation to reclaim an existing player place.
- Supabase Postgres, Auth, and Realtime hold shared and account data. Server-checked mutations and row-level security enforce permissions. Offline queuing and reconciliation belong to the app.

## Build sequence

1. Build the local game model, score history, result calculation, rounds, quick setup, presets, and SQLite persistence.
2. Add anonymous guest identity, account sign-in, shared-game persistence, join methods and policies, server permissions, and live leaderboards.
3. Add submission review, provisional totals, player and team permissions, host controls, and game completion and reopening.
4. Add the durable offline queue, one-device editing, reconciling divergent rounds and settings, and account data migration.
5. Verify the acceptance scenarios below on iOS and Android before the MVP release.

## Acceptance scenarios

- Start a quick local game; score with high, low, target, and last-standing rules; confirm co-winners and no-winner outcomes; reopen and correct a result.
- Save and reuse a preset with multiple trackers and optional rounds; change a session's primary tracker and win rule without altering the preset.
- Run open-ended and fixed-round games, including missing-score warnings, explicit zeros, late entrants, correction approval, and both kinds of tiebreak round.
- Join through QR, short code, and app link under Open, Approval required, and Closed policies; verify spectator and view-only access, team assignment, and existing-player claim confirmation.
- Verify direct submissions, pending edits, provisional totals, approval, rejection, score history, and per-player and team submission permissions.
- Score and advance rounds on the host phone offline, restart, and reconnect while players submit to the server; resolve conflicts and verify each operation appears once.
- Pause, change settings, and confirm an end offline; reconcile submissions made against the last synced server state.
- Resume and take over saved games across signed-in devices; merge guest data into a new or existing account without losing game ownership or player identity.

## Reference decisions

See [the glossary](../../GLOSSARY.md) and [architecture decisions](../../docs/adr/) for the agreed terminology and reasons behind durable product choices.
