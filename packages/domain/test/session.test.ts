import { describe, expect, it } from 'vitest';
import {
  applyOperation,
  createGame,
  leaderboard,
  calculatedResult,
  type Actor,
} from '../src/index.ts';

const host: Actor = { identityId: 'host', deviceId: 'phone', epoch: 1 };
const op = (command: unknown, id = crypto.randomUUID()) => ({
  id,
  at: '2026-11-12T18:00:00.000Z',
  command,
});

describe('GameSession operations', () => {
  it('allows one-player individual games and empty team rosters while requiring one individual player', () => {
    expect(createGame({ players: ['Ada'] }, host).players.map(({ name }) => name)).toEqual(['Ada']);
    expect(
      createGame({ players: [], teams: ['Team 1'], settings: { gameType: 'team' } }, host).players,
    ).toEqual([]);
    const assigned = createGame(
      {
        players: ['Ada'],
        teams: ['Blue'],
        teamAssignments: { Ada: 'Blue' },
        settings: { gameType: 'team' },
      },
      host,
    );
    expect(assigned.players[0]?.teamId).toBe(assigned.teams[0]?.id);
    expect(() => createGame({ players: [] }, host)).toThrow('Add at least one player.');
  });

  it('allows a cleared optional game name', () => {
    expect(createGame({ name: '', players: ['Ada'] }, host).name).toBe('');
  });

  it('starts locally, accepts signed changes, retains corrections, and requires host confirmation', () => {
    let game = createGame({ name: 'Game night', players: ['Ada', 'Lin'] }, host, 'game');
    const ada = game.players[0]!.id;
    const tracker = game.settings.primaryTrackerId;
    game = applyOperation(
      game,
      host,
      op({ type: 'score', subjectId: ada, trackerId: tracker, value: 12 }),
    );
    const original = game.scores[0]!.id;
    game = applyOperation(
      game,
      host,
      op({ type: 'score', subjectId: ada, trackerId: tracker, value: -2, replacesId: original }),
    );
    expect(leaderboard(game)[0]).toMatchObject({ subjectId: game.players[1]!.id, total: 0 });
    expect(leaderboard(game).find((row) => row.subjectId === ada)?.total).toBe(-2);
    expect(game.scores.find((score) => score.id === original)).toMatchObject({
      value: 12,
      status: 'superseded',
    });
    expect(game.lifecycle).toBe('active');
    game = applyOperation(game, host, op({ type: 'confirm', rejectPending: false }));
    expect(game.confirmations[0]?.winners).toEqual([game.players[1]!.id]);
    game = applyOperation(game, host, op({ type: 'reopen' }));
    expect(game.lifecycle).toBe('active');
    expect(game.confirmations).toHaveLength(1);
    expect(calculatedResult(game).winners).toEqual([game.players[1]!.id]);
  });
});
