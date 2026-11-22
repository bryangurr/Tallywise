import { expect, it } from 'vitest';
import {
  applyOperation,
  calculatedResult,
  createGame,
  leaderboard,
  missingRoundScores,
  previewSettings,
  roundValue,
  type Actor,
  type Game,
} from '../src/index.ts';

const host: Actor = { identityId: 'host', deviceId: 'phone', epoch: 1 };
let sequence = 0;
function act(game: Game, command: unknown, actor = host, extra = {}) {
  sequence++;
  return applyOperation(game, actor, {
    id: `operation-${sequence}`,
    at: new Date(Date.UTC(2026, 10, 12, 18, 0, sequence)).toISOString(),
    command,
    ...extra,
  });
}
function score(game: Game, index: number, value: number, extra = {}, actor = host) {
  return act(
    game,
    {
      type: 'score',
      subjectId: game.players[index]!.id,
      trackerId: game.settings.primaryTrackerId,
      value,
      ...extra,
    },
    actor,
  );
}
function shared(settings = {}) {
  return act(
    createGame({ players: ['Ada', 'Lin'], settings: { scoringMode: 'direct', ...settings } }, host),
    { type: 'share', code: 'ABC234' },
  );
}
function claim(game: Game, identityId: string, playerIndex: number) {
  const actor = { ...host, identityId, deviceId: identityId };
  game = act(
    game,
    {
      type: 'join',
      code: 'ABC234',
      name: game.players[playerIndex]!.name,
      role: 'player',
      claimPlayerId: game.players[playerIndex]!.id,
    },
    actor,
  );
  return { game, actor };
}

it('requires explicit zeros, preserves Not played, and limits tied-leader tiebreak eligibility', () => {
  let game = createGame(
    { players: ['Ada', 'Lin', 'Kai'], settings: { rounds: 'fixed', plannedRounds: 2 } },
    host,
  );
  expect(roundValue(game, game.players[1]!.id, game.settings.primaryTrackerId, 1)).toBeNull();
  game = score(game, 0, 10);
  expect(missingRoundScores(game)).toEqual([game.players[1]!.id, game.players[2]!.id]);
  expect(() => act(game, { type: 'advance' })).toThrow('primary round score');
  game = act(game, { type: 'advance', fillMissing: true });
  game = act(game, { type: 'add_player', name: 'Bo' });
  expect(roundValue(game, game.players[3]!.id, game.settings.primaryTrackerId, 1)).toBe(
    'Not played',
  );
  expect(roundValue(game, game.players[1]!.id, game.settings.primaryTrackerId, 1)).toBe(0);
  game = score(game, 1, 10);
  game = score(game, 3, 900);
  game = act(game, { type: 'advance', fillMissing: true });
  expect(calculatedResult(game).winners).toEqual([game.players[0]!.id, game.players[1]!.id]);
  game = act(game, { type: 'tiebreak', scope: 'tied_leaders' });
  expect(() => score(game, 2, 100)).toThrow('not playing');
  game = score(game, 0, 2);
  game = score(game, 1, 1);
  game = act(game, { type: 'advance', fillMissing: true });
  expect(calculatedResult(game).winners).toEqual([game.players[0]!.id]);
});

it('updates Table rules independently and keeps both player permissions enabled', () => {
  let game = createGame(
    {
      settings: {
        scoringMode: 'direct',
        joinPolicy: 'open',
        allowSelfNaming: false,
        allowOlderEdits: false,
      },
    },
    host,
  );

  game = act(game, { type: 'settings', patch: { scoringMode: 'approval_required' } });
  expect(game.settings.scoringMode).toBe('approval_required');
  expect(game.settings.joinPolicy).toBe('open');
  expect(game.settings.allowSelfNaming).toBe(false);
  expect(game.settings.allowOlderEdits).toBe(false);

  game = act(game, { type: 'settings', patch: { joinPolicy: 'closed' } });
  expect(game.settings.scoringMode).toBe('approval_required');
  expect(game.settings.joinPolicy).toBe('closed');

  game = act(game, { type: 'settings', patch: { allowSelfNaming: true } });
  game = act(game, { type: 'settings', patch: { allowOlderEdits: true } });
  expect(game.settings.allowSelfNaming).toBe(true);
  expect(game.settings.allowOlderEdits).toBe(true);
  expect(game.settings.scoringMode).toBe('approval_required');
  expect(game.settings.joinPolicy).toBe('closed');

  expect(() =>
    act(game, { type: 'settings', patch: { scoringMode: 'direct_and_host_only' } }),
  ).toThrow();
  expect(() => act(game, { type: 'settings', patch: { joinPolicy: 'open_and_closed' } })).toThrow();
});

