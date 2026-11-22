import type { Game } from './types.ts';

export function canSubmitFor(game: Game, identityId: string, subjectId: string): boolean {
  if (identityId === game.hostId) return true;
  if (game.settings.scoringMode === 'host_only') return false;
  return game.members.some(
    (member) =>
      member.identityId === identityId &&
      game.players.some(
        (player) =>
          player.id === member.playerId &&
          player.status === 'active' &&
          (game.settings.gameType === 'individual'
            ? player.id === subjectId
            : player.teamId === subjectId &&
              game.teams.some((team) => team.id === subjectId && team.submitterId === player.id)),
      ),
  );
}

export function canAddScoreFor(game: Game, identityId: string, subjectId: string): boolean {
  if (
    game.lifecycle !== 'active' ||
    game.paused ||
    game.reconciling ||
    !game.trackers.some((tracker) => tracker.id === game.settings.primaryTrackerId)
  )
    return false;

  const host = identityId === game.hostId;
  const subject =
    game.settings.gameType === 'team'
      ? game.teams.find((team) => team.id === subjectId)
      : game.players.find((player) => player.id === subjectId);
  if (!subject || subject.status === 'departed') return false;
  if (game.settings.winRule === 'last_standing' && subject.eliminated && !host) return false;
  if (!host && !canSubmitFor(game, identityId, subjectId)) return false;

  if (game.settings.rounds === 'none') return true;
  const round = game.rounds.find((item) => item.status === 'open');
  return (
    !!round && (round.subjects.includes(subjectId) || (host && round.number < subject.joinedRound))
  );
}
