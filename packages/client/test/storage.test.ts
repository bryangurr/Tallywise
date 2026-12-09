import { DatabaseSync } from 'node:sqlite';
import { expect, it, vi } from 'vitest';
import { GameSessions, SqliteStore, type SqlDatabase, type Transport } from '../src/index.ts';
import {
  applyOperation,
  createGame,
  GameError,
  leaderboard,
  type Operation,
} from '@tallywise/domain';

function database(): SqlDatabase {
  const db = new DatabaseSync(':memory:');
  const bridge: SqlDatabase = {
    execAsync: async (sql) => {
      db.exec(sql);
    },
    getFirstAsync: async <T>(sql: string, ...params: string[]) =>
      db.prepare(sql).get(...params) as T | null,
    getAllAsync: async <T>(sql: string, ...params: string[]) =>
      db.prepare(sql).all(...params) as T[],
    runAsync: async (sql, ...params) => {
      db.prepare(sql).run(...params);
    },
    withExclusiveTransactionAsync: async (task) => {
      db.exec('BEGIN IMMEDIATE');
      try {
        await task(bridge);
        db.exec('COMMIT');
      } catch (error) {
        db.exec('ROLLBACK');
        throw error;
      }
    },
  };
  return bridge;
}

it('serializes overlapping SQLite store writes', async () => {
  let transactionActive = false;
  let overlap = false;
  const db: SqlDatabase = {
    execAsync: async () => {},
    getFirstAsync: async () => null,
    getAllAsync: async () => [],
    runAsync: async () => {},
    withExclusiveTransactionAsync: async (task) => {
      if (transactionActive) {
        overlap = true;
        throw new Error('Error code 5: database is locked');
      }
      transactionActive = true;
      try {
        await new Promise((resolve) => setTimeout(resolve, 5));
        await task({
          execAsync: async () => {},
          getFirstAsync: async () => null,
          getAllAsync: async () => [],
          runAsync: async () => {},
        });
      } finally {
        transactionActive = false;
      }
    },
  };
  const store = new SqliteStore(db);

  await Promise.all([
    store.set([{ key: 'first', value: true }]),
    store.set([{ key: 'second', value: true }]),
  ]);

  expect(overlap).toBe(false);
});

it('resumes scores and a durable outbox after restart without replaying an operation twice', async () => {
  const store = new SqliteStore(database());
  await store.initialize();
  const actor = { identityId: 'guest', deviceId: 'phone', epoch: 1 };
  let sessions = new GameSessions(store, actor);
  const game = await sessions.create({ players: ['Ada', 'Lin'] });
  await sessions.dispatch(
    game.id,
    {
      type: 'score',
      subjectId: game.players[0]!.id,
      trackerId: game.settings.primaryTrackerId,
      value: 9,
    },
    { id: 'once', offline: true },
  );
  sessions = new GameSessions(store, actor);
  expect(leaderboard((await sessions.resume(game.id)).game)[0]?.total).toBe(9);
  expect((await sessions.resume(game.id)).queue).toHaveLength(1);
  await sessions.dispatch(
    game.id,
    {
      type: 'score',
      subjectId: game.players[0]!.id,
      trackerId: game.settings.primaryTrackerId,
      value: 9,
    },
    { id: 'once' },
  );
  expect(leaderboard((await sessions.resume(game.id)).game)[0]?.total).toBe(9);
  expect((await sessions.resume(game.id)).queue).toHaveLength(1);
});

it('persists Host score deletion in a local game and durable outbox', async () => {
  const store = new SqliteStore(database());
  await store.initialize();
  const actor = { identityId: 'host', deviceId: 'phone', epoch: 1 };
  let sessions = new GameSessions(store, actor);
  const game = await sessions.create({ players: ['Ada'] });
  const scoreId = 'local-score';
  await sessions.dispatch(
    game.id,
    {
      type: 'score',
      subjectId: game.players[0]!.id,
      trackerId: game.settings.primaryTrackerId,
      value: 9,
    },
    { id: scoreId, offline: true },
  );
  await sessions.dispatch(
    game.id,
    { type: 'delete_score', scoreId },
    { id: 'local-score-deletion', offline: true },
  );

  sessions = new GameSessions(store, actor);
  const resumed = await sessions.resume(game.id);
  expect(leaderboard(resumed.game)[0]?.total).toBe(0);
  expect(resumed.queue.map((operation) => operation.command.type)).toEqual([
    'score',
    'delete_score',
  ]);
  await sessions.dispatch(
    game.id,
    { type: 'delete_score', scoreId },
    { id: 'local-score-deletion', offline: true },
  );
  expect((await sessions.resume(game.id)).game.scores).toEqual([]);
});

it('persists an offline score-card color change and syncs it after restart', async () => {
  const store = new SqliteStore(database());
  await store.initialize();
  const actor = { identityId: 'host', deviceId: 'phone', epoch: 1 };
  let remoteGame = createGame({ players: ['Ada'] }, actor, 'color-sync');
  const transport: Transport = {
    publish: async (record) => {
      remoteGame = { ...record.game, shared: true };
      return remoteGame;
    },
    fetch: async () => remoteGame,
    delete: async () => {},
    mutate: async (_gameId, _operation, _actor) => remoteGame,
    sync: async (record, syncActor) => {
      for (const operation of record.queue)
        remoteGame = applyOperation(remoteGame, syncActor, operation);
      return { game: remoteGame, plan: null };
    },
    resolve: async () => remoteGame,
    join: async () => ({ game: null, gameId: remoteGame.id }),
  };
  let sessions = new GameSessions(store, actor, transport);
  const game = await sessions.create({ players: ['Ada'] });
  await sessions.publish(game.id);
  await sessions.dispatch(
    game.id,
    { type: 'player', playerId: game.players[0]!.id, color: 'coral' },
    { offline: true },
  );
  sessions = new GameSessions(store, actor, transport);
  expect((await sessions.resume(game.id)).game.players[0]?.color).toBe('coral');
  expect((await sessions.resume(game.id)).queue).toHaveLength(1);

  await sessions.sync(game.id);

  expect(remoteGame.players[0]?.color).toBe('coral');
  expect((await sessions.resume(game.id)).queue).toHaveLength(0);
});

