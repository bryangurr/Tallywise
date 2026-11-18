# Tallywise data structure design

This design follows the MVP spec, glossary, and ADRs. It treats a **game preset** as reusable setup and a **game session** as an independent play record. Presets are copied when a session starts, so later preset edits cannot change an existing game.

## 1. Core model

```text
Identity ──< Game membership ── Player ──< Team assignment history
                                │
Game session ──< Teams          └── Spectator membership
      │
      ├──< Trackers
      ├──< Rounds ──< Round participants
      ├──< Score slots ──< Score versions ──< Submission revisions
      ├──< Result confirmations ──< Result winners
      ├──< Game events
      ├──< Invitations and join requests
      └── Active editor device

Identity ──< Game presets
Identity ──< Device registrations

Local SQLite:
  replicated game state + durable operation outbox + reconciliation records
```

Use UUIDs for record IDs. Keep score, permission, and result history as durable records. Current game settings and current score values can be stored as convenient projections, but the history remains the source for explaining how they were reached.

## 2. Identities and devices

### `identities`

Represents the person using Tallywise, independently of a player place in any game.

| Field | Type | Purpose |
|---|---|---|
| `id` | UUID | Tallywise identity |
| `kind` | enum: `guest`, `account` | Whether the identity is a guest or signed-in account |
| `auth_user_id` | UUID, nullable, unique | Supabase Auth user, when available |
| `merged_into_identity_id` | UUID, nullable | Prior guest identity after account merge |
| `created_at` | timestamp | Identity creation time |
| `updated_at` | timestamp | Last identity update |

A guest identity can later be linked or merged into an account identity. A player is still a game-specific scoring identity; merging identities must not collapse player places or rewrite score history.

### `devices`

| Field | Type | Purpose |
|---|---|---|
| `id` | UUID | App installation/device identity |
| `identity_id` | UUID | Current owning or signed-in identity |
| `platform` | enum: `ios`, `android` | Device platform |
| `created_at` | timestamp | Registration time |
| `last_seen_at` | timestamp, nullable | Last contact |

A device is never itself a player or host. Shared games use the active-editor record below to determine which host device may submit host operations.

## 3. Game presets

### `game_presets`

| Field | Type | Purpose |
|---|---|---|
| `id` | UUID | Preset ID |
| `owner_identity_id` | UUID | Preset owner |
| `name` | text | User-facing preset name |
| `game_type` | enum: `individual`, `team` | Score/result ownership |
| `round_mode` | enum: `none`, `open_ended`, `fixed` | Round setup |
| `planned_round_count` | integer, nullable | Required for fixed mode |
| `win_rule` | enum: `high_score`, `low_score`, `target`, `last_standing` | Result rule |
| `target_value` | integer, nullable | Target benchmark |
| `target_result_mode` | enum: `first_to_target`, `highest_score` | For target games without rounds |
| `primary_tracker_id` | UUID | Preset's primary tracker |
| `elimination_threshold` | integer, nullable | Last-standing setting |
| `allow_restoration` | boolean | Whether eliminated participants may be restored |
| `allow_late_entry_eligibility` | boolean | Default policy for late entrants |
| `created_at`, `updated_at` | timestamps | Audit fields |

### `preset_trackers`

`id`, `preset_id`, `name`, `starting_value`, `sort_order`.

### `preset_participants`

`id`, `preset_id`, `kind` (`player` or `team`), `name`, `sort_order`.

### `preset_team_members`

`preset_team_id`, `preset_player_id`.

Preset team membership is only a seed for a new game. Team score submitters are assigned in the game session, not stored in the preset.

## 4. Game sessions and settings

### `game_sessions`

