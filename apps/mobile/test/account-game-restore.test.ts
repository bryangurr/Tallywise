import { DatabaseSync } from 'node:sqlite';
import { afterEach, expect, it, vi } from 'vitest';
import type { SqlDatabase } from '@tallywise/client';
import {
  canRead,
  GameError,
  leaderboard,
  type Actor,
  type Game,
  type Operation,
} from '@tallywise/domain';
import { GameServer, type GameRepository } from '../../../packages/server/src/index';
import { openRuntime } from '../src/runtime';

const native = vi.hoisted(() => ({
  openDatabaseAsync: vi.fn(),
  secureStorage: new Map<string, string>(),
}));

vi.mock('expo-sqlite', () => ({ openDatabaseAsync: native.openDatabaseAsync }));
vi.mock('expo-secure-store', () => ({
  getItemAsync: async (key: string) => native.secureStorage.get(key) ?? null,
  setItemAsync: async (key: string, value: string) => native.secureStorage.set(key, value),
  deleteItemAsync: async (key: string) => native.secureStorage.delete(key),
}));

const email = 'host@example.invalid';
const accountId = 'signed-in-account';
const guestId = 'guest-after-sign-out';

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  native.secureStorage.clear();
});

async function accountDevice() {
  const sqlite = new DatabaseSync(':memory:');
  const database: SqlDatabase = {
    execAsync: async (sql) => sqlite.exec(sql),
    getFirstAsync: async <T>(sql: string, ...params: string[]) =>
      (sqlite.prepare(sql).get(...params) as T | undefined) ?? null,
    getAllAsync: async <T>(sql: string, ...params: string[]) =>
      sqlite.prepare(sql).all(...params) as T[],
    runAsync: async (sql, ...params) => sqlite.prepare(sql).run(...params),
    withExclusiveTransactionAsync: async (write) => {
      sqlite.exec('BEGIN');
      try {
        await write(database);
        sqlite.exec('COMMIT');
      } catch (error) {
        sqlite.exec('ROLLBACK');
        throw error;
      }
    },
  };
  native.openDatabaseAsync.mockResolvedValue(database);
  vi.stubEnv('EXPO_PUBLIC_SUPABASE_URL', 'https://account-restore.invalid');
  vi.stubEnv('EXPO_PUBLIC_SUPABASE_ANON_KEY', 'local-test');
  const history = new Map<string, Game[]>();
  const repository: GameRepository = {
    load: async (id) => structuredClone(history.get(id)?.at(-1) ?? null),
    revision: async (id, revision) =>
      structuredClone(history.get(id)?.find((game) => game.revision === revision) ?? null),
    findInvitation: async () => null,
    commit: async (game, expected) => {
      const versions = history.get(game.id) ?? [];
      if ((versions.at(-1)?.revision ?? -1) !== expected) return false;
      history.set(game.id, [...versions, structuredClone(game)]);
      return true;
    },
    plan: async () => null,
    delete: async () => false,
  };
  const server = new GameServer(repository);
  const presence = new Map<string, { last_seen: string }>();
  const session = (id: string, isAnonymous: boolean) => ({
    access_token: id,
    refresh_token: `${id}-refresh`,
    expires_in: 3600,
    user: { id, email, is_anonymous: isAnonymous },
  });

  // Replace the device's remote Auth, database and Edge Function boundary.
  // The mobile runtime, Supabase SDK, local SQLite and game service all run normally.
  vi.stubGlobal('fetch', async (input: RequestInfo | URL, init?: RequestInit) => {
    const request = new Request(input, init);
    const url = new URL(request.url);
    const identityId = request.headers.get('authorization')?.replace('Bearer ', '') ?? '';
    switch (url.pathname) {
      case '/auth/v1/otp':
      case '/auth/v1/logout':
        return Response.json({});
      case '/auth/v1/signup':
        return Response.json(session(guestId, true));
      case '/auth/v1/verify':
        return Response.json(session(accountId, false));
      case '/rest/v1/presets':
        return Response.json([]);
      case '/rest/v1/games':
        return Response.json(
          [...history.values()]
            .map((versions) => versions.at(-1)!)
            .filter((game) => canRead(game, identityId))
            .map((state) => ({ state })),
        );
      case '/rest/v1/rpc/host_heartbeat': {
        const { game_key, device_id, editor_epoch } = await request.json();
        const game = await repository.load(game_key);
        if (
          game?.hostId !== identityId ||
          game.editor.deviceId !== device_id ||
          game.editor.epoch !== editor_epoch
        )
          return Response.json(
            { code: '42501', message: 'Not the active host editor' },
            { status: 403 },
          );
        presence.set(game_key, { last_seen: new Date().toISOString() });
        return Response.json(null);
      }
      case '/functions/v1/game-api': {
        const operation = await request.json();
        const actor: Actor = {
          identityId,
          isAnonymous: identityId === guestId,
          deviceId: operation.deviceId,
          epoch: operation.epoch ?? 1,
        };
        try {
          switch (operation.action) {
            case 'merge_guest':
              return Response.json({ merged: true });
            case 'publish':
              return Response.json(
                await server.publish(
                  operation.gameId,
                  operation.setup,
                  operation.operations,
                  actor,
                  operation.share,
                ),
              );
            case 'fetch':
              return Response.json(await server.fetch(operation.gameId, actor));
            case 'sync':
              return Response.json(
                await server.sync(
                  operation.gameId,
                  operation.baseRevision,
                  operation.operations,
                  actor,
                ),
              );
            case 'mutate':
              return Response.json(
                await server.mutate(operation.gameId, operation.operation, actor),
              );
          }
        } catch (error) {
          if (error instanceof GameError)
            return Response.json({ code: error.code, error: error.message }, { status: 409 });
          throw error;
        }
      }
    }
    throw new Error(`Unexpected test request ${request.method} ${url.pathname}`);
  });

  const runtime = await openRuntime();
  await (await runtime.verifyCode(email, '123456')).sync();
  const game = await runtime.sessions.create({ name: 'Game Night', players: ['Ada'] });
  await runtime.sessions.publish(game.id);
  const score = (value: number): Operation['command'] => ({
    type: 'score',
    value,
    subjectId: game.players[0]!.id,
    trackerId: game.settings.primaryTrackerId,
  });
  return { runtime, server, game, score, presence };
}

