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
    delete: async (id, hostId, expectedRevision, lifecycle) => {
      const game = games.get(id);
      if (
        !game ||
        game.hostId !== hostId ||
        game.revision !== expectedRevision ||
        game.lifecycle !== lifecycle
      )
        return false;
      games.delete(id);
      return true;
    },
  };
}

it('allows only the host to permanently delete a shared game', async () => {
  const server = new GameServer(repository());
  const host = { identityId: 'delete-host', deviceId: 'phone', epoch: 1 };
  const guest = { identityId: 'delete-guest', deviceId: 'guest-phone', epoch: 1 };
  const game = await server.publish('delete-shared', { players: ['Ada'] }, [], host);
  await server.join(game.invitation, 'Guest', 'spectator', guest, 'join-delete-test');

  await expect(server.delete(game.id, guest)).rejects.toThrow(
    'Only the host can delete this game.',
  );
  expect((await server.fetch(game.id, host)).id).toBe(game.id);
  await expect(server.delete(game.id, host)).resolves.toBeUndefined();
  await expect(server.fetch(game.id, host)).rejects.toThrow('Game not found.');
  await expect(server.fetch(game.id, guest)).rejects.toThrow('Game not found.');
});

it('rejects deletion after a game is no longer Ongoing', async () => {
  const server = new GameServer(repository());
  const host = { identityId: 'confirmed-delete-host', deviceId: 'phone', epoch: 1 };
  const game = await server.publish('confirmed-delete', {}, [], host);
  const confirmed = await server.mutate(
    game.id,
    {
      id: 'confirm-delete-game',
      at: new Date().toISOString(),
      command: { type: 'confirm', basis: 'no_winner' },
    },
    host,
  );
  expect(confirmed.lifecycle).toBe('confirmed');

  await expect(server.delete(game.id, host)).rejects.toThrow('Only Ongoing games can be deleted.');
  expect((await server.fetch(game.id, host)).lifecycle).toBe('confirmed');
});
it('deletes a Past shared game for everyone only when the Host requests its lifecycle', async () => {
  const server = new GameServer(repository());
  const host = { identityId: 'past-host', deviceId: 'phone', epoch: 1 };
  const guest = { identityId: 'past-guest', deviceId: 'guest-phone', epoch: 1 };
  const game = await server.publish('past-shared-delete', { players: ['Ada'] }, [], host);
  await server.join(game.invitation, 'Guest', 'spectator', guest, 'join-past-delete');

  await expect(server.delete(game.id, host, 'confirmed')).rejects.toThrow(
    'Only Past games can be deleted.',
  );
  await server.mutate(
    game.id,
    {
      id: 'confirm-past-delete',
      at: new Date().toISOString(),
      command: { type: 'confirm', basis: 'no_winner' },
    },
    host,
  );
  await expect(server.delete(game.id, guest, 'confirmed')).rejects.toThrow(
    'Only the host can delete this game.',
  );
  expect((await server.fetch(game.id, guest)).lifecycle).toBe('confirmed');
  await server.delete(game.id, host, 'confirmed');
  await expect(server.fetch(game.id, host)).rejects.toThrow('Game not found.');
  await expect(server.fetch(game.id, guest)).rejects.toThrow('Game not found.');
});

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
        id: 'remove-player',
        at: new Date().toISOString(),
        command: { type: 'remove_player', playerId: game.players[0]!.id },
      },
      guest,
    ),
  ).rejects.toThrow('Only the host can do that.');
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

it('removes an ongoing Player through the server and recalculates the remaining result', async () => {
  const server = new GameServer(repository());
  const host = { identityId: 'host', deviceId: 'phone', epoch: 1 };
  const game = await server.publish('remove-player', { players: ['Ada', 'Lin'] }, [], host);
  const [ada, lin] = game.players;
  const trackerId = game.settings.primaryTrackerId;
  const at = new Date().toISOString();
  await server.mutate(
    game.id,
    {
      id: 'ada-score',
      at,
      command: { type: 'score', subjectId: ada!.id, trackerId, value: 12 },
    },
    host,
  );
  await server.mutate(
    game.id,
    { id: 'lin-score', at, command: { type: 'score', subjectId: lin!.id, trackerId, value: 5 } },
    host,
  );

  await server.mutate(
    game.id,
    { id: 'delete-ada', at, command: { type: 'remove_player', playerId: ada!.id } },
    host,
  );

  const updated = await server.fetch(game.id, host);
  expect(updated.players.map(({ id }) => id)).toEqual([lin!.id]);
  expect(updated.scores.map(({ subjectId }) => subjectId)).toEqual([lin!.id]);
  expect(leaderboard(updated)).toMatchObject([{ subjectId: lin!.id, total: 5 }]);
});