| Field | Type | Purpose |
|---|---|---|
| `id` | UUID | Game session ID |
| `owner_identity_id` | UUID | Account or guest that owns/resumes the game |
| `host_identity_id` | UUID | Current host identity |
| `created_from_preset_id` | UUID, nullable | Source preset for provenance |
| `sharing_state` | enum: `local`, `shared` | Whether other people can join |
| `game_type` | enum: `individual`, `team` | Score and result ownership |
| `lifecycle_state` | enum: `active`, `confirmed` | Whether the host has confirmed an outcome |
| `join_policy` | enum: `open`, `approval_required`, `closed` | Admission policy |
| `scoring_mode` | enum: `host_only`, `direct`, `approval_required` | Default player submission policy |
| `round_mode` | enum: `none`, `open_ended`, `fixed` | Round configuration |
| `planned_round_count` | integer, nullable | Current planned count |
| `current_round_id` | UUID, nullable | Open round, if any |
| `win_rule` | enum: `high_score`, `low_score`, `target`, `last_standing` | Current result rule |
| `target_value` | integer, nullable | Target benchmark |
| `target_result_mode` | enum: `first_to_target`, `highest_score` | Target games without rounds |
| `primary_tracker_id` | UUID | Current result tracker |
| `elimination_threshold` | integer, nullable | Last-standing threshold |
| `allow_restoration` | boolean | Current restoration policy |
| `allow_late_entry_eligibility` | boolean | Current late-entry policy |
| `allow_direct_older_score_edits` | boolean | Defaults off |
| `allow_player_self_naming` | boolean | Whether players may rename themselves |
| `is_paused` | boolean | Pausing stops score changes, not host review/management |
| `confirmed_at` | timestamp, nullable | Current confirmation time |
| `server_revision` | integer | Server state version for sync |
| `created_at`, `updated_at` | timestamps | Audit fields |

Use a separate `game_settings_history` table or `game_events` entries for changes to settings. The current fields above are a projection of the latest settings. Changing the primary tracker, win rule, planned rounds, or elimination settings should add an event with the prior value and new value.

### `game_trackers`

`id`, `game_id`, `name`, `starting_value`, `sort_order`, `created_at`.

Keep the primary tracker on the session as `primary_tracker_id`; enforce that it references a tracker belonging to the same game. A session's tracker rows are copied from its preset or created from quick setup.

## 5. Players, teams, and membership

### `game_players`

A player is a scoring place in one game, not an identity or device.

| Field | Type | Purpose |
|---|---|---|
| `id` | UUID | Player place ID |
| `game_id` | UUID | Parent session |
| `name` | text | Current display name |
| `status` | enum: `active`, `view_only`, `departed` | Current participation state |
| `is_eliminated` | boolean | Current last-standing projection |
| `eliminated_at` | timestamp, nullable | Elimination time |
| `restored_at` | timestamp, nullable | Explicit restoration time |
| `joined_at` | timestamp | Join time |
| `created_from_preset_player_id` | UUID, nullable | Seeded player provenance |
| `sort_order` | integer | Display order |

A connection loss does not change `status`. Departure and restoration are explicit actions and should be recorded in game history.

### `game_teams`

`id`, `game_id`, `name`, `status` (`active`, `departed`), `sort_order`, `created_at`.

### `team_memberships`

Tracks current team assignment and assignment history.

| Field | Type | Purpose |
|---|---|---|
| `id` | UUID | Assignment record |
| `game_id` | UUID | Parent session |
| `player_id` | UUID | Player place |
| `team_id` | UUID | Assigned team |
| `started_at` | timestamp | Assignment start |
| `ended_at` | timestamp, nullable | Assignment end |

Enforce at most one current team assignment per player and game. A player may have no team while unassigned. Past score records continue to refer to the team that earned them.

### `team_score_submitters`

One current designated submitter per team: `game_id`, `team_id`, `player_id`, `assigned_at`, `assigned_by_identity_id`.

The designated player must be a current member of the team. Moving that player off the team clears the old designation. Host submissions bypass this designation.

### `game_memberships`

Associates a person using the app with a game role or player place.