it('preserves independent Table rules across rapid settings actions', async () => {
  const store = new SqliteStore(database());
  await store.initialize();
  const actor = { identityId: 'host', deviceId: 'phone', epoch: 1 };
  const sessions = new GameSessions(store, actor);
  const game = await sessions.create({ players: ['Ada'] });

  await Promise.all([
    sessions.dispatch(game.id, { type: 'settings', patch: { scoringMode: 'direct' } }),
    sessions.dispatch(game.id, { type: 'settings', patch: { joinPolicy: 'closed' } }),
    sessions.dispatch(game.id, { type: 'settings', patch: { allowSelfNaming: true } }),
    sessions.dispatch(game.id, { type: 'settings', patch: { allowOlderEdits: true } }),
  ]);

  const saved = await sessions.resume(game.id);
  expect(saved.game.settings).toMatchObject({
    scoringMode: 'direct',
    joinPolicy: 'closed',
    allowSelfNaming: true,
    allowOlderEdits: true,
  });
  expect(saved.queue.map(({ command }) => command.type)).toEqual([
    'settings',
    'settings',
    'settings',
    'settings',
  ]);
});

it('persists activity timestamps and migrates older saved games without losing them', async () => {
  const store = new SqliteStore(database());
  await store.initialize();
  const actor = { identityId: 'guest', deviceId: 'phone', epoch: 1 };
  const sessions = new GameSessions(store, actor);
  vi.useFakeTimers({ toFake: ['Date'] });
  try {
    vi.setSystemTime('2026-11-19T21:00:00Z');
    const game = await sessions.create({ name: 'New game', players: ['Ada'] });
    const created = await sessions.resume(game.id);
    expect(created.createdAt).toBe('2026-11-19T21:00:00.000Z');
    expect(created.lastActivityAt).toBe(created.createdAt);
    vi.setSystemTime('2026-11-19T21:01:00Z');
    await sessions.dispatch(game.id, { type: 'pause', paused: true });
    expect((await sessions.resume(game.id)).lastActivityAt).toBe('2026-11-19T21:01:00.000Z');
  } finally {
    vi.useRealTimers();
  }

  const oldGame = createGame({ name: 'Old saved game', players: ['Lin'] }, actor, 'old-game');
  await store.set([
    {
      key: 'game:old-game',
      value: {
        game: oldGame,
        base: oldGame,
        setup: { name: oldGame.name, players: ['Lin'] },
        queue: [],
        ownerId: actor.identityId,
        syncError: null,
      },
    },
  ]);

  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime('2026-11-19T22:00:00Z');
  const restarted = new GameSessions(store, actor);
  const migrated = await restarted.list();
  vi.useRealTimers();
  expect(migrated.map(({ game: saved }) => saved.name)).toContain('Old saved game');
  expect(await restarted.resume('old-game')).toMatchObject({
    createdAt: '2026-11-19T22:00:00.000Z',
    lastActivityAt: '2026-11-19T22:00:00.000Z',
  });
});

it('keeps a newer unsynced preset when an older cloud response arrives', async () => {
  vi.useFakeTimers({ toFake: ['Date'] });
  try {
    vi.setSystemTime('2026-11-12T18:00:00Z');
    const store = new SqliteStore(database());
    await store.initialize();
    const sessions = new GameSessions(store, {
      identityId: 'account',
      deviceId: 'phone',
      epoch: 1,
    });
    const original = await sessions.savePreset('Original setup', {});
    vi.setSystemTime('2026-11-12T18:01:00Z');
    await sessions.savePreset('New local edit', {}, original.id);
    await sessions.cachePreset({ ...original, cloud: true });
    expect((await sessions.presets())[0]).toMatchObject({ name: 'New local edit', cloud: false });
  } finally {
    vi.useRealTimers();
  }
});

it('keeps a host player assignment replayable after the local identity becomes an authenticated guest', async () => {
  const store = new SqliteStore(database());
  await store.initialize();
  const sessions = new GameSessions(store, { identityId: 'local', deviceId: 'phone', epoch: 1 });
  const game = await sessions.create({});
  await sessions.dispatch(game.id, {
    type: 'assign_member',
    identityId: 'local',
    playerId: game.players[0]!.id,
  });
  await sessions.migrateIdentity('authenticated-guest');
  const record = await sessions.resume(game.id);
  let replayed = createGame(record.setup, sessions.actor, game.id);
  for (const operation of record.queue)
    replayed = applyOperation(replayed, sessions.actor, operation);
  expect(
    replayed.members.find((member) => member.identityId === 'authenticated-guest')?.playerId,
  ).toBe(game.players[0]!.id);
});

it('copies presets into independent sessions and unions guest and account libraries', async () => {
  const store = new SqliteStore(database());
  await store.initialize();
  const guest = new GameSessions(store, { identityId: 'guest', deviceId: 'phone', epoch: 1 });
  const account = new GameSessions(store, { identityId: 'account', deviceId: 'phone', epoch: 1 });
  const preset = await guest.savePreset('Life', {
    trackers: [{ name: 'Life', startingValue: 20 }],
    players: ['Ada', 'Lin'],
  });
  const game = await guest.create({ ...preset.setup, players: ['Ada', 'Lin'] });
  await guest.savePreset(
    'Life',
    { trackers: [{ name: 'Life', startingValue: 40 }], players: ['Ada', 'Lin'] },
    preset.id,
  );
  await account.savePreset('Existing preset', {});
  const existingGame = await account.create({ name: 'Existing game' });
  expect((await guest.resume(game.id)).game.trackers[0]?.startingValue).toBe(20);
  await guest.migrateIdentity('account');
  expect((await guest.presets()).map((preset) => preset.name).sort()).toEqual([
    'Existing preset',
    'Life',
  ]);
  expect((await guest.list()).map((record) => record.game.id).sort()).toEqual(
    [existingGame.id, game.id].sort(),
  );
  expect((await guest.resume(game.id)).game.hostId).toBe('account');
});

