import { expect, it } from 'vitest';
import {
  browserHistory,
  browserRows,
  canBrowserScore,
  createParticipantApi,
} from '../participant.js';

function game(scoringMode = 'direct') {
  return {
    id: 'shared-game',
    name: 'Friday Cards',
    hostId: 'host',
    lifecycle: 'active',
    paused: false,
    reconciling: false,
    settings: {
      gameType: 'individual',
      scoringMode,
      primaryTrackerId: 'points',
      winRule: 'high_score',
      allowSelfNaming: true,
    },
    trackers: [{ id: 'points', name: 'Points', startingValue: 0 }],
    players: [
      { id: 'ada', name: 'Ada', status: 'active' },
      { id: 'lin', name: 'Lin', status: 'active' },
    ],
    teams: [],
    members: [{ identityId: 'guest', role: 'player', playerId: 'ada' }],
    scores: [],
    editor: { deviceId: 'host-device', epoch: 2 },
  };
}

it('sends account-free browser joins and score submissions through the shared game API', async () => {
  const calls = [];
  const client = {
    functions: {
      invoke: async (_name, { body }) => {
        calls.push(body);
        return { data: { ok: true }, error: null };
      },
    },
  };
  const api = createParticipantApi(client, 'browser-device');
  await api.join('abcdef23', 'Web Guest', 'player');
  await api.mutate(game(), { type: 'score', subjectId: 'ada', trackerId: 'points', value: 6 });
  await api.mutate(game(), { type: 'review', scoreId: 'pending-score', approve: true });

  expect(calls[0]).toMatchObject({
    action: 'join',
    code: 'ABCDEF23',
    name: 'Web Guest',
    role: 'player',
    deviceId: 'browser-device',
  });
  expect(calls[1]).toMatchObject({
    action: 'mutate',
    gameId: 'shared-game',
    deviceId: 'browser-device',
    epoch: 2,
    operation: { command: { type: 'score', subjectId: 'ada', value: 6 } },
  });
  expect(calls[2].operation.command).toEqual({
    type: 'review',
    scoreId: 'pending-score',
    approve: true,
  });
});

it('shows browser score actions only for the guest’s allowed place and presents confirmed totals and pending history', () => {
  const shared = game();
  expect(canBrowserScore(shared, 'guest', 'ada')).toBe(true);
  expect(canBrowserScore(shared, 'guest', 'lin')).toBe(false);
  expect(canBrowserScore(game('host_only'), 'guest', 'ada')).toBe(false);

  shared.scores = [
    {
      id: 'score-1',
      subjectId: 'ada',
      trackerId: 'points',
      round: null,
      value: 6,
      status: 'confirmed',
      at: '2026-11-19T12:00:00.000Z',
    },
    {
      id: 'score-2',
      subjectId: 'ada',
      trackerId: 'points',
      round: null,
      value: -2,
      status: 'pending',
      at: '2026-11-19T12:01:00.000Z',
    },
  ];
  expect(browserRows(shared).find((row) => row.id === 'ada')?.total).toBe(6);
  expect(browserHistory(shared).map(({ total, status }) => [total, status])).toEqual([
    [6, 'confirmed'],
    [6, 'pending'],
  ]);
});
