# Tallywise

Terms for casual tabletop games recorded and scored with Tallywise.

## Game structure

**Rule preset**:
A reusable set of game rules, saved under its own name and applied while creating a game.
_Avoid_: game setup

**Game session**:
One played game with its own participants, settings, scores, and result, created through quick setup or a preset.
_Avoid_: preset

**Ongoing game**:
A game session that has not been finished; it remains ongoing while paused or while offline changes need review.
_Avoid_: active game

**Past game**:
A game session whose result has been confirmed.
_Avoid_: finished game

**Game deletion**:
The Host's permanent removal of an Ongoing or Past game and its game-specific data; for a shared game, deletion applies to all participants.
_Avoid_: player removal

**Score tracker**:
A named integer quantity recorded for each player or team in a game, with a shared starting value.
_Avoid_: score type

**Scoring format**:
The setup choice between Score, which ranks totals by high or low score, and Life, which eliminates players or teams at zero lives.
_Avoid_: score style

**Primary tracker**:
The score tracker used to calculate a game's result.
_Avoid_: main score

**Score change**:
An addition to or subtraction from a player or team's tracker total.
_Avoid_: score overwrite

**Voice score batch**:
One or more proposed Score changes interpreted from one spoken recording and presented together for the Host to review.
_Avoid_: voice transcript

**Score submission permission**:
A game's rule that determines whether a person may submit a Score change for a Player or Team.
_Avoid_: score access

**Pending score**:
A submitted **Score change** for a **Player** or **Team** awaiting a decision from the **Host**.
_Avoid_: pending proposal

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
A scoring group with its own score and result in a team game; players may be assigned to it, and each player belongs to at most one team in a game.
_Avoid_: squad

**Team score submitter**:
The one player on a team designated by the host to submit scores for that team; the host may change the designation.
_Avoid_: team scorer, scorekeeper

## People and access

**Player**:
A named participant in a game, scored individually or assigned to one team, independent of their device or account.
_Avoid_: device, account

**Player claim**:
A joining person's association with an existing Player in the game roster, so their game actions use that Player's identity.
_Avoid_: name match

**Claimed player**:
A Player whose scoring identity is already associated with a member identity in the game.
_Avoid_: owned player

**Unclaimed player**:
A Player in the game roster whose scoring identity is not yet associated with a member identity.
_Avoid_: unowned player

**Player removal**:
A host's permanent removal of a Player and their individual score entries from one ongoing Game session; it does not remove a corresponding Saved player.
_Avoid_: departure, saved-player deletion

**Saved player**:
A reusable person entry stored on a device and selectable as a participant in future games; saved player names are unique on that device.
_Avoid_: player profile

**View-only player**:
A player who can see the leaderboard but cannot submit score changes.

**Spectator**:
A person who can see a shared game's leaderboard without being a scored player or team member.
_Avoid_: view-only player

**Departure**:
A player's explicit exit from a game that ends their participation while retaining their roster identity and score history; a lost connection is not a departure.
_Avoid_: disconnection, player removal

**Host**:
The sole administrator of a game, with authority to score for any player or team and manage the game.
_Avoid_: moderator

**Guest**:
A person who uses Tallywise without an account and can play a local game or join a shared game.
_Avoid_: anonymous host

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

**Score deletion**:
A Host-confirmed removal of a confirmed Score change and its derived corrections from one Ongoing game; affected totals and results are recalculated.
_Avoid_: score correction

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