it('preserves the local library when a signed-in account logs out to a guest identity', async () => {
  const store = new SqliteStore(database());
  await store.initialize();
  const sessions = new GameSessions(store, {
    identityId: 'signed-in-account',
    deviceId: 'phone',
    epoch: 1,
  });
  const game = await sessions.create({ name: 'Local game', players: ['Ada'] });
  const preset = await sessions.savePreset('Local rules', {});

  await sessions.migrateIdentity('new-anonymous-session');

  expect((await sessions.list()).map((record) => record.game.name)).toEqual(['Local game']);
  expect((await sessions.presets()).map((item) => item.name)).toEqual(['Local rules']);
  expect((await sessions.resume(game.id)).game.hostId).toBe('new-anonymous-session');
  expect((await sessions.resume(game.id)).ownerId).toBe('new-anonymous-session');
  expect((await sessions.presets())[0]?.id).toBe(preset.id);
});

it('keeps Saved player changes separate from game rosters and enforces device name uniqueness', async () => {
  const store = new SqliteStore(database());
  await store.initialize();
  const sessions = new GameSessions(store, { identityId: 'guest', deviceId: 'phone', epoch: 1 });
  const saved = await sessions.savePlayer('Ada');
  const game = await sessions.create({ players: [saved.name] });
  await expect(sessions.savePlayer(' ada ')).rejects.toThrow(
    'A Saved player with that name already exists.',
  );
  await expect(sessions.renameSavedPlayer(saved.id, ' ADA ')).resolves.toMatchObject({
    name: 'ADA',
  });
  await sessions.deleteSavedPlayer(saved.id);

  expect(await sessions.savedPlayers()).toEqual([]);
  expect((await sessions.resume(game.id)).game.players[0]?.name).toBe('Ada');
});

it('deletes an Ongoing game while preserving its device-level Saved players', async () => {
  const store = new SqliteStore(database());
  await store.initialize();
  const calls: string[] = [];
  const transport: Transport = {
    publish: async (record) => record.game,
    fetch: async () => createGame({}, { identityId: 'host', deviceId: 'phone', epoch: 1 }),
    mutate: async (_id, _operation, _actor) =>
      createGame({}, { identityId: 'host', deviceId: 'phone', epoch: 1 }),
    sync: async (record) => ({ game: record.game, plan: null }),
    resolve: async () => createGame({}, { identityId: 'host', deviceId: 'phone', epoch: 1 }),
    join: async () => ({ game: null, gameId: 'unused' }),
    delete: async (id) => {
      calls.push(id);
    },
  };
  const sessions = new GameSessions(
    store,
    { identityId: 'host', deviceId: 'phone', epoch: 1 },
    transport,
  );
  const saved = await sessions.savePlayer('Ada');
  const game = await sessions.create({ players: [saved.name] });
  await sessions.cacheRemote({ ...game, shared: true });

  await sessions.deleteGame(game.id);

  expect(calls).toEqual([game.id]);
  expect(await sessions.list()).toEqual([]);
  expect(await sessions.savedPlayers()).toMatchObject([{ id: saved.id, name: 'Ada' }]);
});

it('keeps a cloud game saved when the server rejects deletion', async () => {
  const store = new SqliteStore(database());
  await store.initialize();
  const game = createGame({}, { identityId: 'host', deviceId: 'phone', epoch: 1 }, 'cloud-delete');
  const transport: Transport = {
    publish: async (record) => record.game,
    fetch: async () => game,
    mutate: async () => game,
    sync: async () => ({ game, plan: null }),
    resolve: async () => game,
    join: async () => ({ game: null, gameId: game.id }),
    delete: async () => {
      throw new GameError('forbidden', 'Only the host can delete this game.');
    },
  };
  const sessions = new GameSessions(
    store,
    { identityId: 'host', deviceId: 'phone', epoch: 1 },
    transport,
  );
  await sessions.cacheRemote({ ...game, shared: true });

  await expect(sessions.deleteGame(game.id)).rejects.toThrow('Only the host can delete this game.');
  expect((await sessions.list()).map(({ game: saved }) => saved.id)).toEqual([game.id]);
});

it('requires a connection for the whole batch when a Past shared game is selected', async () => {
  const store = new SqliteStore(database());
  await store.initialize();
  const actor = { identityId: 'host', deviceId: 'phone', epoch: 1 };
  const shared = createGame({ name: 'Shared Past game' }, actor);
  const deleteRemote = vi.fn<Transport['delete']>().mockResolvedValue(undefined);
  const sessions = new GameSessions(store, actor, {
    publish: async (record) => record.game,
    fetch: async () => shared,
    mutate: async () => shared,
    sync: async () => ({ game: shared, plan: null }),
    resolve: async () => shared,
    join: async () => ({ game: null, gameId: shared.id }),
    delete: deleteRemote,
  });
  const local = await sessions.create({ name: 'Local game' });
  await sessions.cacheRemote({ ...shared, shared: true, lifecycle: 'confirmed' });

  await expect(sessions.deleteGames([local.id, shared.id], { online: false })).rejects.toThrow(
    'Connect to the internet to delete the selected games.',
  );
  expect(deleteRemote).not.toHaveBeenCalled();
  expect(await sessions.list()).toHaveLength(2);
  expect(await sessions.hasPendingDeletions()).toBe(false);

  const localPast = await sessions.create({ name: 'Local Past game' });
  await sessions.dispatch(localPast.id, { type: 'confirm', basis: 'no_winner' });
  await expect(sessions.deleteGames([local.id, localPast.id], { online: false })).resolves.toEqual({
    deletedIds: [local.id, localPast.id],
    failures: [],
  });
  await expect(sessions.deleteGames([shared.id], { online: true })).resolves.toEqual({
    deletedIds: [shared.id],
    failures: [],
  });
  expect(deleteRemote).toHaveBeenCalledExactlyOnceWith(shared.id, actor, 'confirmed');
  await sessions.cacheRemote({ ...shared, shared: true, lifecycle: 'confirmed' });
  expect(await sessions.list()).toEqual([]);
});