| Field | Type | Purpose |
|---|---|---|
| `id` | UUID | Membership ID |
| `game_id` | UUID | Game session |
| `identity_id` | UUID | Guest or account identity |
| `role` | enum: `host`, `player`, `spectator` | Membership role |
| `player_id` | UUID, nullable | Set for player membership |
| `status` | enum: `pending`, `active`, `left`, `revoked` | Membership state |
| `joined_at` | timestamp, nullable | Admission time |
| `created_at` | timestamp | Request or membership creation |

A spectator has no `player_id`, team membership, score, or result eligibility. Pending join requests have no game leaderboard access.

### `player_submission_permissions`

Optional per-player override: `game_id`, `player_id`, `can_submit`, `updated_at`, `updated_by_identity_id`.

The host can always score for any player or team. Otherwise, the current scoring mode and player/team permissions determine whether a submission is allowed.

### `player_claim_requests`

For a person requesting an existing player place, including a place seeded from a preset or a guest place being transferred to another device.

Fields: `id`, `game_id`, `requesting_identity_id`, `player_id`, `source` (`preset_claim`, `device_transfer`), `status` (`pending`, `approved`, `rejected`), `requested_at`, `decided_at`, `decided_by_identity_id`.

Names are not sufficient evidence to claim an existing player place; the host's decision is explicit.

## 6. Rounds and participation

### `game_rounds`

| Field | Type | Purpose |
|---|---|---|
| `id` | UUID | Round ID |
| `game_id` | UUID | Parent game |
| `round_number` | integer | Sequential number |
| `kind` | enum: `regular`, `tiebreak` | Round type |
| `status` | enum: `open`, `closed` | Whether score entry is open |
| `tiebreak_scope` | enum: `all_active`, `tied_leaders`, nullable | Tiebreak participants |
| `started_at`, `closed_at` | timestamps | Round lifecycle |
| `created_by_identity_id` | UUID | Host |

A fixed game’s planned count is a setting, not a hard limit on `game_rounds`, since the host may add a tiebreak round. Lowering the planned count never removes completed rounds.

### `round_participants`

`id`, `round_id`, `scoring_subject_id`, `participation_status` (`eligible`, `not_played`, `excluded`).

Use `not_played` for rounds before a late entrant joined. Do not represent that state as a zero score. In a tied-leaders tiebreak, only the selected tied leaders are eligible to win through that round.

An explicit zero is represented by a score record with value `0`.

## 7. Scores and score history

Scores belong to a **scoring subject**: either one player in an individual game or one team in a team game.

### `scoring_subjects`

`id`, `game_id`, `kind` (`player`, `team`), `player_id` nullable, `team_id` nullable.

Enforce exactly one of `player_id` or `team_id` and enforce consistency with `game_type`. This gives score rows one foreign key instead of a fragile polymorphic player/team reference.

### `score_slots`

Represents one score position for a scoring subject, tracker, and optional round.

| Field | Type | Purpose |
|---|---|---|
| `id` | UUID | Score slot ID |
| `game_id` | UUID | Parent game |
| `scoring_subject_id` | UUID | Player or team receiving the score |
| `tracker_id` | UUID | Tracker being changed |
| `round_id` | UUID, nullable | Null when the game has no rounds |
| `current_confirmed_version_id` | UUID, nullable | Effective official version |
| `current_pending_version_id` | UUID, nullable | Current pending proposal, if any |
| `created_at` | timestamp | Slot creation |

Uniqueness: one slot per `(scoring_subject, tracker, round)`; for no-round games, one per `(scoring_subject, tracker, null)`. Store the signed change in the version, not the resulting total. Totals are starting value plus effective confirmed changes.

### `score_versions`

Append-only versions for the slot.

