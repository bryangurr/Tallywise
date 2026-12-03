import { createClient, GameSessions, SupabaseTransport, type Store } from '@tallywise/client';
import { createGame } from '@tallywise/domain';
import { expect, it, vi } from 'vitest';
import { createClearData } from '../src/clear-data';
import { createPresetDeletion } from '../src/preset-deletion';

function setup() {
  const actor = { identityId: 'account', deviceId: 'phone', epoch: 1 };
  const fetch = vi.fn<typeof globalThis.fetch>();
  const client = createClient('https://tallywise.example', 'test-key', {
    auth: { autoRefreshToken: false, persistSession: false },
    global: { fetch },
  });
  const getSession = vi.spyOn(client.auth, 'getSession').mockResolvedValue({
    data: {
      session: {
        access_token: 'token',
        refresh_token: 'refresh-token',
        expires_in: 3600,
        token_type: 'bearer',
        user: {
          id: actor.identityId,
          app_metadata: {},
          user_metadata: {},
          aud: '',
          created_at: '',
        },
      },
    },
    error: null,
  });
  const records = new Map<string, unknown>();
  const store: Store = {
    get: async <T>(key: string) => (records.get(key) as T | undefined) ?? null,
    list: async <T>(prefix: string) =>
      [...records].filter(([key]) => key.startsWith(prefix)).map(([, value]) => value as T),
    set: async (entries) => {
      for (const { key, value } of entries) records.set(key, value);
    },
    remove: async (...keys) => {
      for (const key of keys) records.delete(key);
    },
  };
  const sessions = new GameSessions(store, actor, new SupabaseTransport(client));
  const { deleteCloudPresets } = createPresetDeletion(client, (ids) => sessions.deletePresets(ids));
  const clearLocalPresets = async (ownerId: string) => {
    const ids = (await sessions.presets()).map(({ id }) => id);
    await sessions.deletePresets(ids, { hideFromRestore: true, ownerId });
  };
  const clearData = createClearData(
    client,
    sessions,
    async (accountId, location) => {
      await deleteCloudPresets(undefined, { expectedAccountId: accountId });
      if (location === 'both') await clearLocalPresets(accountId);
      else await sessions.keepPresetsOnDevice(accountId);
    },
    clearLocalPresets,
  );
  return { actor, sessions, clearData, getSession, fetch };
}

it('clears Both using the Host’s server library and reports failures without losing device copies', async () => {
  const { actor, sessions, clearData, fetch } = setup();
  const cached = (id: string, name: string) => ({
    ...createGame({ name, players: ['Ada'] }, actor, id),
    shared: true,
  });
  const blockedGame = cached('blocked', 'Blocked game');
  const past = { ...cached('past', 'Past game'), lifecycle: 'confirmed' as const };
  const otherHost = { ...cached('other-host', 'Joined game'), hostId: 'another-account' };
  await sessions.cacheRemote(blockedGame);
  await sessions.cacheRemote(past);
  await sessions.cacheRemote(otherHost);
  const local = await sessions.create({ players: ['Ada'] });
  const preset = await sessions.savePreset('Rules', {});
  await sessions.savePlayer('Ada');

  const deleted: unknown[] = [];
  fetch.mockImplementation(async (input, init) => {
    const url = new URL(String(input));
    if (url.pathname.endsWith('/games')) {
      expect(url.searchParams.get('host_id')).toBe('eq.account');
      expect(url.searchParams.get('state->>lifecycle')).toBe('eq.active');
      if (url.searchParams.has('id')) return Response.json([]);
      return Response.json([
        { id: 'uncached', name: 'Uncached game' },
        { id: blockedGame.id, name: blockedGame.name },
      ]);
    }
    if (url.pathname.endsWith('/presets'))
      return Response.json({ message: 'Preset deletion failed' }, { status: 503 });
    const body = JSON.parse(String(init?.body));
    deleted.push(body);
    return body.gameId === blockedGame.id
      ? Response.json({ error: 'The game changed', code: 'invalid_state' }, { status: 409 })
      : Response.json({ deleted: true });
  });

  const errors = await clearData(['ongoing', 'presets', 'players'], 'both', { online: true });

  expect(deleted).toEqual([
    { action: 'delete_scoped', lifecycle: 'active', gameId: 'uncached' },
    { action: 'delete_scoped', lifecycle: 'active', gameId: blockedGame.id },
  ]);
  expect(errors).toEqual([
    'Ongoing games · Blocked game: The game changed',
    'Rule presets: Preset deletion failed',
  ]);
  expect((await sessions.list()).map(({ game }) => game.id)).toEqual([blockedGame.id, past.id]);
  await expect(sessions.resume(local.id)).rejects.toMatchObject({ code: 'not_found' });
  expect((await sessions.presets()).map(({ id }) => id)).toEqual([preset.id]);
  expect(await sessions.savedPlayers()).toEqual([]);
  expect(await sessions.hasPendingDeletions()).toBe(false);
});

