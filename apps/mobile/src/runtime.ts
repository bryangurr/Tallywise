import * as SQLite from 'expo-sqlite';
import * as SecureStore from 'expo-secure-store';
import {
  createClient,
  GameSessions,
  SqliteStore,
  SupabaseTransport,
  type Preset,
} from '@tallywise/client';
import { GameError, type Game } from '@tallywise/domain';
import { verifyThenSync } from './sign-in-flow';
import { createPresetDeletion } from './preset-deletion';
import { createClearData } from './clear-data';

const secureStorage = {
  getItem: (key: string) => SecureStore.getItemAsync(key),
  setItem: (key: string, value: string) => SecureStore.setItemAsync(key, value),
  removeItem: (key: string) => SecureStore.deleteItemAsync(key),
};
export async function openRuntime() {
  const database = await SQLite.openDatabaseAsync('tallywise.db');
  const store = new SqliteStore(database);
  await store.initialize();
  const deviceId = (await store.get<string>('device')) ?? crypto.randomUUID();
  const identityId = (await store.get<string>('identity')) ?? crypto.randomUUID();
  await store.set([
    { key: 'device', value: deviceId },
    { key: 'identity', value: identityId },
  ]);
  const url = process.env.EXPO_PUBLIC_SUPABASE_URL;
  const key = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY;
  const client =
    url && key
      ? createClient(url, key, {
          auth: {
            storage: secureStorage,
            autoRefreshToken: true,
            persistSession: true,
            detectSessionInUrl: false,
          },
        })
      : null;
  const remote = client ? new SupabaseTransport(client) : null;
  const sessions = new GameSessions(store, { identityId, deviceId, epoch: 1 }, remote ?? undefined);
  let presetSync: Promise<unknown> = Promise.resolve();
  function syncPresets<T>(operation: () => Promise<T>) {
    const result = presetSync.then(operation, operation);
    presetSync = result;
    return result;
  }
  const presetDeletion = createPresetDeletion(client, (ids) => sessions.deletePresets(ids));
  async function clearDevicePresets(ownerId: string) {
    const ids = (await sessions.presets()).map(({ id }) => id);
    await sessions.deletePresets(ids, { hideFromRestore: true, ownerId });
  }
  const deleteCloudPresets = (
    ids?: readonly string[],
    options?: Parameters<typeof presetDeletion.deleteCloudPresets>[1] & {
      deviceCopies?: { accountId: string; action: 'clear' | 'keep' };
    },
  ) =>
    syncPresets(async () => {
      await presetDeletion.deleteCloudPresets(ids, options);
      const deviceCopies = options?.deviceCopies;
      if (!deviceCopies) return;
      try {
        if (deviceCopies.action === 'clear') await clearDevicePresets(deviceCopies.accountId);
        else await sessions.keepPresetsOnDevice(deviceCopies.accountId);
      } catch (error) {
        throw new Error(
          'The server copies are gone. Could not update the presets on this device.',
          {
            cause: error,
          },
        );
      }
    });
  const clearData = createClearData(
    client,
    sessions,
    (accountId, location) =>
      deleteCloudPresets(undefined, {
        expectedAccountId: accountId,
        deviceCopies: { accountId, action: location === 'both' ? 'clear' : 'keep' },
      }),
    (ownerId) => syncPresets(() => clearDevicePresets(ownerId)),
  );
  const deletePresets: typeof presetDeletion.deletePresets = (presets, options) =>
    syncPresets(() => presetDeletion.deletePresets(presets, options));
  async function ensureOnlineIdentity() {
    if (!client)
      throw new Error(
        'Shared games need Supabase. Add the connection details to apps/mobile/.env.',
      );
    let {
      data: { session },
    } = await client.auth.getSession();
    if (!session) {
      const result = await client.auth.signInAnonymously();
      if (result.error) throw result.error;
      session = result.data.session;
    }
    if (!session) throw new Error('Guest sign-in could not be created.');
    if (sessions.actor.identityId !== session.user.id)
      await sessions.migrateIdentity(session.user.id, {
        retainCloudOwnership: session.user.is_anonymous,
      });
    return session;
  }
  async function restoreCloud() {
    if (!client) return;
    const { data, error } = await client.auth.getSession();
    if (error) throw error;
    const user = data.session?.user;
    if (user?.is_anonymous && user.id !== sessions.actor.identityId)
      await sessions.migrateIdentity(user.id, { retainCloudOwnership: true });
    if (!user || user.id !== sessions.actor.identityId) return;
    const games = await client.from('games').select('state');
    if (games.error) throw games.error;
    if (user.id !== sessions.actor.identityId) return;
    const local = await sessions.list();
    const remoteIds = new Set((games.data ?? []).map((item) => (item.state as Game).id));
    for (const record of local)
      if (record.cloud && !remoteIds.has(record.game.id))
        await sessions.forgetRemote(record.game.id, user.id);
    for (const item of games.data ?? []) {
      const game = item.state as Game;
      if (!local.some((record) => record.game.id === game.id))
        await sessions.cacheRemote(game, { restoring: true, ownerId: user.id });
    }
    await syncPresets(async () => {
      const presets = await client.from('presets').select('*');
      if (presets.error) throw presets.error;
      for (const preset of presets.data ?? []) {
        await sessions.cachePreset(
          {
            id: preset.id,
            name: preset.name,
            setup: preset.setup,
            ownerId: preset.owner_id,
            updatedAt: preset.updated_at,
            cloud: true,
          },
          { restoring: true },
        );
      }
    });
  }
  function saveCloudPreset(preset: Preset) {
    return syncPresets(async () => {
      if (!client) return;
      const {
        data: { session },
      } = await client.auth.getSession();
      if (!session || session.user.is_anonymous || preset.ownerId !== session.user.id) return;
      const current = (await sessions.presets()).find((item) => item.id === preset.id);
      if (!current || current.deviceOnly || current.updatedAt !== preset.updatedAt) return;
      const result = await client.rpc('save_preset', {
        preset_id: preset.id,
        preset_name: preset.name,
        preset_setup: preset.setup,
        edited_at: preset.updatedAt,
      });
      if (result.error) throw result.error;
      const saved = result.data as {
        id: string;
        name: string;
        setup: Preset['setup'];
        updated_at: string;
      };
      await sessions.cachePreset({
        id: saved.id,
        name: saved.name,
        setup: saved.setup,
        ownerId: session.user.id,
        updatedAt: saved.updated_at,
        cloud: true,
      });
    });
  }
  async function requestCode(email: string) {
    const session = await ensureOnlineIdentity();
    if (session.user.is_anonymous)
      await SecureStore.setItemAsync('tallywise.guestProof', JSON.stringify(session));
    const result = await client!.auth.signInWithOtp({ email });
    if (result.error) {
      const detail = result.error.message.toLowerCase();
      if (
        detail.includes('rate limit') ||
        detail.includes('too many') ||
        detail.includes('frequency')
      )
        throw new Error(
          'A sign-in email was sent recently or the email provider is limiting messages. Wait a little, then try again.',
        );
      throw result.error;
    }
  }
  async function finishAccountMerge() {
    if (!client || !remote) return;
    const proof = await SecureStore.getItemAsync('tallywise.guestProof');
    const {
      data: { session },
    } = await client.auth.getSession();
    if (!session || session.user.is_anonymous) return;
    if (proof) {
      const guest = JSON.parse(proof) as {
        access_token: string;
        refresh_token: string;
        expires_at: number;
        user: { id: string };
      };
      if (guest.user.id !== session.user.id) {
        let guestToken = guest.access_token;
        if (guest.expires_at * 1000 <= Date.now()) {
          const temporary = createClient(url!, key!, {
            auth: { persistSession: false, autoRefreshToken: false },
          });
          const refreshed = await temporary.auth.refreshSession({
            refresh_token: guest.refresh_token,
          });
          if (refreshed.error) throw refreshed.error;
          guestToken = refreshed.data.session!.access_token;
        }
        await remote.request({ action: 'merge_guest', guestToken });
      }
    }
    await sessions.migrateIdentity(session.user.id);
    if (proof) await SecureStore.deleteItemAsync('tallywise.guestProof');
    for (const preset of await sessions.presets())
      if (!preset.cloud && !preset.deviceOnly) await saveCloudPreset(preset);
    for (const record of await sessions.list())
      if (record.game.hostId === session.user.id) {
        await sessions.backup(record.game.id);
        try {
          await sessions.sync(record.game.id);
        } catch (error) {
          // Sync has already saved the current editor and retained the prior queue for review.
          if (!(error instanceof GameError && error.code === 'editor_changed')) throw error;
        }
      }
    await restoreCloud();
  }
  async function verifyCode(email: string, token: string) {
    if (!client) throw new Error('Configure Supabase to sign in.');
    return verifyThenSync(async () => {
      const result = await client.auth.verifyOtp({ email, token, type: 'email' });
      if (result.error) throw result.error;
      if (!result.data.user || result.data.user.is_anonymous)
        throw new Error('The sign-in code did not create an account session.');
      return { email: result.data.user.email ?? email };
    }, finishAccountMerge);
  }
  async function logOut() {
    if (!client) throw new Error('Configure Supabase to sign out.');
    const signedOut = await client.auth.signOut({ scope: 'local' });
    if (signedOut.error) throw signedOut.error;
    const guest = await client.auth.signInAnonymously();
    if (guest.error) throw guest.error;
    if (!guest.data.user) throw new Error('Guest sign-in could not be created.');
    await sessions.migrateIdentity(guest.data.user.id, { retainCloudOwnership: true });
    await SecureStore.deleteItemAsync('tallywise.guestProof');
  }
  return {
    sessions,
    store,
    client,
    remote,
    ensureOnlineIdentity,
    restoreCloud,
    saveCloudPreset,
    deleteCloudPresets,
    clearData,
    deletePresets,
    requestCode,
    verifyCode,
    logOut,
    finishAccountMerge,
    retryAccountSync: finishAccountMerge,
  };
}
export type Runtime = Awaited<ReturnType<typeof openRuntime>>;