| Field | Type | Purpose |
|---|---|---|
| `id` | UUID | Score version ID |
| `score_slot_id` | UUID | Score slot |
| `value` | integer | Signed change, not cumulative total |
| `status` | enum: `pending`, `confirmed`, `rejected`, `superseded` | Review/effect state |
| `submitted_by_identity_id` | UUID | Guest, account, or host |
| `submitted_by_player_id` | UUID, nullable | Player place, if a player submitted |
| `submission_kind` | enum: `host`, `player`, `system` | Source |
| `submitted_at` | timestamp | Original submission time |
| `server_received_at` | timestamp, nullable | Server arrival time |
| `decided_at` | timestamp, nullable | Approval/rejection time |
| `decided_by_identity_id` | UUID, nullable | Host decision maker |
| `replaces_version_id` | UUID, nullable | Prior version being corrected |
| `operation_id` | UUID | Idempotent operation identifier |

The `submitted_at` timestamp is preserved when an approval-required submission is approved. This supports first-to-target calculation based on submission time rather than approval time. If offline records make arrival order uncertain, store an ambiguity flag in the calculated result.

Host scores are confirmed immediately. Player changes under approval-required rules are pending. A player change that differs from a host-entered value for the same slot is a correction request and requires approval even in direct mode. Corrections create new versions; they do not overwrite the old one.

### `score_submission_revisions`

Preserves edits made while a submission is pending.

Fields: `id`, `score_version_id`, `revision_number`, `value`, `edited_by_identity_id`, `edited_at`, `operation_id`.

The pending score version points to or contains the latest value for review. Earlier revision rows remain visible in score history.

### `score_status_history`

Optional if every transition is represented by a `game_event`. Otherwise: `id`, `score_version_id`, `prior_status`, `new_status`, `changed_by_identity_id`, `changed_at`, `reason`.

The confirmed leaderboard sums current confirmed versions. The provisional leaderboard applies current pending versions as proposed, alongside confirmed values. Rejected and superseded versions remain inspectable but do not affect either total.

## 8. Results and lifecycle

### `result_confirmations`

One row for each host confirmation, including confirmations after reopening.

| Field | Type | Purpose |
|---|---|---|
| `id` | UUID | Confirmation ID |
| `game_id` | UUID | Parent session |
| `sequence_number` | integer | Confirmation order |
| `result_kind` | enum: `winner`, `co_winners`, `no_winner` | Confirmed outcome |
| `selection_basis` | enum: `calculated`, `host_selected`, `abandoned` | Why this outcome was recorded |
| `calculated_result_snapshot` | JSON | Calculation and relevant score snapshot |
| `confirmed_at` | timestamp | Confirmation time |
| `confirmed_by_identity_id` | UUID | Host |
| `reopened_at` | timestamp, nullable | When this confirmation was superseded by reopening |
| `reopened_by_identity_id` | UUID, nullable | Host who reopened |

### `result_winners`

`result_confirmation_id`, `scoring_subject_id`, `winner_order`.

This supports one winner or co-winners and allows `no_winner` to have no winner rows. Result confirmation records remain after reopening; the latest unreopened confirmation is the current confirmed result.

For target games without rounds, the calculated result records whether the host used first-to-target or highest-score behavior. Ties may be confirmed as co-winners or, where permitted, first to reach the tied score. Named winner changes outside those permitted choices require score correction.

## 9. Joining and invitations

### `game_invitations`

`id`, `game_id`, `code_hash`, `generation`, `created_by_identity_id`, `created_at`, `revoked_at`, `expires_at`.

Store only a hash for short codes or link tokens. Rotating invitations revokes the old invitation generation but does not affect existing memberships. Invitations admit people only while the game is accepting new members; reopening resumes the current policy.

### `game_join_requests`

`id`, `game_id`, `identity_id`, `requested_role` (`player`, `spectator`), `requested_name`, `status` (`pending`, `approved`, `rejected`, `cancelled`), `requested_at`, `decided_at`, `decided_by_identity_id`.

Do not grant leaderboard access until approval under the `approval_required` policy.

## 10. Game events and idempotency

### `game_events`

An append-only audit and sync stream for actions not fully represented by score versions or result confirmations.

