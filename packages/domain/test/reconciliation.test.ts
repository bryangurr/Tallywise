import { expect, it } from 'vitest';
import {
  applyOperation,
  createGame,
  leaderboard,
  planReconciliation,
  resolveReconciliation,
  type Actor,
  type Game,
} from '../src/index.ts';

const host: Actor = { identityId: 'host', deviceId: 'phone', epoch: 1 };
function submit(game: Game, id: string, player: number, value: number, offline = false) {
  return applyOperation(game, host, {
    id,
    at: '2026-11-12T18:00:00Z',
    offline,
    command: {
      type: 'score',
      subjectId: game.players[player]!.id,
      trackerId: game.settings.primaryTrackerId,
      value,
    },
  });
}
it('merges nonconflicting offline scores and keeps both versions of a resolved conflict', () => {
  const base = createGame({ settings: { rounds: 'open_ended' } }, host);
  const local = submit(base, 'local', 0, 10, true);
  let server = submit(base, 'server', 0, 20);
  server = submit(server, 'other', 1, 5);
  const plan = planReconciliation(base, local, server);
  expect(plan.conflicts).toHaveLength(1);
  const merged = resolveReconciliation(plan, { [plan.conflicts[0]!.id]: 'host' });
  expect(leaderboard(merged).map((row) => row.total)).toEqual([10, 5]);
  expect(merged.scores.find((score) => score.id === 'server')?.status).toBe('superseded');
  expect(merged.scores.find((score) => score.id === 'local')?.offline).toBe(true);
});

it('surfaces a server submission under an offline pause and rejects it without deleting history', () => {
  const base = createGame({}, host);
  const local = applyOperation(base, host, {
    id: 'pause',
    at: '2026-11-12T18:00:00Z',
    command: { type: 'pause', paused: true },
  });
  const server = submit(base, 'stale', 0, 20);
  const plan = planReconciliation(base, local, server);
  expect(plan.conflicts[0]?.kind).toBe('stale_submission');
  const resolved = resolveReconciliation(plan, { [plan.conflicts[0]!.id]: 'host' });
  expect(leaderboard(resolved)[0]?.total).toBe(0);
  expect(resolved.scores.find((score) => score.id === 'stale')?.status).toBe('superseded');
  expect(resolved.paused).toBe(true);
});

it('keeps synced Player and Team colors when merging unrelated offline host changes', () => {
  const base = createGame(
    {
      players: ['Ada', 'Lin'],
      teams: ['Blue'],
      teamAssignments: { Ada: 'Blue', Lin: 'Blue' },
      settings: { gameType: 'team' },
    },
    host,
  );
  const local = applyOperation(base, host, {
    id: 'offline-pause',
    at: '2026-11-12T18:00:00Z',
    offline: true,
    command: { type: 'pause', paused: true },
  });
  let server = applyOperation(base, host, {
    id: 'player-color',
    at: '2026-11-12T18:01:00Z',
    command: { type: 'player', playerId: base.players[0]!.id, color: 'coral' },
  });
  server = applyOperation(server, host, {
    id: 'team-color',
    at: '2026-11-12T18:02:00Z',
    command: { type: 'team', teamId: base.teams[0]!.id, color: 'sky' },
  });

  const merged = resolveReconciliation(planReconciliation(base, local, server), {});

  expect(merged.players[0]?.color).toBe('coral');
  expect(merged.teams[0]?.color).toBe('sky');
  expect(merged.paused).toBe(true);
});
