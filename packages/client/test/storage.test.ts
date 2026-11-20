import { DatabaseSync } from 'node:sqlite';
import { expect, it, vi } from 'vitest';
import { GameSessions, SqliteStore, type SqlDatabase } from '../src/index.ts';
import { applyOperation, createGame, leaderboard } from '@tallywise/domain';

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
  const game = await guest.create(preset.setup);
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
