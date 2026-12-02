import { expect, it } from 'vitest';
import { applyOperation, createGame, leaderboard, type Actor, type Game } from '../src';

const host: Actor = { identityId: 'host', deviceId: 'phone', epoch: 1 };
const guest: Actor = { identityId: 'guest', deviceId: 'browser', epoch: 1 };
function act(game: Game, actor: Actor, command: unknown) {
  return applyOperation(game, actor, {
    id: crypto.randomUUID(),
    at: new Date().toISOString(),
    command,
  });
}
function setup(team = false, direct = false) {
  let game = createGame(
    {
      players: ['Ada'],
      teams: team ? ['Blue'] : [],
      teamAssignments: team ? { Ada: 'Blue' } : {},
      settings: {
        gameType: team ? 'team' : 'individual',
        scoringMode: direct ? 'direct' : 'approval_required',
      },
    },
    host,
  );
  game = act(game, host, { type: 'share', code: 'ABC234' });
  game = act(game, guest, {
    type: 'join',
    code: 'ABC234',
    role: 'player',
    name: 'Ada',
    claimPlayerId: game.players[0]!.id,
  });
  if (team)
    game = act(game, host, {
      type: 'team_submitter',
      teamId: game.teams[0]!.id,
      playerId: game.players[0]!.id,
    });
  const subjectId = team ? game.teams[0]!.id : game.players[0]!.id;
  return {
    game,
    command: { type: 'score', subjectId, trackerId: game.settings.primaryTrackerId, value: 5 },
  };
}

it.each([false, true])(
  'reviews individual pending scores for the correct subject (team=%s)',
  (team) => {
    let { game, command } = setup(team);
    game = act(game, guest, command);
    game = act(game, guest, { ...command, value: -2 });
    const [first, second] = game.scores;
    expect(leaderboard(game)[0]!.total).toBe(0);
    expect(() => act(game, guest, { type: 'review', scoreId: first!.id, approve: true })).toThrow();
    game = act(game, host, { type: 'review', scoreId: first!.id, approve: true });
    expect(leaderboard(game)[0]!.total).toBe(5);
    expect(
      game.scores.filter((score) => score.status === 'pending').map((score) => score.id),
    ).toEqual([second!.id]);
    game = act(game, host, { type: 'review', scoreId: second!.id, approve: false });
    expect(leaderboard(game)[0]!.total).toBe(5);
    expect(game.scores.filter((score) => score.status === 'pending')).toEqual([]);
  },
);

it('rejects a decision on a superseded pending score and keeps its replacement pending', () => {
  let { game, command } = setup();
  game = act(game, guest, command);
  const originalId = game.scores.at(-1)!.id;
  game = act(game, guest, { ...command, value: 7, replacesId: originalId });
  expect(() => act(game, host, { type: 'review', scoreId: originalId, approve: true })).toThrow(
    'already been reviewed',
  );
  expect(
    game.scores.filter((score) => score.status === 'pending').map((score) => score.value),
  ).toEqual([7]);
  game = act(game, host, { type: 'review', scoreId: game.scores.at(-1)!.id, approve: true });
  expect(leaderboard(game)[0]!.total).toBe(7);
});

it('scores qualifying Direct submissions immediately but keeps a host-score correction pending', () => {
  let { game, command } = setup(false, true);
  game = act(game, guest, command);
  expect(leaderboard(game)[0]!.total).toBe(5);
  game = act(game, host, { ...command, value: 10 });
  const originalId = game.scores.at(-1)!.id;
  game = act(game, guest, { ...command, replacesId: originalId, value: 12 });
  expect(game.scores.at(-1)).toMatchObject({ status: 'pending', replacesId: originalId });
  expect(leaderboard(game)[0]!.total).toBe(15);
  game = act(game, host, { type: 'review', scoreId: game.scores.at(-1)!.id, approve: true });
  expect(leaderboard(game)[0]!.total).toBe(17);
});