| Field | Type | Purpose |
|---|---|---|
| `id` | UUID | Event ID |
| `game_id` | UUID | Parent game |
| `operation_id` | UUID, unique per game | Idempotent operation key |
| `actor_identity_id` | UUID, nullable | Person responsible |
| `actor_device_id` | UUID, nullable | Device that created it |
| `event_type` | enum/text | e.g. `settings_changed`, `round_advanced`, `player_departed`, `player_restored`, `game_paused`, `game_reopened`, `team_changed` |
| `payload` | JSON | Before/after values and action details |
| `client_created_at` | timestamp | Device time |
| `server_received_at` | timestamp, nullable | Server arrival time |
| `server_sequence` | integer, nullable | Canonical server order |

Use a unique `operation_id` for every queued host operation and accepted player submission. Replaying the same operation must not duplicate a score, round, setting change, or result.

For events that affect current state, update the relevant projection in the same transaction as inserting the event.

## 11. Active editor and offline reconciliation

### `game_editors`

| Field | Type | Purpose |
|---|---|---|
| `game_id` | UUID | Game session |
| `active_device_id` | UUID | Current host editor device |
| `epoch` | integer | Increments on handoff or takeover |
| `claimed_by_identity_id` | UUID | Owner/host who activated it |
| `claimed_at` | timestamp | Claim time |
| `last_heartbeat_at` | timestamp | Device liveness |

Every queued host operation carries the epoch under which it was created. After a takeover, an old device's operations remain available for review but are not replayed automatically.

### `reconciliation_batches`

`id`, `game_id`, `host_device_id`, `started_at`, `completed_at`, `status` (`review_required`, `resolved`), `host_local_revision`, `server_revision`.

### `reconciliation_conflicts`

`id`, `batch_id`, `conflict_kind` (`score`, `closed_round_submission`, `stale_settings_submission`, `other`), `subject_id`, `host_value`, `server_value`, `resolution` (`keep_host`, `keep_server`, `accept_host_batch`, `keep_submission`, `reject_submission`), `resolved_by_identity_id`, `resolved_at`.

Store conflict references and resolution decisions; keep both original and superseded score versions. Pause new player submissions during reconciliation, merge nonconflicting scores automatically, and require host resolution for conflicts and stale submissions.

## 12. Local SQLite structure

The local database should contain:

- A replica of the game, settings, trackers, players, teams, rounds, score slots/versions, results, invitations, and visible membership data.
- `outbox_operations`: `operation_id`, `game_id`, `device_id`, `editor_epoch`, `operation_type`, `payload`, `created_at`, `sync_state` (`queued`, `sent`, `acknowledged`, `review_required`, `rejected`).
- `sync_cursors`: `game_id`, `last_server_revision`, `last_server_sequence`, `last_synced_at`.
- `local_reconciliation_state`: pending batch IDs and local conflict metadata.
- A durable guest identity and local presets/saved games.

Commit each host action and its outbox operation in one SQLite transaction. A restart should preserve both the visible state and the unsent operation. On account sign-in, merge guest presets, games, memberships, and permissions while preserving existing account records.

## 13. Constraints and derived values

Enforce these rules in both database validation and server-checked mutations:

- A game has exactly one primary tracker belonging to that game.
- Individual games score players; team games score teams.
- A player belongs to at most one team at a time in a game.
- A team submitter is a current player on that team.
- A spectator has no player place.
- A player submission is limited to that player's own score or designated team score, and must satisfy game and player permissions.
- A round-scored game has at most one open round; only the host advances it.
- A score row is one signed integer change per subject, tracker, and round slot.
- Changing a team assignment never moves old scores to the new team.
- Eliminated participants remain visible and have no future round prompts; restoration is explicit.
- Confirmed result winners and score versions are retained after reopening or correction.
- Pending and rejected submissions do not change confirmed totals.
- A player who joined late has `not_played` rounds until filled or explicitly made eligible.

