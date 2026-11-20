import { expect, it } from 'vitest';
import { GameServer, type GameRepository } from '../src/index.ts';
import { leaderboard, type Game, type ReconciliationPlan, type Operation } from '@tallywise/domain';

// Repository is the external database boundary; RLS and atomic SQL are separately
// exercised against PostgreSQL in database.test.ts.
function repository(): GameRepository {
  const games = new Map<string, Game>();
  const history = new Map<string, Game>();
  const plans = new Map<string, ReconciliationPlan>();
  return {
    load: async (id) => structuredClone(games.get(id) ?? null),
    revision: async (id, revision) => structuredClone(history.get(`${id}:${revision}`) ?? null),
    findInvitation: async (code) =>
      structuredClone([...games.values()].find((game) => game.invitation === code) ?? null),
    commit: async (game, expected, plan = null) => {
      if ((games.get(game.id)?.revision ?? -1) !== expected) return false;
      games.set(game.id, structuredClone(game));
      history.set(`${game.id}:${game.revision}`, structuredClone(game));
      if (plan) plans.set(game.id, structuredClone(plan));
      else plans.delete(game.id);
      return true;
    },
    plan: async (id) => structuredClone(plans.get(id) ?? null),
  };
}
it('enforces identity and permissions on server mutations even when bypassing the app', async () => {
  const server = new GameServer(repository());
  const host = { identityId: 'host', deviceId: 'phone', epoch: 1 };
  const guest = { identityId: 'guest', deviceId: 'guest-phone', epoch: 1 };
  const game = await server.publish('session', { players: ['Ada', 'Lin'] }, [], host);
  await expect(server.fetch(game.id, guest)).rejects.toThrow('not a member');
  await expect(
    server.mutate(
      game.id,
      { id: 'attack', at: new Date().toISOString(), command: { type: 'pause', paused: true } },
      guest,
    ),
  ).rejects.toThrow();
  const joined = await server.join(game.invitation, 'Watcher', 'spectator', guest, 'join');
  expect(joined.game?.members.at(-1)?.role).toBe('spectator');
  await expect(
    server.mutate(
      game.id,
      {
        id: 'attack2',
        at: new Date().toISOString(),
        command: {
          type: 'score',
          subjectId: game.players[0]!.id,
          trackerId: game.settings.primaryTrackerId,
          value: 999,
        },
      },
      guest,
    ),
  ).rejects.toThrow();
  expect((await server.fetch(game.id, host)).scores).toHaveLength(0);
});

it('accepts online player scores while the host is offline, freezes conflicts, and resolves exactly once', async () => {
  const server = new GameServer(repository());
  const host = { identityId: 'host', deviceId: 'phone', epoch: 1 };
  const player = { identityId: 'player', deviceId: 'player-phone', epoch: 1 };
  let game = await server.publish(
    'offline',
    { players: ['Ada', 'Lin'], settings: { scoringMode: 'direct', rounds: 'open_ended' } },
    [],
    host,
  );
  await server.join(game.invitation, 'Ada', 'player', player, 'claim');
  game = await server.mutate(
    game.id,
    {
      id: 'admit',
      at: new Date().toISOString(),
      command: { type: 'review_join', requestId: 'claim', approve: true },
    },
    host,
  );
  const baseRevision = game.revision;
  const hostScore: Operation = {
    id: 'offline-score',
    at: new Date().toISOString(),
    offline: true,
    command: {
      type: 'score',
      subjectId: game.players[0]!.id,
      trackerId: game.settings.primaryTrackerId,
      value: 10,
    },
  };
  await server.mutate(
    game.id,
    {
      ...hostScore,
      id: 'online-player',
      offline: false,
      command: { ...hostScore.command, value: 20 },
    },
    player,
  );
  const synced = await server.sync(game.id, baseRevision, [hostScore], host);
  expect(synced.plan?.conflicts).toHaveLength(1);
  await expect(
    server.join(
      game.invitation,
      'Watcher',
      'spectator',
      { ...player, identityId: 'watcher' },
      'join-while-frozen',
    ),
  ).rejects.toThrow('reconcil');
  await expect(
    server.mutate(game.id, { ...hostScore, id: 'blocked-during-review' }, player),
  ).rejects.toThrow('under host review');
  const decisions = { [synced.plan!.conflicts[0]!.id]: 'host' as const };
  const result = await server.resolve(game.id, decisions, host);
  expect(leaderboard(result)[0]?.total).toBe(10);
  expect(result.scores.find((score) => score.id === 'online-player')?.status).toBe('superseded');
  const replay = await server.sync(game.id, baseRevision, [hostScore], host);
  expect(replay.game.scores).toHaveLength(2);
  expect((await server.resolve(game.id, decisions, host)).revision).toBe(result.revision);
});

it('backs up a local game without exposing invitations and preserves state when sharing later', async () => {
  const server = new GameServer(repository());
  const host = { identityId: 'host', deviceId: 'phone', epoch: 1 };
  const local = await server.publish('private', {}, [], host, false);
  expect(local.shared).toBe(false);
  expect(local.invitation).toBe('');
  const shared = await server.publish('private', {}, [], host);
  expect(shared.shared).toBe(true);
  expect(shared.players).toEqual(local.players);
});

it('requires an account to publish a shared game while guests can join and score', async () => {
  const server = new GameServer(repository());
  const anonymousHost = {
    identityId: 'anonymous-host',
    deviceId: 'phone',
    epoch: 1,
    isAnonymous: true,
  };
  const accountHost = { identityId: 'account-host', deviceId: 'host-phone', epoch: 1 };
  await expect(server.publish('anonymous-shared', {}, [], anonymousHost)).rejects.toThrow(
    'Sign in to host a shared game.',
  );

  const local = await server.publish('anonymous-local', {}, [], anonymousHost, false);
  expect(local.shared).toBe(false);
  await expect(server.publish(local.id, {}, [], anonymousHost)).rejects.toThrow(
    'Sign in to host a shared game.',
  );
  await expect(
    server.mutate(
      local.id,
      {
        id: 'anonymous-share',
        at: new Date().toISOString(),
        command: { type: 'share', code: 'ABCDEFGH' },
      },
      anonymousHost,
    ),
  ).rejects.toThrow('Sign in to host a shared game.');

  let game = await server.publish(
    'account-shared',
    { players: ['Ada'], settings: { scoringMode: 'direct', joinPolicy: 'open' } },
    [],
    accountHost,
  );
  const anonymousPlayer = {
    identityId: 'anonymous-player',
    deviceId: 'guest-phone',
    epoch: 1,
    isAnonymous: true,
  };
  const joined = await server.join(
    game.invitation,
    'Guest',
    'player',
    anonymousPlayer,
    'guest-join',
  );
  game = joined.game!;
  game = await server.mutate(
    game.id,
    {
      id: 'guest-score',
      at: new Date().toISOString(),
      command: {
        type: 'score',
        subjectId: game.players.at(-1)!.id,
        trackerId: game.settings.primaryTrackerId,
        value: 7,
      },
    },
    anonymousPlayer,
  );
  expect(leaderboard(game)[0]?.total).toBe(7);
});