it('keeps pending revisions, separates provisional totals, and protects host-entered scores', () => {
  let { game, actor } = claim(
    shared({ scoringMode: 'approval_required', rounds: 'open_ended' }),
    'ada',
    0,
  );
  game = score(game, 0, 10, {}, actor);
  game = score(game, 0, 15, {}, actor);
  expect(leaderboard(game).find((row) => row.subjectId === game.players[0]!.id)?.total).toBe(0);
  expect(leaderboard(game, true)[0]?.total).toBe(15);
  expect(game.scores.map((item) => [item.value, item.status])).toEqual([
    [10, 'superseded'],
    [15, 'pending'],
  ]);
  expect(() => act(game, { type: 'advance', fillMissing: true })).toThrow('pending');
  game = act(game, { type: 'review', scoreId: game.scores.at(-1)!.id, approve: true });
  game = score(game, 0, 20);
  game = act(game, { type: 'settings', patch: { scoringMode: 'direct' } });
  game = score(game, 0, 25, {}, actor);
  expect(game.scores.at(-1)?.status).toBe('pending');
  expect(leaderboard(game)[0]?.total).toBe(20);
  expect(() => score(game, 1, 50, {}, actor)).toThrow('only for yourself');
});

it('does not treat a matching display name as a claim of the roster player', () => {
  let game = shared();
  const actor: Actor = { identityId: 'intruder', deviceId: 'other', epoch: 1 };
  game = act(game, { type: 'join', code: 'ABC234', name: 'Ada', role: 'player' }, actor);
  const joinedPlayerId = game.members.find(
    (member) => member.identityId === actor.identityId,
  )?.playerId;
  expect(joinedPlayerId).toBeTruthy();
  expect(joinedPlayerId).not.toBe(game.players[0]!.id);
  expect(game.players).toHaveLength(3);
  expect(() => score(game, 0, 999, {}, actor)).toThrow('only for yourself');
  game = act(game, { type: 'settings', patch: { joinPolicy: 'closed' } });
  expect(() =>
    act(
      game,
      { type: 'join', code: 'ABC234', name: 'Newcomer', role: 'spectator' },
      { ...actor, identityId: 'new' },
    ),
  ).toThrow('closed');
  expect(() =>
    act(
      game,
      {
        type: 'join',
        code: 'ABC234',
        name: 'Ada',
        role: 'player',
        claimPlayerId: game.players[0]!.id,
      },
      { ...actor, identityId: 'claim-under-closed-policy' },
    ),
  ).toThrow('closed');
});

it('uses submission time for target races, final totals for round targets, and flags offline uncertainty', () => {
  let game = createGame({ settings: { winRule: 'target', target: 10 } }, host);
  game = score(game, 0, 11);
  game = score(game, 1, 50);
  expect(calculatedResult(game).winners).toEqual([game.players[0]!.id]);
  expect(act(game, { type: 'confirm', basis: 'highest_score' }).confirmations[0]?.winners).toEqual([
    game.players[1]!.id,
  ]);
  let offline = createGame({ settings: { winRule: 'target', target: 10 } }, host);
  offline = act(
    offline,
    {
      type: 'score',
      subjectId: offline.players[0]!.id,
      trackerId: offline.settings.primaryTrackerId,
      value: 10,
    },
    host,
    { offline: true },
  );
  offline = score(offline, 1, 20);
  expect(calculatedResult(offline).uncertain).toBe(true);
  expect(() => act(offline, { type: 'confirm' })).toThrow('Choose the winner');
  let rounds = createGame(
    { settings: { rounds: 'fixed', plannedRounds: 1, winRule: 'target', target: 100 } },
    host,
  );
  rounds = score(rounds, 0, 3);
  rounds = score(rounds, 1, 5);
  rounds = act(rounds, { type: 'advance' });
  expect(calculatedResult(rounds).winners).toEqual([rounds.players[1]!.id]);
});

it('retains elimination across rule changes and requires explicit restoration', () => {
  let game = createGame(
    { trackers: [{ name: 'Life', startingValue: 20 }], settings: { winRule: 'last_standing' } },
    host,
  );
  game = score(game, 0, -20);
  expect(calculatedResult(game).winners).toEqual([game.players[1]!.id]);
  game = score(game, 0, 10);
  expect(game.players[0]?.eliminated).toBe(true);
  game = act(game, { type: 'settings', patch: { winRule: 'high_score' } });
  game = act(game, { type: 'settings', patch: { winRule: 'last_standing' } });
  expect(game.players[0]?.eliminated).toBe(true);
  expect(previewSettings(game, { threshold: 25 }).newlyEliminated).toEqual(['Player 2']);
  game = act(game, { type: 'restore', subjectId: game.players[0]!.id, life: 12 });
  expect(leaderboard(game).find((row) => row.subjectId === game.players[0]!.id)?.total).toBe(12);
  expect(game.players[0]?.eliminated).toBe(false);
});