it('reports a failed shared deletion and leaves that game available to retry', async () => {
  const store = new SqliteStore(database());
  await store.initialize();
  const actor = { identityId: 'host', deviceId: 'phone', epoch: 1 };
  const shared = createGame({ name: 'Shared game' }, actor);
  const deleteRemote = vi
    .fn<Transport['delete']>()
    .mockRejectedValue(new Error('Connection lost.'));
  const sessions = new GameSessions(store, actor, {
    publish: async (record) => record.game,
    fetch: async () => shared,
    mutate: async () => shared,
    sync: async () => ({ game: shared, plan: null }),
    resolve: async () => shared,
    join: async () => ({ game: null, gameId: shared.id }),
    delete: deleteRemote,
  });
  const local = await sessions.create({ name: 'Local game' });
  await sessions.cacheRemote({ ...shared, shared: true });

  await expect(sessions.deleteGames([local.id, shared.id], { online: true })).resolves.toEqual({
    deletedIds: [local.id],
    failures: [{ gameId: shared.id, gameName: 'Shared game', message: 'Connection lost.' }],
  });
  expect((await sessions.list()).map(({ game }) => game.id)).toEqual([shared.id]);
  expect(await sessions.hasPendingDeletions()).toBe(false);

  deleteRemote.mockResolvedValue(undefined);
  await expect(sessions.deleteGames([shared.id], { online: true })).resolves.toEqual({
    deletedIds: [shared.id],
    failures: [],
  });
  expect(await sessions.list()).toEqual([]);
});

it('queues an online deletion after a transient server failure', async () => {
  const store = new SqliteStore(database());
  await store.initialize();
  const actor = { identityId: 'host', deviceId: 'phone', epoch: 1 };
  const game = createGame({}, actor, 'transient-delete');
  const transport: Transport = {
    publish: async (record) => record.game,
    fetch: async () => game,
    mutate: async () => game,
    sync: async () => ({ game, plan: null }),
    resolve: async () => game,
    join: async () => ({ game: null, gameId: game.id }),
    delete: async () => {
      throw new Error('temporary server failure');
    },
  };
  const sessions = new GameSessions(store, actor, transport);
  await sessions.cacheRemote({ ...game, shared: true });

  await sessions.deleteGame(game.id);

  expect(await sessions.list()).toEqual([]);
  expect(await sessions.hasPendingDeletion(game.id)).toBe(true);
});

it('hides an offline deletion across restart and retries it until the server accepts it', async () => {
  const store = new SqliteStore(database());
  await store.initialize();
  const actor = { identityId: 'host', deviceId: 'phone', epoch: 1 };
  const game = createGame({}, actor, 'queued-delete');
  let attempts = 0;
  const transport: Transport = {
    publish: async (record) => record.game,
    fetch: async () => game,
    mutate: async () => game,
    sync: async () => ({ game, plan: null }),
    resolve: async () => game,
    join: async () => ({ game: null, gameId: game.id }),
    delete: async () => {
      attempts += 1;
      if (attempts === 1) throw new Error('temporary server failure');
    },
  };
  let sessions = new GameSessions(store, actor, transport);
  const saved = await sessions.savePlayer('Ada');
  await sessions.cacheRemote({ ...game, shared: true });

  await sessions.deleteGame(game.id, { offline: true });
  expect(await sessions.list()).toEqual([]);
  sessions = new GameSessions(store, actor, transport);
  expect(await sessions.list()).toEqual([]);
  expect(await sessions.syncPendingDeletions()).toEqual([]);
  expect(await sessions.list()).toEqual([]);
  expect(attempts).toBe(1);
  expect(await sessions.syncPendingDeletions()).toEqual([]);
  expect(await sessions.list()).toEqual([]);
  expect(attempts).toBe(2);
  expect(await sessions.savedPlayers()).toMatchObject([{ id: saved.id, name: 'Ada' }]);
});

it('restores a pending deletion only after a definitive authorization or state rejection', async () => {
  const store = new SqliteStore(database());
  await store.initialize();
  const actor = { identityId: 'host', deviceId: 'phone', epoch: 1 };
  const game = createGame({ name: 'Rejected game' }, actor, 'rejected-delete');
  let failure: Error = new Error('server unavailable');
  const transport: Transport = {
    publish: async (record) => record.game,
    fetch: async () => game,
    mutate: async () => game,
    sync: async () => ({ game, plan: null }),
    resolve: async () => game,
    join: async () => ({ game: null, gameId: game.id }),
    delete: async () => {
      throw failure;
    },
  };
  const sessions = new GameSessions(store, actor, transport);
  await sessions.cacheRemote({ ...game, shared: true });
  await sessions.deleteGame(game.id, { offline: true });

  await sessions.syncPendingDeletions();
  expect(await sessions.list()).toEqual([]);
  expect(await sessions.hasPendingDeletion(game.id)).toBe(true);

  failure = new GameError('forbidden', 'Only the host can delete this game.');
  await expect(sessions.syncPendingDeletions()).resolves.toEqual([
    {
      gameId: game.id,
      gameName: 'Rejected game',
      message: 'Only the host can delete this game.',
    },
  ]);
  expect(await sessions.hasPendingDeletion(game.id)).toBe(false);
  expect((await sessions.list()).map((record) => record.game.id)).toEqual([game.id]);
});

it('treats an already missing remote game as a completed pending deletion', async () => {
  const store = new SqliteStore(database());
  await store.initialize();
  const actor = { identityId: 'host', deviceId: 'phone', epoch: 1 };
  const game = createGame({}, actor, 'missing-delete');
  const transport: Transport = {
    publish: async (record) => record.game,
    fetch: async () => game,
    mutate: async () => game,
    sync: async () => ({ game, plan: null }),
    resolve: async () => game,
    join: async () => ({ game: null, gameId: game.id }),
    delete: async () => {
      throw new GameError('not_found', 'Game not found.');
    },
  };
  const sessions = new GameSessions(store, actor, transport);
  await sessions.cacheRemote({ ...game, shared: true });
  await sessions.deleteGame(game.id, { offline: true });

  await expect(sessions.syncPendingDeletions()).resolves.toEqual([]);
  expect(await sessions.list()).toEqual([]);
  expect(await sessions.hasPendingDeletion(game.id)).toBe(false);
});

it('does not let a cloud refresh restore a game with a pending deletion', async () => {
  const store = new SqliteStore(database());
  await store.initialize();
  const actor = { identityId: 'host', deviceId: 'phone', epoch: 1 };
  const game = createGame({}, actor, 'refresh-delete');
  const sessions = new GameSessions(store, actor);
  await sessions.cacheRemote({ ...game, shared: true });
  await sessions.deleteGame(game.id, { offline: true });

  await sessions.cacheRemote({ ...game, shared: true });

  expect(await sessions.list()).toEqual([]);
  expect(await sessions.hasPendingDeletion(game.id)).toBe(true);
});