it('clears only the selected Past games and cloud presets for Server', async () => {
  const { actor, sessions, clearData, fetch } = setup();
  const cachedPast = {
    ...createGame({ name: 'Past game', players: ['Ada'] }, actor, 'past'),
    lifecycle: 'confirmed' as const,
    shared: true,
  };
  await sessions.cacheRemote(cachedPast);
  const local = await sessions.create({ players: ['Ada'] });
  const preset = await sessions.savePreset('Rules', {});
  await sessions.cachePreset({ ...preset, cloud: true });
  await sessions.savePlayer('Ada');

  const deleted: unknown[] = [];
  fetch.mockImplementation(async (input, init) => {
    const url = new URL(String(input));
    if (url.pathname.endsWith('/games')) {
      expect(url.searchParams.get('state->>lifecycle')).toBe('eq.confirmed');
      return Response.json(
        url.searchParams.has('id') ? [] : [{ id: cachedPast.id, name: cachedPast.name }],
      );
    }
    if (url.pathname.endsWith('/presets')) {
      expect(init?.method).toBe('DELETE');
      expect(url.searchParams.get('owner_id')).toBe('eq.account');
      return new Response(null, { status: 204 });
    }
    deleted.push(JSON.parse(String(init?.body)));
    return Response.json({ error: 'Already gone', code: 'not_found' }, { status: 404 });
  });

  await expect(clearData(['past', 'presets'], 'server', { online: true })).resolves.toEqual([]);

  expect(deleted).toEqual([{ action: 'delete_scoped', lifecycle: 'confirmed', gameId: 'past' }]);
  await sessions.cacheRemote(cachedPast, { restoring: true });
  expect((await sessions.list()).map(({ game }) => game.id)).toEqual([local.id]);
  expect(await sessions.presets()).toMatchObject([
    { id: preset.id, cloud: false, deviceOnly: true },
  ]);
  expect((await sessions.savedPlayers()).map(({ name }) => name)).toEqual(['Ada']);
  expect((await sessions.renamePreset(preset.id, 'New rules')).deviceOnly).toBeUndefined();
});

it('keeps an unshared backed-up game and its queued score when clearing the Server only', async () => {
  const { sessions, clearData, fetch } = setup();
  const game = await sessions.create({ name: 'At home', players: ['Ada'] });
  fetch.mockImplementation(async (input, init) => {
    const url = new URL(String(input));
    if (url.pathname.endsWith('/games'))
      return Response.json(url.searchParams.has('id') ? [] : [{ id: game.id, name: game.name }]);
    const { action } = JSON.parse(String(init?.body));
    if (action === 'fetch') return Response.json(game);
    if (action === 'delete_scoped') return Response.json({ deleted: true });
    throw new Error(`Unexpected request ${action}`);
  });
  await sessions.backup(game.id);
  const score = {
    type: 'score',
    subjectId: game.players[0]!.id,
    trackerId: game.settings.primaryTrackerId,
    value: 4,
  } as const;
  await sessions.dispatch(game.id, score, { id: 'device-score', offline: true });

  await expect(clearData(['ongoing'], 'server', { online: true })).resolves.toEqual([]);

  expect((await sessions.resume(game.id)).game.scores.map(({ value }) => value)).toEqual([4]);
  expect((await sessions.resume(game.id)).queue.map(({ id }) => id)).toEqual(['device-score']);
  fetch.mockClear();
  await sessions.cacheRemote(game, { restoring: true });
  await sessions.backup(game.id);
  await sessions.dispatch(game.id, score, { id: 'another-device-score' });
  await sessions.backup(game.id);
  expect(fetch).not.toHaveBeenCalled();
  expect((await sessions.resume(game.id)).game.scores.map(({ value }) => value)).toEqual([4, 4]);

  await expect(clearData(['ongoing'], 'both', { online: true })).resolves.toEqual([]);
  expect(await sessions.list()).toEqual([]);
});

it('does not make a network request when prerequisites fail or Local is selected', async () => {
  const { sessions, clearData, fetch, getSession } = setup();
  await sessions.create({ players: ['Ada'] });
  await sessions.savePlayer('Ada');

  await expect(clearData(['ongoing'], 'both', { online: false })).rejects.toThrow('internet');
  await expect(clearData(['players'], 'server', { online: true })).rejects.toThrow('device');
  getSession.mockResolvedValue({ data: { session: null }, error: null });
  await expect(clearData(['ongoing'], 'both', { online: true })).rejects.toThrow('Sign in');
  expect(await sessions.list()).toHaveLength(1);
  expect(await sessions.savedPlayers()).toHaveLength(1);

  await expect(clearData(['ongoing', 'players'], 'local', { online: false })).resolves.toEqual([]);
  expect(await sessions.list()).toEqual([]);
  expect(await sessions.savedPlayers()).toEqual([]);
  expect(fetch).not.toHaveBeenCalled();
});