Calculated totals and results are derived from tracker starting values, current confirmed score versions, participation eligibility, round rules, and the current win rule. They can be cached for display, but should be reproducible from the durable records.

## 14. Storage split

Use **Supabase Postgres, Auth, and Realtime** for shared games, memberships, server permissions, account data, and canonical revisions. Use **Expo SQLite** for local games, the host's shared-game replica, and the durable operation outbox. Server mutations validate identity and permission; row-level security limits access. The app handles offline replay and reconciliation. This matches the storage and authorization decisions in the ADRs.

The spec leaves some implementation choices open, such as the exact Supabase Auth representation for guest identities and whether game events are stored as typed tables or a JSON-backed event stream. Those choices do not change the entity boundaries or history requirements above.

## 15. UML diagrams

These Mermaid diagrams show the main domain relationships. They are intentionally split into focused views; field-level database details and constraints remain in the sections above. Multiplicities describe the domain model, and composition indicates records owned by a game or preset.

### 15.1 Game setup

```mermaid
classDiagram
    class GamePreset {
        +UUID id
        +UUID ownerIdentityId
        +string name
        +GameType gameType
        +RoundMode roundMode
        +int plannedRoundCount
        +WinRule winRule
        +int targetValue
    }
    class PresetTracker {
        +UUID id
        +string name
        +int startingValue
        +int sortOrder
    }
    class PresetParticipant {
        +UUID id
        +ParticipantKind kind
        +string name
    }
    class PresetTeamMember {
        +UUID presetTeamId
        +UUID presetPlayerId
    }
    class GameSession {
        +UUID id
        +GameType gameType
        +RoundMode roundMode
        +GameLifecycle lifecycleState
        +WinRule winRule
        +UUID primaryTrackerId
        +boolean isPaused
    }
    class GameTracker {
        +UUID id
        +string name
        +int startingValue
        +int sortOrder
    }
    class Player {
        +UUID id
        +string name
        +PlayerStatus status
        +boolean isEliminated
        +datetime joinedAt
    }
    class Team {
        +UUID id
        +string name
        +TeamStatus status
    }
    class TeamMembership {
        +UUID id
        +datetime startedAt
        +datetime endedAt
    }
    class TeamScoreSubmitter {
        +UUID playerId
        +datetime assignedAt
    }
    class GameRound {
        +UUID id
        +int roundNumber
        +RoundKind kind
        +RoundStatus status
        +TiebreakScope tiebreakScope
    }
    class RoundParticipant {
        +UUID id
        +ParticipationStatus status
    }

    GamePreset "1" *-- "1..*" PresetTracker : defines
    GamePreset "1" *-- "0..*" PresetParticipant : seeds
    PresetTeamMember "0..*" --> "1" PresetParticipant : team player
    GamePreset "1" --> "1" PresetTracker : primary tracker
    GameSession "0..*" --> "0..1" GamePreset : created from
    GameSession "1" *-- "1..*" GameTracker : copies
    GameSession "1" *-- "0..*" Player : includes
    GameSession "1" *-- "0..*" Team : includes
    GameSession "1" *-- "0..*" GameRound : records
    Player "1" --> "0..*" TeamMembership : assignment history
    Team "1" --> "0..*" TeamMembership : membership history
    Team "1" --> "0..1" TeamScoreSubmitter : designates
    TeamScoreSubmitter "0..*" --> "1" Player : submitter
    GameRound "1" *-- "0..*" RoundParticipant : tracks
```

`GameType`, `RoundMode`, `WinRule`, `GameLifecycle`, `ParticipantKind`, `PlayerStatus`, `TeamStatus`, `RoundKind`, `RoundStatus`, `TiebreakScope`, and `ParticipationStatus` are enums described in the data structure sections.

### 15.2 People and access