it('retains a queued score when the signed-out guest refreshes before the account signs back in', async () => {
  const { runtime, server, game, score } = await accountDevice();
  const phone = runtime.sessions.actor;
  await runtime.sessions.dispatch(game.id, score(7), { id: 'offline-score', offline: true });
  expect((await runtime.sessions.resume(game.id)).queue.map(({ id }) => id)).toEqual([
    'offline-score',
  ]);
  expect((await server.fetch(game.id, phone)).scores).toEqual([]);

  await runtime.logOut();
  const restarted = await openRuntime();
  await restarted.restoreCloud();
  await restarted.requestCode(email);
  await (await restarted.verifyCode(email, '123456')).sync();

  const restored = await restarted.sessions.resume(game.id);
  expect(leaderboard(restored.game)[0]?.total).toBe(7);
  expect(restored.queue).toEqual([]);
  expect(restored.reviewQueue ?? []).toEqual([]);
  expect((await server.fetch(game.id, phone)).scores.map(({ value }) => value)).toEqual([7]);
});

it('keeps a private game playable as a Guest and syncs signed-in and Guest scores after returning to the account', async () => {
  const { runtime, server } = await accountDevice();
  const phone = runtime.sessions.actor;
  const game = await runtime.sessions.create({ name: 'Kitchen Table', players: ['Ada'] });
  const score = (value: number): Operation['command'] => ({
    type: 'score',
    value,
    subjectId: game.players[0]!.id,
    trackerId: game.settings.primaryTrackerId,
  });
  await runtime.sessions.dispatch(game.id, score(2));
  await runtime.sessions.backup(game.id);
  await runtime.sessions.dispatch(game.id, score(5), { id: 'signed-in-score', offline: true });

  await runtime.logOut();
  const restarted = await openRuntime();
  await restarted.restoreCloud();
  const local = await restarted.sessions.resume(game.id);
  expect(local.game.hostId).toBe(guestId);
  expect(leaderboard(local.game)[0]?.total).toBe(7);
  await restarted.sessions.dispatch(game.id, score(3), { id: 'guest-score', offline: true });
  expect(leaderboard(await server.fetch(game.id, phone))[0]?.total).toBe(2);

  await restarted.requestCode(email);
  await (await restarted.verifyCode(email, '123456')).sync();
  const restored = await restarted.sessions.resume(game.id);
  expect(restored.game.hostId).toBe(accountId);
  expect(leaderboard(restored.game)[0]?.total).toBe(10);
  expect(restored.queue).toEqual([]);
  expect(leaderboard(await server.fetch(game.id, phone))[0]?.total).toBe(10);
  expect(
    (await restarted.sessions.list()).filter(({ game }) => game.name === 'Kitchen Table'),
  ).toHaveLength(1);
});