it('authorizes Host score deletion and keeps it deleted when the operation is replayed', async () => {
  const server = new GameServer(repository());
  const host = { identityId: 'score-delete-host', deviceId: 'phone', epoch: 1 };
  const guest = { identityId: 'score-delete-guest', deviceId: 'guest-phone', epoch: 1 };
  const game = await server.publish('delete-score', { players: ['Ada'] }, [], host);
  const baseRevision = game.revision;
  const score = {
    id: 'score-to-delete',
    at: new Date().toISOString(),
    offline: false,
    command: {
      type: 'score' as const,
      subjectId: game.players[0]!.id,
      trackerId: game.settings.primaryTrackerId,
      value: 8,
    },
  };
  await server.mutate(game.id, score, host);
  await server.join(game.invitation, 'Guest', 'spectator', guest, 'score-delete-join');
  await expect(
    server.mutate(
      game.id,
      {
        id: 'unauthorized-score-delete',
        at: new Date().toISOString(),
        command: { type: 'delete_score', scoreId: score.id },
      },
      guest,
    ),
  ).rejects.toThrow('Only the host can do that.');

  const deletion = {
    id: 'delete-confirmed-score',
    at: new Date().toISOString(),
    offline: false,
    command: { type: 'delete_score' as const, scoreId: score.id },
  };
  const deleted = await server.mutate(game.id, deletion, host);
  expect(leaderboard(deleted)[0]?.total).toBe(0);
  const replayed = await server.mutate(game.id, deletion, host);
  expect(replayed.scores).toEqual([]);
  const synced = await server.sync(game.id, baseRevision, [score, deletion], host);
  expect(synced.game.scores).toEqual([]);
  expect((await server.fetch(game.id, host)).scores).toEqual([]);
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
  const joined = await server.join(
    game.invitation,
    'Ada',
    'player',
    player,
    'claim',
    game.players[0]!.id,
  );
  expect(joined.game?.members.find((member) => member.identityId === 'player')?.playerId).toBe(
    game.players[0]!.id,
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

it('lets a guest claim an unclaimed player directly and gates a second claim on host approval', async () => {
  const server = new GameServer(repository());
  const host = { identityId: 'claim-host', deviceId: 'host-phone', epoch: 1 };
  const first = { identityId: 'first-guest', deviceId: 'first-phone', epoch: 1 };
  const second = { identityId: 'second-guest', deviceId: 'second-phone', epoch: 1 };
  const game = await server.publish(
    'claim-approval',
    { players: ['Ada'], settings: { scoringMode: 'direct' } },
    [],
    host,
  );
  const playerId = game.players[0]!.id;
  const direct = await server.join(
    game.invitation,
    'Ada',
    'player',
    first,
    'claim-first',
    playerId,
  );
  expect(
    direct.game?.members.find((member) => member.identityId === first.identityId)?.playerId,
  ).toBe(playerId);
  const requested = await server.join(
    game.invitation,
    'Ada',
    'player',
    second,
    'claim-second',
    playerId,
  );
  expect(requested.game).toBeNull();
  const pending = await server.fetch(game.id, host);
  expect(pending.requests.at(-1)).toMatchObject({ claimPlayerId: playerId, status: 'pending' });
  await server.mutate(
    game.id,
    {
      id: 'approve-second-claim',
      at: new Date().toISOString(),
      command: { type: 'review_join', requestId: 'claim-second', approve: true },
    },
    host,
  );
  expect(
    (await server.fetch(game.id, second)).members.find(
      (member) => member.identityId === second.identityId,
    )?.playerId,
  ).toBe(playerId);
  await expect(
    server.mutate(
      game.id,
      {
        id: 'first-guest-score-after-reassignment',
        at: new Date().toISOString(),
        command: {
          type: 'score',
          subjectId: playerId,
          trackerId: game.settings.primaryTrackerId,
          value: 3,
        },
      },
      first,
    ),
  ).rejects.toThrow('cannot submit scores');
  const scored = await server.mutate(
    game.id,
    {
      id: 'second-guest-score-after-claim',
      at: new Date().toISOString(),
      command: {
        type: 'score',
        subjectId: playerId,
        trackerId: game.settings.primaryTrackerId,
        value: 3,
      },
    },
    second,
  );
  expect(leaderboard(scored)[0]).toMatchObject({ subjectId: playerId, total: 3 });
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

it('resolves invitations publicly and reports browser join, approval, rejection, and retry states', async () => {
  const server = new GameServer(repository());
  const host = { identityId: 'host', deviceId: 'phone', epoch: 1 };
  const guest = {
    identityId: 'browser-guest',
    deviceId: 'browser',
    epoch: 1,
    isAnonymous: true,
  };
  const game = await server.publish(
    'browser-game',
    { name: 'Friday Cards', players: ['Ada'], settings: { joinPolicy: 'approval_required' } },
    [],
    host,
  );

  expect(await server.invitation(game.invitation)).toEqual({
    name: 'Friday Cards',
    joinPolicy: 'approval_required',
    players: [{ id: game.players[0]!.id, name: 'Ada', status: 'active' }],
  });
  await expect(server.invitation('ZZZZZZZZ')).rejects.toThrow('no longer valid');
  expect(await server.joinStatus(game.invitation, guest)).toEqual({
    status: 'not_joined',
    game: null,
  });

  const requested = await server.join(game.invitation, 'Web Guest', 'player', guest, 'first-join');
  expect(requested.game).toBeNull();
  expect((await server.joinStatus(game.invitation, guest)).status).toBe('waiting');
  const pending = (await server.fetch(game.id, host)).requests[0]!;
  await server.mutate(
    game.id,
    {
      id: 'deny-web-guest',
      at: new Date().toISOString(),
      command: { type: 'review_join', requestId: pending.id, approve: false },
    },
    host,
  );
  expect((await server.joinStatus(game.invitation, guest)).status).toBe('rejected');

  const retry = await server.join(game.invitation, 'Web Guest', 'spectator', guest, 'retry-join');
  expect(retry.game).toBeNull();
  const retryRequest = (await server.fetch(game.id, host)).requests.at(-1)!;
  await server.mutate(
    game.id,
    {
      id: 'approve-web-guest',
      at: new Date().toISOString(),
      command: { type: 'review_join', requestId: retryRequest.id, approve: true },
    },
    host,
  );
  const joined = await server.joinStatus(game.invitation, guest);
  expect(joined.status).toBe('joined');
  expect(joined.game?.members.find((member) => member.identityId === guest.identityId)?.role).toBe(
    'spectator',
  );
});

it('keeps browser guest score submission behind the same server permissions', async () => {
  const server = new GameServer(repository());
  const host = { identityId: 'host', deviceId: 'phone', epoch: 1 };
  const guest = { identityId: 'web-player', deviceId: 'browser', epoch: 1, isAnonymous: true };
  let game = await server.publish(
    'browser-score',
    { players: ['Ada'], settings: { scoringMode: 'host_only' } },
    [],
    host,
  );
  game = (await server.join(game.invitation, 'Browser Guest', 'player', guest, 'web-join')).game!;
  const score = {
    id: 'web-score',
    at: new Date().toISOString(),
    command: {
      type: 'score' as const,
      subjectId: game.players.at(-1)!.id,
      trackerId: game.settings.primaryTrackerId,
      value: 8,
    },
  };
  await expect(server.mutate(game.id, score, guest)).rejects.toThrow(
    'Only the host can submit scores',
  );

  game = await server.mutate(
    game.id,
    {
      id: 'allow-web-player',
      at: new Date().toISOString(),
      command: { type: 'settings', patch: { scoringMode: 'approval_required' } },
    },
    host,
  );
  game = await server.mutate(game.id, score, guest);
  expect(game.scores[0]?.status).toBe('pending');
  expect(leaderboard(game)[0]?.total).toBe(0);
  game = await server.mutate(
    game.id,
    {
      id: 'approve-web-score',
      at: new Date().toISOString(),
      command: { type: 'review', scoreId: 'web-score', approve: true },
    },
    host,
  );
  expect(game.scores.find((item) => item.id === 'web-score')?.status).toBe('confirmed');
  expect(leaderboard(game)[0]?.total).toBe(8);
});