it('migrates a hidden pending deletion so a later rejection restores it to the current library', async () => {
  const store = new SqliteStore(database());
  await store.initialize();
  const actor = { identityId: 'guest', deviceId: 'phone', epoch: 1 };
  const game = createGame({ name: 'Migrated game' }, actor, 'migrated-delete');
  const transport: Transport = {
    publish: async (record) => record.game,
    fetch: async () => game,
    mutate: async () => game,
    sync: async () => ({ game, plan: null }),
    resolve: async () => game,
    join: async () => ({ game: null, gameId: game.id }),
    delete: async () => {
      throw new GameError('forbidden', 'Only the host can delete this game.');
    },
  };
  const sessions = new GameSessions(store, actor, transport);
  await sessions.cacheRemote({ ...game, shared: true });
  await sessions.deleteGame(game.id, { offline: true });
  await sessions.migrateIdentity('account');

  await sessions.syncPendingDeletions();

  expect(await sessions.list()).toMatchObject([
    { game: { id: game.id, hostId: 'account' }, ownerId: 'account' },
  ]);
  expect(await sessions.hasPendingDeletion(game.id)).toBe(false);
});

it('preserves the Host outbox when a signed-out Guest joins the same game and signs back in', async () => {
  const store = new SqliteStore(database());
  await store.initialize();
  const actor = { identityId: 'account', deviceId: 'phone', epoch: 1 };
  const game = { ...createGame({}, actor, 'rejoined-game'), shared: true };
  const transport: Transport = {
    publish: async (record) => record.game,
    fetch: async () => game,
    delete: async () => {},
    mutate: async () => game,
    sync: async () => ({ game, plan: null }),
    resolve: async () => game,
    join: async () => ({ game, gameId: game.id }),
  };
  const sessions = new GameSessions(store, actor, transport);
  await sessions.cacheRemote(game);
  await sessions.dispatch(
    game.id,
    { type: 'pause', paused: true },
    { id: 'local-pause', offline: true },
  );

  await sessions.migrateIdentity('guest', { retainCloudOwnership: true });
  await sessions.join('ABC123', 'Guest', 'spectator');
  expect((await sessions.resume(game.id)).game.paused).toBe(false);
  await sessions.migrateIdentity(actor.identityId);

  const restored = await sessions.resume(game.id);
  expect(restored.game.paused).toBe(true);
  expect(restored.queue.map(({ id }) => id)).toEqual(['local-pause']);
  expect(await sessions.list()).toHaveLength(1);
});

it('does not save a completed join under an identity that changed while joining', async () => {
  const store = new SqliteStore(database());
  await store.initialize();
  const actor = { identityId: 'guest', deviceId: 'phone', epoch: 1 };
  const game = { ...createGame({}, { ...actor, identityId: 'different-host' }), shared: true };
  let finishJoin!: (joined: { game: typeof game; gameId: string }) => void;
  const response = new Promise<{ game: typeof game; gameId: string }>((resolve) => {
    finishJoin = resolve;
  });
  const sessions = new GameSessions(store, actor, {
    publish: async () => game,
    fetch: async () => game,
    delete: async () => {},
    mutate: async () => game,
    sync: async () => ({ game, plan: null }),
    resolve: async () => game,
    join: () => response,
  });

  const join = sessions.join('ABC234', 'Guest', 'spectator');
  await sessions.migrateIdentity('account');
  finishJoin({ game, gameId: game.id });
  await expect(join).rejects.toMatchObject({ code: 'unauthorized' });

  expect(await sessions.list()).toEqual([]);
});

it('replays a queued Host deletion only after the Host signs back in after restart', async () => {
  const store = new SqliteStore(database());
  await store.initialize();
  const actor = { identityId: 'account', deviceId: 'phone', epoch: 1 };
  const game = { ...createGame({}, actor, 'signed-out-deletion'), shared: true };
  const remove = vi.fn<Transport['delete']>(async (_id, requester) => {
    if (requester.identityId !== actor.identityId)
      throw new GameError('forbidden', 'Only the Host can delete the game.');
  });
  const transport: Transport = {
    publish: async (record) => record.game,
    fetch: async () => game,
    delete: remove,
    mutate: async () => game,
    sync: async () => ({ game, plan: null }),
    resolve: async () => game,
    join: async () => ({ game, gameId: game.id }),
  };
  let sessions = new GameSessions(store, actor, transport);
  await sessions.cacheRemote(game);
  await sessions.deleteGame(game.id, { offline: true });
  await sessions.migrateIdentity('guest', { retainCloudOwnership: true });
  sessions = new GameSessions(store, { ...actor, identityId: 'guest' }, transport);
  await sessions.join('ABC123', 'Guest', 'spectator');
  expect((await sessions.list()).map((record) => record.game.id)).toEqual([game.id]);
  expect(await sessions.hasPendingDeletions()).toBe(false);
  expect(await sessions.hasPendingDeletion(game.id)).toBe(false);
  await expect(sessions.syncPendingDeletions()).resolves.toEqual([]);
  expect(remove).not.toHaveBeenCalled();

  await sessions.migrateIdentity(actor.identityId);
  expect(await sessions.list()).toEqual([]);
  expect(await sessions.hasPendingDeletion(game.id)).toBe(true);
  await expect(sessions.syncPendingDeletions()).resolves.toEqual([]);
  expect(remove).toHaveBeenCalledExactlyOnceWith(game.id, actor);
  expect(await sessions.hasPendingDeletions()).toBe(false);
  expect(await sessions.list()).toEqual([]);
});