```mermaid
classDiagram
    class Identity {
        +UUID id
        +IdentityKind kind
        +UUID authUserId
        +UUID mergedIntoIdentityId
    }
    class Device {
        +UUID id
        +string platform
        +datetime lastSeenAt
    }
    class GameSession {
        +UUID id
        +JoinPolicy joinPolicy
        +SharingState sharingState
    }
    class GameMembership {
        +UUID id
        +MembershipRole role
        +MembershipStatus status
        +datetime joinedAt
    }
    class Player {
        +UUID id
        +string name
        +PlayerStatus status
    }
    class PlayerSubmissionPermission {
        +boolean canSubmit
        +datetime updatedAt
    }
    class GameInvitation {
        +UUID id
        +string codeHash
        +int generation
        +datetime revokedAt
        +datetime expiresAt
    }
    class GameJoinRequest {
        +UUID id
        +MembershipRole requestedRole
        +string requestedName
        +RequestStatus status
    }
    class PlayerClaimRequest {
        +UUID id
        +ClaimSource source
        +RequestStatus status
    }

    Identity "1" *-- "0..*" Device : uses
    Identity "1" -- "0..*" GameMembership : joins
    GameSession "1" *-- "0..*" GameMembership : grants access
    GameMembership "0..*" --> "0..1" Player : represents
    Player "1" --> "0..1" PlayerSubmissionPermission : may override
    GameSession "1" *-- "0..*" GameInvitation : issues
    GameSession "1" *-- "0..*" GameJoinRequest : receives
    Identity "1" --> "0..*" GameJoinRequest : requests
    GameSession "1" *-- "0..*" PlayerClaimRequest : receives
    Identity "1" --> "0..*" PlayerClaimRequest : requests
    PlayerClaimRequest "0..*" --> "1" Player : claims
```

`IdentityKind`, `JoinPolicy`, `SharingState`, `MembershipRole`, `MembershipStatus`, `PlayerStatus`, `RequestStatus`, and `ClaimSource` are enums. A spectator membership has no associated `Player`; a pending join request does not grant game access.

### 15.3 Scoring and results

```mermaid
classDiagram
    class GameSession {
        +UUID id
        +WinRule winRule
        +UUID primaryTrackerId
        +int targetValue
    }
    class ScoringSubject {
        +UUID id
        +SubjectKind kind
        +UUID playerId
        +UUID teamId
    }
    class GameTracker {
        +UUID id
        +string name
        +int startingValue
    }
    class GameRound {
        +UUID id
        +int roundNumber
        +RoundKind kind
        +RoundStatus status
    }
    class RoundParticipant {
        +UUID id
        +ParticipationStatus status
    }
    class ScoreSlot {
        +UUID id
        +UUID roundId
        +UUID currentConfirmedVersionId
        +UUID currentPendingVersionId
    }
    class ScoreVersion {
        +UUID id
        +int value
        +ScoreStatus status
        +datetime submittedAt
        +datetime serverReceivedAt
        +UUID replacesVersionId
        +UUID operationId
    }
    class SubmissionRevision {
        +UUID id
        +int revisionNumber
        +int value
        +datetime editedAt
    }
    class ResultConfirmation {
        +UUID id
        +int sequenceNumber
        +ResultKind resultKind
        +SelectionBasis selectionBasis
        +datetime confirmedAt
        +datetime reopenedAt
    }
    class ResultWinner {
        +UUID resultConfirmationId
        +int winnerOrder
    }

    GameSession "1" *-- "1..*" ScoringSubject : scores
    GameSession "1" *-- "1..*" GameTracker : defines
    GameSession "1" *-- "0..*" GameRound : contains
    GameSession "1" *-- "0..*" ResultConfirmation : confirms
    ScoringSubject "1" *-- "0..*" ScoreSlot : has
    GameTracker "1" --> "0..*" ScoreSlot : measures
    GameRound "0..1" --> "0..*" ScoreSlot : groups
    GameRound "1" *-- "0..*" RoundParticipant : tracks eligibility
    RoundParticipant "0..*" --> "1" ScoringSubject : identifies
    ScoreSlot "1" *-- "0..*" ScoreVersion : preserves history
    ScoreVersion "1" *-- "0..*" SubmissionRevision : records edits
    ResultConfirmation "1" *-- "0..*" ResultWinner : records
    ResultWinner "0..*" --> "1" ScoringSubject : names
```