it('refreshes an older cached editor before scoring after reauthentication on the same phone', async () => {
  const { runtime, server, game, score, presence } = await accountDevice();
  const phone = runtime.sessions.actor;
  const tablet = { ...phone, deviceId: 'tablet' };
  const takeOver = (id: string): Operation => ({
    id,
    at: '2026-12-02T20:00:00Z',
    offline: false,
    command: { type: 'takeover', acknowledgeUnsynced: true },
  });
  const tabletGame = await server.mutate(game.id, takeOver('tablet-takeover'), tablet);
  await runtime.sessions.sync(game.id);
  expect((await runtime.sessions.resume(game.id)).game.editor).toEqual(tabletGame.editor);
  const current = await server.mutate(game.id, takeOver('phone-takeover'), phone);
  expect(current.editor).toEqual({ deviceId: phone.deviceId, epoch: 3 });

  await runtime.logOut();
  const restarted = await openRuntime();
  await restarted.restoreCloud();
  await restarted.requestCode(email);
  const scoringDuringRestore = new Promise<Game>((resolve) => {
    const unsubscribe = restarted.sessions.subscribe(() => {
      if (restarted.sessions.actor.identityId !== accountId) return;
      unsubscribe();
      // A game's screen can dispatch as soon as the signed-in library appears.
      resolve(restarted.sessions.dispatch(game.id, score(3)));
    });
  });
  const verified = await restarted.verifyCode(email, '123456');
  await Promise.all([scoringDuringRestore, verified.sync()]);

  const restored = await restarted.sessions.resume(game.id);
  expect(restarted.sessions.actor.deviceId).toBe(phone.deviceId);
  expect(restored.game.editor).toEqual(current.editor);
  expect(restored.queue).toEqual([]);
  expect(restored.reviewQueue ?? []).toEqual([]);
  expect(restored.game.reconciling).toBe(false);

  const heartbeat = await restarted.client!.rpc('host_heartbeat', {
    game_key: game.id,
    device_id: restarted.sessions.actor.deviceId,
    editor_epoch: restored.game.editor.epoch,
  });
  expect(heartbeat.error).toBeNull();
  expect(presence.get(game.id)?.last_seen).toBeTruthy();
  expect(leaderboard(await server.fetch(game.id, phone))[0]?.total).toBe(3);
});

it('retains earlier editor work for review when a different device is the active editor', async () => {
  const { runtime, server, game, score, presence } = await accountDevice();
  const phone = runtime.sessions.actor;
  await runtime.sessions.dispatch(game.id, score(7), { id: 'earlier-editor-score', offline: true });
  await runtime.logOut();
  const tablet = { ...phone, deviceId: 'tablet' };
  const other = await server.mutate(
    game.id,
    {
      id: 'tablet-takeover',
      at: '2026-12-02T20:00:00Z',
      command: { type: 'takeover', acknowledgeUnsynced: true },
    },
    tablet,
  );

  const restarted = await openRuntime();
  await restarted.restoreCloud();
  await restarted.requestCode(email);
  // A fresh heartbeat from the tablet confirms which installation can edit.
  const account = await restarted.verifyCode(email, '123456');
  const heartbeat = await restarted.client!.rpc('host_heartbeat', {
    game_key: game.id,
    device_id: tablet.deviceId,
    editor_epoch: other.editor.epoch,
  });
  expect(heartbeat.error).toBeNull();
  expect(presence.get(game.id)?.last_seen).toBeTruthy();
  await account.sync();

  const restored = await restarted.sessions.resume(game.id);
  expect(restored.game.editor).toEqual({ deviceId: tablet.deviceId, epoch: 2 });
  expect(restored.queue).toEqual([]);
  expect(restored.reviewQueue?.map(({ id }) => id)).toEqual(['earlier-editor-score']);
  await expect(restarted.sessions.dispatch(game.id, score(3))).rejects.toMatchObject({
    code: 'editor_changed',
    message: 'Another device is editing this game.',
  });
  expect((await server.fetch(game.id, phone)).scores).toEqual([]);

  await restarted.logOut();
  await restarted.restoreCloud();
  await restarted.requestCode(email);
  await (await restarted.verifyCode(email, '123456')).sync();
  expect((await restarted.sessions.resume(game.id)).reviewQueue?.map(({ id }) => id)).toEqual([
    'earlier-editor-score',
  ]);

  await restarted.sessions.dispatch(game.id, { type: 'takeover', acknowledgeUnsynced: true });
  await restarted.sessions.dispatch(game.id, score(3));
  await restarted.sessions.sync(game.id);
  expect((await restarted.sessions.resume(game.id)).reviewQueue?.map(({ id }) => id)).toEqual([
    'earlier-editor-score',
  ]);
  expect(leaderboard(await server.fetch(game.id, phone))[0]?.total).toBe(3);
});