it('explicitly shares a Server-cleared device game with its previously backed up scores', async () => {
  const store = new SqliteStore(database());
  await store.initialize();
  const actor = { identityId: 'account', deviceId: 'phone', epoch: 1 };
  const sessions = new GameSessions(store, actor, {
    fetch: async () => {
      throw new GameError('not_found', 'Game gone.');
    },
    sync: async () => {
      throw new GameError('not_found', 'Game gone.');
    },
    delete: async () => {},
    mutate: async () => {
      throw new Error('Unexpected mutation.');
    },
    resolve: async () => {
      throw new Error('Unexpected reconciliation.');
    },
    join: async () => {
      throw new Error('Unexpected join.');
    },
    publish: async (record, requester, share) => {
      const game = record.queue.reduce(
        (current, operation) => applyOperation(current, requester, operation),
        createGame(record.setup, requester, record.game.id),
      );
      if (share === false) return game;
      return applyOperation(game, requester, {
        id: 'sharing-the-rebuilt-game',
        at: '2026-12-02T20:00:00Z',
        command: { type: 'share', code: 'ABC234' },
        offline: false,
      });
    },
  });
  const game = await sessions.create({ name: 'At home', players: ['Ada'] });
  const score = (value: number) => ({
    type: 'score' as const,
    subjectId: game.players[0]!.id,
    trackerId: game.settings.primaryTrackerId,
    value,
  });
  await sessions.dispatch(game.id, score(5));
  await sessions.backup(game.id);
  await sessions.dispatch(game.id, score(2), { offline: true });
  await sessions.deleteCloudGames([game], game.lifecycle, actor.identityId, {
    keepDeviceCopies: true,
  });
  await sessions.dispatch(game.id, score(3));

  const shared = await sessions.publish(game.id);

  expect(shared.shared).toBe(true);
  expect(shared.scores.map(({ value }) => value)).toEqual([5, 2, 3]);
  expect((await sessions.resume(game.id)).queue).toEqual([]);
});

it('evicts a remotely deleted shared game from this device and preserves Saved players', async () => {
  const store = new SqliteStore(database());
  await store.initialize();
  const sessions = new GameSessions(store, { identityId: 'guest', deviceId: 'phone', epoch: 1 });
  const saved = await sessions.savePlayer('Ada');
  const game = createGame({}, sessions.actor, 'remote-delete');
  await sessions.cacheRemote({ ...game, shared: true });

  await sessions.forgetRemote(game.id);

  expect(await sessions.list()).toEqual([]);
  expect(await sessions.savedPlayers()).toMatchObject([{ id: saved.id, name: 'Ada' }]);
});

it('saves a Player added to an ongoing game when requested', async () => {
  const store = new SqliteStore(database());
  await store.initialize();
  const actor = { identityId: 'host', deviceId: 'phone', epoch: 1 };
  const sessions = new GameSessions(store, actor);
  const game = await sessions.create({ players: ['Ada'] });
  const options = { savePlayer: true };

  await sessions.dispatch(game.id, { type: 'add_player', name: '  Lin  ' }, options);

  const restarted = new GameSessions(store, actor);
  expect((await restarted.resume(game.id)).game.players.map(({ name }) => name)).toEqual([
    'Ada',
    'Lin',
  ]);
  expect(await restarted.savedPlayers()).toMatchObject([{ name: 'Lin' }]);
});

it('keeps an existing Saved player and still adds the Player to the game', async () => {
  const store = new SqliteStore(database());
  await store.initialize();
  const sessions = new GameSessions(store, { identityId: 'host', deviceId: 'phone', epoch: 1 });
  const game = await sessions.create({ players: ['Ada'] });
  const existing = await sessions.savePlayer('Lin');

  await sessions.dispatch(game.id, { type: 'add_player', name: 'lin' }, { savePlayer: true });

  expect((await sessions.resume(game.id)).game.players.map(({ name }) => name)).toEqual([
    'Ada',
    'lin',
  ]);
  expect(await sessions.savedPlayers()).toEqual([existing]);
});

it('adds a Player to the game only when saving is turned off', async () => {
  const store = new SqliteStore(database());
  await store.initialize();
  const sessions = new GameSessions(store, { identityId: 'host', deviceId: 'phone', epoch: 1 });
  const game = await sessions.create({ players: ['Ada'] });

  await sessions.dispatch(game.id, { type: 'add_player', name: 'Lin' }, { savePlayer: false });

  expect((await sessions.resume(game.id)).game.players.map(({ name }) => name)).toEqual([
    'Ada',
    'Lin',
  ]);
  expect(await sessions.savedPlayers()).toEqual([]);
});

it('orders Saved players by recent game use, with alphabetical ties and a selectable alphabetical order', async () => {
  const store = new SqliteStore(database());
  await store.initialize();
  const sessions = new GameSessions(store, { identityId: 'guest', deviceId: 'phone', epoch: 1 });
  vi.useFakeTimers({ toFake: ['Date'] });
  try {
    vi.setSystemTime('2026-11-19T21:00:00Z');
    await sessions.savePlayer('Ada');
    await sessions.savePlayer('Mina');
    expect((await sessions.savedPlayers()).every((player) => player.lastUsedAt === undefined)).toBe(
      true,
    );
    await expect(sessions.create({ players: [] })).rejects.toThrow('Add at least one player.');
    expect((await sessions.savedPlayers()).every((player) => player.lastUsedAt === undefined)).toBe(
      true,
    );
    await sessions.create({ players: ['Ada', 'Mina'] });
    vi.setSystemTime('2026-11-20T21:00:00Z');
    await sessions.savePlayer('Zoe');
    await sessions.create({ players: ['Zoe'] });

    expect((await sessions.savedPlayers()).map((player) => player.name)).toEqual([
      'Zoe',
      'Ada',
      'Mina',
    ]);
    expect((await sessions.savedPlayers('alphabetical')).map((player) => player.name)).toEqual([
      'Ada',
      'Mina',
      'Zoe',
    ]);
    await sessions.setPreference('saved-player-sort', 'alphabetical');
    const restarted = new GameSessions(store, {
      identityId: 'guest',
      deviceId: 'phone',
      epoch: 1,
    });
    await expect(restarted.preference('saved-player-sort', 'recent')).resolves.toBe('alphabetical');
  } finally {
    vi.useRealTimers();
  }
});

it('keeps device Saved players when the account identity changes', async () => {
  const store = new SqliteStore(database());
  await store.initialize();
  const sessions = new GameSessions(store, { identityId: 'guest', deviceId: 'phone', epoch: 1 });
  const player = await sessions.savePlayer('Lin');
  await sessions.migrateIdentity('account');

  expect(await sessions.savedPlayers()).toEqual([player]);
});

