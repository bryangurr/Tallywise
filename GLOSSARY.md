# Tallywise

Terms for casual tabletop games recorded and scored with Tallywise.

## Game structure

**Game preset**:
A reusable game setup whose player or team names, trackers, rounds, and win rule seed future games.
_Avoid_: active game

**Game session**:
One played game with its own participants, settings, scores, and result, created through quick setup or a preset.
_Avoid_: preset

**Score tracker**:
A named integer quantity recorded for each player or team in a game, with a shared starting value.
_Avoid_: score type

**Primary tracker**:
The score tracker used to calculate a game's result.
_Avoid_: main score

**Score change**:
An addition to or subtraction from a player or team's tracker total.
_Avoid_: score overwrite

**Score history**:
The record of tracker changes and corrections in a game, whether or not the game uses rounds.
_Avoid_: round history

**Individual game**:
A game whose scores and results belong to individual players.
_Avoid_: solo game

**Team game**:
A game whose scores and results belong to teams.
_Avoid_: mixed game

**Team**:
A group of players that shares scores and a result in a team game. Each player belongs to at most one team in a game.
_Avoid_: squad

**Team score submitter**:
The one player on a team designated by the host to submit scores for that team; the host may change the designation.
_Avoid_: team scorer, scorekeeper

## People and access

**Player**:
A named participant in a game, scored individually or assigned to one team, independent of their device or account.
_Avoid_: device, account

**View-only player**:
A player who can see the leaderboard but cannot submit score changes.

**Spectator**:
A person who can see a shared game's leaderboard without being a scored player or team member.
_Avoid_: view-only player

**Departure**:
A player's explicit exit from a game, initiated by the player or host; a lost connection is not a departure.
_Avoid_: disconnection

**Host**:
The sole administrator of a game, with authority to score for any player or team and manage the game.
_Avoid_: moderator

**Guest**:
A person who uses Tallywise without an account and can host or join a game.
_Avoid_: anonymous viewer

**Account**:
A person's signed-in identity that carries their presets and saved games across devices.
_Avoid_: game membership

**Join policy**:
The game's rule for new people joining: Open, Approval required, or Closed.
_Avoid_: self-join toggle

**Join request**:
A pending request to enter a game whose join policy requires host approval.

## Rounds and corrections

**Fixed-round game**:
A round-scored game with a configured number of rounds that are played before the host confirms its result.
_Avoid_: round history

**Round-scored game**:
A game whose scores are recorded in rounds advanced by the host; it may have a fixed round count or remain open-ended.
_Avoid_: round history

**Round**:
A numbered segment of play whose scores are recorded for players or teams before the host advances the game.

**Round score**:
A single signed change recorded for a player or team on a particular tracker in a particular round.
_Avoid_: round total

**Not played**:
A round that occurred before a player or team joined the game; it is distinct from a recorded zero round score.
_Avoid_: zero score

**Tiebreak round**:
An extra round the host starts after a tie, with either every active player or team or only the tied leaders participating.

**Score correction**:
A change to an already recorded score that preserves the original entry in score history.
_Avoid_: late score

## Game results

**Calculated result**:
The winner or co-winners indicated by the game's primary tracker and win rule.
_Avoid_: final result

**Confirmed result**:
The outcome the host records when ending a game; it may differ from the calculated result where the game allows a host choice.
_Avoid_: automatic result

**Last-standing win rule**:
A win rule in which the last player or team still in play wins after the others are eliminated.
_Avoid_: life-total win rule

**Elimination threshold**:
The life total at or below which a player or team is eliminated from a last-standing game.

**Restoration**:
The host's explicit return of an eliminated player or team to play, when the game's setting allows it.
_Avoid_: un-elimination, automatic revival

**Co-winners**:
Two or more players or teams recorded together as winners of one game.
_Avoid_: forced tiebreaker

**No-winner result**:
A confirmed game result that names no winning player or team.
_Avoid_: unresolved game