it('keeps team history when submitters move and rejects spectator mutations', () => {
  let game = createGame(
    {
      players: ['Ada', 'Lin'],
      teams: ['Red', 'Blue'],
      settings: { gameType: 'team', scoringMode: 'direct' },
    },
    host,
  );
  game = act(game, { type: 'share', code: 'ABC234' });
  const claimed = claim(game, 'ada', 0);
  game = claimed.game;
  const red = game.teams[0]!.id;
  game = act(game, { type: 'assign_team', playerId: game.players[0]!.id, teamId: red });
  game = act(game, { type: 'team_submitter', playerId: game.players[0]!.id, teamId: red });
  game = act(
    game,
    { type: 'score', subjectId: red, trackerId: game.settings.primaryTrackerId, value: 7 },
    claimed.actor,
  );
  game = act(game, {
    type: 'assign_team',
    playerId: game.players[0]!.id,
    teamId: game.teams[1]!.id,
  });
  expect(game.teams[0]?.submitterId).toBe(null);
  expect(leaderboard(game).find((row) => row.subjectId === red)?.total).toBe(7);
  expect(() =>
    act(
      game,
      { type: 'score', subjectId: red, trackerId: game.settings.primaryTrackerId, value: 2 },
      claimed.actor,
    ),
  ).toThrow('only for yourself');
  const spectator = { ...host, identityId: 'watcher' };
  game = act(game, { type: 'join', code: 'ABC234', name: 'Watcher', role: 'spectator' }, spectator);
  expect(() => act(game, { type: 'pause', paused: true }, spectator)).toThrow('Only the host');
});

it('applies operation IDs exactly once and fences an old editor after takeover', () => {
  const game = createGame({}, host);
  const operation = {
    id: 'once',
    at: '2026-11-12T18:00:00Z',
    command: {
      type: 'score',
      subjectId: game.players[0]!.id,
      trackerId: game.settings.primaryTrackerId,
      value: 8,
    },
  };
  const scored = applyOperation(applyOperation(game, host, operation), host, operation);
  expect(leaderboard(scored)[0]?.total).toBe(8);
  const taken = act(
    scored,
    { type: 'takeover', acknowledgeUnsynced: true },
    { ...host, deviceId: 'tablet' },
  );
  expect(() => score(taken, 0, 1)).toThrow('Another device');
});

it('can finish an open-ended game after explicitly closing its last round', () => {
  let game = createGame({ settings: { rounds: 'open_ended' } }, host);
  game = score(game, 0, 4);
  game = act(game, { type: 'advance', fillMissing: true, finishRounds: true });
  game = act(game, { type: 'confirm' });
  expect(game.lifecycle).toBe('confirmed');
});

it('rejects a crafted operation ID that attempts to claim an existing player place', () => {
  const game = shared();
  const attacker = { ...host, identityId: 'attacker', deviceId: 'attacker-phone' };
  expect(() =>
    applyOperation(game, attacker, {
      id: game.players[0]!.id,
      at: new Date().toISOString(),
      command: { type: 'join', code: game.invitation, name: 'Different name', role: 'player' },
    }),
  ).toThrow('identifier');
});

it('freezes administrative actions while offline differences are under review', () => {
  const game = { ...shared(), reconciling: true };
  expect(() => act(game, { type: 'pause', paused: true })).toThrow('reconcil');
});

it('keeps an existing pending submission under review after the host changes to direct scoring', () => {
  let { game, actor } = claim(
    shared({ scoringMode: 'approval_required', rounds: 'open_ended' }),
    'ada',
    0,
  );
  game = score(game, 0, 5, {}, actor);
  game = act(game, { type: 'settings', patch: { scoringMode: 'direct' } });
  game = score(game, 0, 6, {}, actor);
  expect(game.scores.at(-1)?.status).toBe('pending');
  expect(leaderboard(game).find((row) => row.subjectId === game.players[0]!.id)?.total).toBe(0);
});

it('requires approval for every revision of a correction to a host-entered round score', () => {
  let { game, actor } = claim(shared({ rounds: 'open_ended' }), 'ada', 0);
  game = score(game, 0, 10);
  game = score(game, 0, 20, {}, actor);
  game = score(game, 0, 30, {}, actor);
  expect(game.scores.at(-1)?.status).toBe('pending');
  expect(leaderboard(game).find((row) => row.subjectId === game.players[0]!.id)?.total).toBe(10);
});