it('migrates legacy presets to rule-only data and supports explicit rename and delete', async () => {
  const store = new SqliteStore(database());
  await store.initialize();
  const sessions = new GameSessions(store, { identityId: 'guest', deviceId: 'phone', epoch: 1 });
  const legacy = {
    id: 'legacy',
    name: 'Old game title',
    setup: {
      name: 'Old game title',
      players: ['Old player'],
      teams: ['Old team'],
      trackers: [
        { name: 'Coins', startingValue: 4 },
        { name: 'Stars', startingValue: 30 },
      ],
      primaryTrackerIndex: 1,
      settings: {
        gameType: 'team' as const,
        winRule: 'low_score' as const,
        rounds: 'fixed' as const,
        plannedRounds: 7,
      },
    },
    ownerId: 'guest',
    updatedAt: '2026-11-19T00:00:00.000Z',
    cloud: false,
  };
  await store.set([{ key: 'preset:legacy', value: legacy }]);
  const [migrated] = await sessions.presets();
  expect(migrated?.setup).toMatchObject({
    players: [],
    teams: [],
    trackers: [{ name: 'Points', startingValue: 30 }],
    settings: { winRule: 'low_score', rounds: 'fixed', plannedRounds: 7 },
  });
  expect(migrated?.setup).not.toHaveProperty('name');
  expect(migrated?.setup).not.toHaveProperty('teamAssignments');

  await sessions.renamePreset('legacy', 'Low score rules');
  expect((await sessions.presets())[0]?.name).toBe('Low score rules');
  await sessions.deletePreset('legacy');
  expect(await sessions.presets()).toEqual([]);
});

it('saves only reusable rules and leaves the source game setup and history untouched', async () => {
  const store = new SqliteStore(database());
  await store.initialize();
  const sessions = new GameSessions(store, { identityId: 'guest', deviceId: 'phone', epoch: 1 });
  const setup = {
    name: 'Uno night',
    players: ['Ada', 'Lin'],
    trackers: [{ name: 'Lives', startingValue: 20 }],
    settings: { scoringFormat: 'life' as const, winRule: 'last_standing' as const },
  };
  const game = await sessions.create(setup);
  const preset = await sessions.savePreset('Uno', setup);
  expect(preset.setup).toMatchObject({
    players: [],
    teams: [],
    settings: { scoringFormat: 'life' },
  });
  expect((await sessions.resume(game.id)).game).toMatchObject({
    name: 'Uno night',
    players: [{ name: 'Ada' }, { name: 'Lin' }],
  });
});

it('syncs queued Table rules before marking an existing remote backup current', async () => {
  const store = new SqliteStore(database());
  await store.initialize();
  const actor = { identityId: 'host', deviceId: 'phone', epoch: 1 };
  let remote: ReturnType<typeof createGame> | null = null;
  const transport: Transport = {
    publish: async (record) => {
      if (remote) return structuredClone(remote);
      remote = structuredClone(record.game);
      return structuredClone(remote);
    },
    fetch: async (gameId) => {
      if (!remote || remote.id !== gameId) throw new GameError('not_found', 'Game not found.');
      return structuredClone(remote);
    },
    mutate: async (_gameId, operation, syncActor) => {
      if (!remote) throw new GameError('not_found', 'Game not found.');
      remote = applyOperation(remote, syncActor, operation);
      return structuredClone(remote);
    },
    sync: async (record, syncActor) => {
      if (!remote) throw new GameError('not_found', 'Game not found.');
      for (const operation of record.queue)
        if (!remote.appliedOperationIds.includes(operation.id))
          remote = applyOperation(remote, syncActor, operation);
      return { game: structuredClone(remote), plan: null };
    },
    resolve: async () => {
      if (!remote) throw new GameError('not_found', 'Game not found.');
      return structuredClone(remote);
    },
    join: async () => ({ game: null, gameId: 'unused' }),
    delete: async () => {},
  };
  const sessions = new GameSessions(store, actor, transport);
  const game = await sessions.create({ players: ['Ada'] });
  remote = structuredClone(game);

  await sessions.dispatch(game.id, {
    type: 'settings',
    patch: { scoringMode: 'direct', joinPolicy: 'closed' },
  });
  await sessions.dispatch(game.id, {
    type: 'settings',
    patch: { allowSelfNaming: true },
  });
  await sessions.dispatch(game.id, {
    type: 'settings',
    patch: { allowOlderEdits: true },
  });

  await sessions.backup(game.id);

  const saved = await sessions.resume(game.id);
  expect(saved.game.settings).toMatchObject({
    scoringMode: 'direct',
    joinPolicy: 'closed',
    allowSelfNaming: true,
    allowOlderEdits: true,
  });
  expect(saved.queue).toHaveLength(0);
  expect(saved.cloud).toBe(true);
  expect(remote?.settings).toMatchObject(saved.game.settings);
});

it('keeps existing local Table rules when a cloud sync base lacks their operations', async () => {
  const store = new SqliteStore(database());
  await store.initialize();
  const actor = { identityId: 'host', deviceId: 'phone', epoch: 1 };
  const base = createGame(
    { players: ['Ada'], settings: { scoringMode: 'host_only' } },
    actor,
    'existing-cloud-game',
  );
  const game = structuredClone(base);
  game.settings = {
    ...game.settings,
    scoringMode: 'direct',
    joinPolicy: 'open',
    allowSelfNaming: true,
    allowOlderEdits: true,
  };
  const operation: Operation = {
    id: 'latest-table-rule',
    at: new Date().toISOString(),
    command: { type: 'settings', patch: { joinPolicy: 'open' } },
    offline: false,
  };
  await store.set([
    {
      key: 'game:' + game.id,
      value: {
        game,
        base,
        setup: { name: game.name },
        queue: [operation],
        cloud: true,
        ownerId: actor.identityId,
        syncError: null,
      },
    },
  ]);
  const transport: Transport = {
    publish: async (record) => record.game,
    fetch: async () => base,
    delete: async () => {},
    mutate: async () => base,
    sync: async (record, syncActor) => {
      let synced = structuredClone(record.base);
      for (const queued of record.queue) synced = applyOperation(synced, syncActor, queued);
      return { game: synced, plan: null };
    },
    resolve: async () => base,
    join: async () => ({ game: null, gameId: game.id }),
  };
  const sessions = new GameSessions(store, actor, transport);

  await sessions.sync(game.id);

  expect((await sessions.resume(game.id)).game.settings).toMatchObject({
    scoringMode: 'direct',
    joinPolicy: 'open',
    allowSelfNaming: true,
    allowOlderEdits: true,
  });
});