`SubjectKind`, `RoundKind`, `RoundStatus`, `ParticipationStatus`, `ScoreStatus`, `ResultKind`, and `SelectionBasis` are enums. A `ScoreSlot` has at most one current confirmed version and one current pending version; its prior versions remain available for history.

### 15.4 Offline sync and reconciliation

```mermaid
classDiagram
    class Identity {
        +UUID id
    }
    class Device {
        +UUID id
        +string platform
    }
    class GameSession {
        +UUID id
        +int serverRevision
    }
    class GameEditor {
        +UUID activeDeviceId
        +int epoch
        +datetime claimedAt
        +datetime lastHeartbeatAt
    }
    class GameEvent {
        +UUID id
        +UUID operationId
        +string eventType
        +JSON payload
        +datetime clientCreatedAt
        +datetime serverReceivedAt
        +int serverSequence
    }
    class OutboxOperation {
        +UUID operationId
        +int editorEpoch
        +string operationType
        +JSON payload
        +OutboxState syncState
    }
    class SyncCursor {
        +int lastServerRevision
        +int lastServerSequence
        +datetime lastSyncedAt
    }
    class ReconciliationBatch {
        +UUID id
        +int hostLocalRevision
        +int serverRevision
        +ReconciliationStatus status
    }
    class ReconciliationConflict {
        +UUID id
        +ConflictKind conflictKind
        +JSON hostValue
        +JSON serverValue
        +ConflictResolution resolution
    }

    Identity "1" -- "0..*" Device : uses
    GameSession "1" *-- "0..1" GameEditor : controls
    GameEditor "0..*" --> "1" Device : active device
    GameSession "1" *-- "0..*" GameEvent : records
    GameEvent "0..*" --> "0..1" Device : created on
    Device "1" *-- "0..*" OutboxOperation : queues
    GameSession "1" -- "0..*" OutboxOperation : changes
    Device "1" *-- "0..*" SyncCursor : keeps per-game cursors
    GameSession "1" --> "0..*" SyncCursor : replicated by
    GameSession "1" *-- "0..*" ReconciliationBatch : reconciles
    ReconciliationBatch "1" *-- "0..*" ReconciliationConflict : resolves
```

`OutboxState`, `ReconciliationStatus`, `ConflictKind`, and `ConflictResolution` are enums. The SQLite outbox is local durable state; `GameEvent` and canonical revisions are shared sync state.

### 15.5 Game lifecycle

Pause is orthogonal to whether a game has a confirmed result, so it remains a separate setting rather than a lifecycle state.

```mermaid
stateDiagram-v2
    [*] --> Active
    Active --> Confirmed: host confirms result
    Confirmed --> Active: host reopens game
```

### 15.6 Score review

```mermaid
stateDiagram-v2
    [*] --> Confirmed: host score or direct player submission
    [*] --> Pending: approval required or correction needs approval
    Pending --> Pending: player revises submission
    Pending --> Confirmed: host approves latest value
    Pending --> Rejected: host rejects or game end closes pending correction
    Confirmed --> Superseded: later correction becomes confirmed
```

Each revision and status transition is retained in score history. `Superseded` describes the prior version's status; it does not delete or alter its original value.

### 15.7 Offline operation sync

```mermaid
stateDiagram-v2
    [*] --> Queued
    Queued --> Sent: connectivity available
    Queued --> ReviewRequired: editor takeover detected
    Sent --> Acknowledged: server accepts operation
    Sent --> ReviewRequired: conflict or stale server state
    ReviewRequired --> Acknowledged: host resolves and server accepts
    ReviewRequired --> Rejected: host rejects operation
    Acknowledged --> [*]
    Rejected --> [*]
```
