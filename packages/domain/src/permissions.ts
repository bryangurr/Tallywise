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