it('reasserts local Table rules when sync reports an already-applied operation', async () => {
  const store = new SqliteStore(database());
  await store.initialize();
  const actor = { identityId: 'host', deviceId: 'phone', epoch: 1 };
  const base = createGame(
    { players: ['Ada'], settings: { scoringMode: 'host_only' } },
    actor,
    'retried-cloud-sync',
  );
  base.settings.joinPolicy = 'approval_required';
  const operation: Operation = {
    id: 'already-applied-setting',
    at: new Date().toISOString(),
    command: { type: 'settings', patch: { scoringMode: 'direct' } },
    offline: false,
  };
  const local = applyOperation(base, actor, operation);
  const firstResponse = structuredClone(local);
  firstResponse.settings.scoringMode = 'host_only';
  const finalResponse = structuredClone(local);
  finalResponse.settings.joinPolicy = 'open';
  let syncCalls = 0;
  const transport: Transport = {
    publish: async (record) => record.game,
    fetch: async () => finalResponse,
    delete: async () => {},
    mutate: async () => finalResponse,
    sync: async () => {
      syncCalls += 1;
      return {
        game: structuredClone(syncCalls === 1 ? firstResponse : finalResponse),
        plan: null,
      };
    },
    resolve: async () => finalResponse,
    join: async () => ({ game: null, gameId: local.id }),
  };
  await store.set([
    {
      key: 'game:' + local.id,
      value: {
        game: local,
        base,
        setup: { name: local.name },
        queue: [operation],
        cloud: true,
        ownerId: actor.identityId,
        syncError: null,
      },
    },
  ]);
  const sessions = new GameSessions(store, actor, transport);

  await sessions.sync(local.id);

  expect(syncCalls).toBe(2);
  const saved = await sessions.resume(local.id);
  expect(saved.game.settings).toMatchObject({
    scoringMode: 'direct',
    joinPolicy: 'approval_required',
  });
  expect(saved.queue).toHaveLength(2);
  const { gameType: _gameType, rounds: _rounds, ...settingsPatch } = local.settings;
  expect(saved.queue.at(-1)?.command).toMatchObject({
    type: 'settings',
    patch: settingsPatch,
  });
  expect(saved.syncError).toContain('waiting to sync');
});

it('remembers which account has a cloud copy through preset edits and sign-out', async () => {
  const store = new SqliteStore(database());
  await store.initialize();
  const sessions = new GameSessions(store, { identityId: 'account', deviceId: 'phone', epoch: 1 });
  const setup = {
    players: ['Ada'],
    trackers: [{ name: 'Points', startingValue: 0 }],
  };
  const preset = await sessions.savePreset('Rules', setup);
  await sessions.cachePreset({ ...preset, cloud: true });
  await sessions.savePreset('Edited rules', setup, preset.id);
  await sessions.renamePreset(preset.id, 'Renamed rules');
  await sessions.migrateIdentity('guest');

  expect(await sessions.presets()).toEqual([
    expect.objectContaining({
      id: preset.id,
      name: 'Renamed rules',
      ownerId: 'guest',
      cloud: false,
      cloudOwnerId: 'account',
    }),
  ]);
});

it('deletes only the selected Rule presets and can retry the same selection', async () => {
  const store = new SqliteStore(database());
  await store.initialize();
  const sessions = new GameSessions(store, { identityId: 'guest', deviceId: 'phone', epoch: 1 });
  const setup = { players: [], trackers: [{ name: 'Points', startingValue: 0 }] };
  const first = await sessions.savePreset('First', setup);
  const second = await sessions.savePreset('Second', setup);
  const kept = await sessions.savePreset('Kept', setup);
  const selected = [first.id, second.id];

  await sessions.deletePresets(selected);
  await sessions.deletePresets(selected);

  expect((await sessions.presets()).map(({ id }) => id)).toEqual([kept.id]);
});

it('clears device copies and queued changes without retiring account data or restoring cleared copies', async () => {
  const store = new SqliteStore(database());
  await store.initialize();
  const actor = { identityId: 'account', deviceId: 'phone', epoch: 1 };
  let sessions = new GameSessions(store, actor);
  const shared = { ...createGame({ players: ['Ada'] }, actor, 'shared'), shared: true };
  const past = {
    ...createGame({ players: ['Ada'] }, actor, 'past'),
    lifecycle: 'confirmed' as const,
  };
  await sessions.cacheRemote(shared);
  await sessions.cacheRemote(past);
  const local = await sessions.create({ players: ['Ada'] });
  await sessions.rememberVoiceNickname(shared.id, 'A', shared.players[0]!.id);
  await sessions.deleteGame(shared.id, { offline: true });
  const preset = await sessions.savePreset('House rules', {});
  await sessions.cachePreset({ ...preset, cloud: true });
  await sessions.savePlayer('Ada');
  await sessions.setPreference('appearance', 'dark');

  await sessions.clearLocalGames('active');
  await sessions.deletePresets([preset.id], { hideFromRestore: true });
  await sessions.clearSavedPlayers();

  sessions = new GameSessions(store, actor);
  await sessions.cacheRemote(shared, { restoring: true });
  await sessions.cachePreset({ ...preset, cloud: true }, { restoring: true });
  expect((await sessions.list()).map(({ game }) => game.id)).toEqual([past.id]);
  await expect(sessions.resume(local.id)).rejects.toMatchObject({ code: 'not_found' });
  expect(await sessions.hasPendingDeletions()).toBe(false);
  expect(await sessions.presets()).toEqual([]);
  expect(await sessions.savedPlayers()).toEqual([]);
  expect(await sessions.preference('appearance', 'auto')).toBe('dark');
  expect(sessions.actor).toEqual(actor);

  await sessions.cacheRemote(shared);
  expect(await sessions.voiceNicknames(shared.id)).toEqual({});
});
