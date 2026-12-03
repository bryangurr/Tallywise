import {
  applyOperation,
  createGame,
  ensure,
  GameError,
  normalizeVoiceName,
  operationSchema,
  type Actor,
  type Command,
  type Game,
  type Operation,
  type ReconciliationPlan,
  type Resolution,
  type Setup,
} from '@tallywise/domain';
import type { Store } from './storage.ts';
import { earliestGameActivity, latestGameActivity } from './library.ts';

export interface SavedGame {
  game: Game;
  base: Game;
  setup: Setup;
  createdAt?: string;
  lastActivityAt?: string;
  queue: Operation[];
  reviewQueue?: Operation[];
  cloud?: boolean;
  deviceOnly?: boolean;
  localOrigin?: boolean;
  // A signed-out local copy can rejoin its original account game.
  sourceAccountId?: string;
  ownerId: string;
  syncError: string | null;
}
export interface Preset {
  id: string;
  name: string;
  setup: Setup;
  ownerId: string;
  updatedAt: string;
  cloud: boolean;
  // Server-only clearing keeps the device copy out of automatic backups until it is edited.
  deviceOnly?: boolean;
  // A legacy device copy can attest to a cloud copy without knowing its account ID.
  cloudOwnerId?: string | true;
}
export interface SavedPlayer {
  id: string;
  name: string;
  lastUsedAt?: string;
}
export interface GameDeletionRejection {
  gameId: string;
  gameName: string;
  message: string;
}
type PendingDeletion = { gameId: string; queuedAt: string };
type DeletionResult =
  { kind: 'deleted' } | { kind: 'rejected'; error: GameError } | { kind: 'retry'; error: unknown };
export type SavedPlayerSort = 'recent' | 'alphabetical';
export interface Transport {
  invitation?(code: string): Promise<{
    name: string;
    joinPolicy: 'open' | 'approval_required' | 'closed';
    players: { id: string; name: string; status: string }[];
  }>;
  publish(record: SavedGame, actor: Actor, share?: boolean): Promise<Game>;
  fetch(gameId: string): Promise<Game>;
  delete(gameId: string, actor: Actor, lifecycle?: Game['lifecycle']): Promise<void>;
  mutate(gameId: string, operation: Operation, actor: Actor): Promise<Game>;
  sync(record: SavedGame, actor: Actor): Promise<{ game: Game; plan: ReconciliationPlan | null }>;
  resolve(gameId: string, decisions: Record<string, Resolution>, actor: Actor): Promise<Game>;
  join(
    code: string,
    name: string,
    role: 'player' | 'spectator',
    actor: Actor,
    claimPlayerId?: string,
  ): Promise<{ game: Game | null; gameId: string }>;
}
export class GameSessions {
  private listeners = new Set<() => void>();
  private deletedGameIds = new Set<string>();
  private pending: Promise<unknown> = Promise.resolve();
  private gameStorageReady?: Promise<void>;
  constructor(
    private store: Store,
    public actor: Actor,
    private transport?: Transport,
  ) {}
  subscribe(listener: () => void) {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }
  preference<T>(key: string, fallback: T): Promise<T> {
    return this.store.get<T>('preference:' + key).then((value) => value ?? fallback);
  }
  async setPreference<T>(key: string, value: T) {
    await this.store.set([{ key: 'preference:' + key, value }]);
  }
  async voiceNicknames(gameId: string): Promise<Record<string, string>> {
    const record = await this.resume(gameId);
    const aliases =
      (await this.store.get<Record<string, string>>(this.voiceNicknamesKey(gameId))) ?? {};
    const subjects = new Set(
      [...record.game.players, ...record.game.teams].map((subject) => subject.id),
    );
    return Object.fromEntries(
      Object.entries(aliases).filter(([, subjectId]) => subjects.has(subjectId)),
    );
  }
  async rememberVoiceNickname(gameId: string, nickname: string, subjectId: string) {
    const record = await this.resume(gameId);
    ensure(
      record.game.hostId === this.actor.identityId,
      'forbidden',
      'Only the Host can remember a voice nickname.',
    );
    ensure(
      [...record.game.players, ...record.game.teams].some((subject) => subject.id === subjectId),
      'not_found',
      'Choose a current Player or Team for this nickname.',
    );
    const key = normalizeVoiceName(nickname);
    ensure(key.length > 0, 'invalid_input', 'Enter a nickname before saving it.');
    const aliases =
      (await this.store.get<Record<string, string>>(this.voiceNicknamesKey(gameId))) ?? {};
    aliases[key] = subjectId;
    await this.store.set([{ key: this.voiceNicknamesKey(gameId), value: aliases }]);
  }
  private voiceNicknamesKey(gameId: string, ownerId = this.actor.identityId) {
    return 'owned-voice-nicknames:' + ownerId + ':' + gameId;
  }
  private gameKey(gameId: string, ownerId = this.actor.identityId) {
    return 'owned-game:' + ownerId + ':' + gameId;
  }
  private deletionKey(gameId: string, ownerId = this.actor.identityId) {
    return 'owned-deletion:' + ownerId + ':' + gameId;
  }
  private clearedGameKey(gameId: string) {
    return 'owned-cleared-game:' + this.actor.identityId + ':' + gameId;
  }
  private gameRecords(ownerId = this.actor.identityId) {
    return this.store.list<SavedGame>(this.gameKey('', ownerId));
  }
  private prepareGameStorage() {
    this.gameStorageReady ??= this.migrateLegacyGames().catch((error) => {
      this.gameStorageReady = undefined;
      throw error;
    });
    return this.gameStorageReady;
  }
  private async migrateLegacyGames() {
    for (const record of await this.store.list<SavedGame>('game:')) {
      const { ownerId, game } = record;
      const key = this.gameKey(game.id, ownerId);
      if (!(await this.store.get(key))) {
        const aliases = await this.store.get('voice-nicknames:' + game.id);
        const deletion = await this.store.get<PendingDeletion>('deletion:' + game.id);
        await this.store.set([
          {
            key,
            value: {
              ...record,
              localOrigin:
                !record.cloud ||
                Object.keys(record.setup).some((key) => key !== 'name') ||
                (!game.shared && game.editor.deviceId === this.actor.deviceId),
            },
          },
          ...(aliases ? [{ key: this.voiceNicknamesKey(game.id, ownerId), value: aliases }] : []),
          ...(deletion ? [{ key: this.deletionKey(game.id, ownerId), value: deletion }] : []),
        ]);
      }
      await this.store.remove(
        'game:' + game.id,
        'voice-nicknames:' + game.id,
        'deletion:' + game.id,
      );
    }
  }
  private notify() {
    for (const listener of this.listeners) listener();
  }
  private serial<T>(task: () => Promise<T>): Promise<T> {
    const run = async () => {
      await this.prepareGameStorage();
      return task();
    };
    const next = this.pending.then(run, run);
    this.pending = next.catch(() => {});
    return next;
  }
  private async remoteDeletionResult(
    gameId: string,
    lifecycle?: Game['lifecycle'],
  ): Promise<DeletionResult> {
    const transport = this.transport;
    ensure(transport, 'offline', 'Connect to delete this game.');
    try {
      if (lifecycle) await transport.delete(gameId, this.actor, lifecycle);
      else await transport.delete(gameId, this.actor);
      return { kind: 'deleted' };
    } catch (error) {
      if (error instanceof GameError && error.code === 'not_found') {
        return { kind: 'deleted' };
      }
      if (
        error instanceof GameError &&
        (error.code === 'forbidden' || error.code === 'invalid_state' || error.code === 'conflict')
      ) {
        return { kind: 'rejected', error };
      }
      return { kind: 'retry', error };
    }
  }
  private async applyDeletionResult(
    gameId: string,
    result: DeletionResult,
    source: 'online' | 'sync',
  ) {
    if (result.kind === 'deleted') {
      await this.removeSavedGame(gameId);
      this.notify();
    } else if (result.kind === 'retry' && source === 'online') {
      await this.store.set([
        { key: this.deletionKey(gameId), value: { gameId, queuedAt: new Date().toISOString() } },
      ]);
      this.notify();
    } else if (result.kind === 'rejected' && source === 'sync') {
      await this.store.remove(this.deletionKey(gameId));
      this.notify();
    }
    return result;
  }
  list() {
    return this.serial(async () => {
      const tombstones = await this.pendingDeletionIds();
      const records = (await this.gameRecords()).filter(
        (record) => !tombstones.has(record.game.id),
      );
      const migrationTime = new Date().toISOString();
      const migrated = records.map((record) => {
        // Older saves have no creation timestamp; use their earliest known activity or this read time.
        const createdAt = record.createdAt ?? earliestGameActivity(record.game) ?? migrationTime;
        const lastActivityAt =
          record.lastActivityAt ?? latestGameActivity(record.game) ?? createdAt;
        return record.createdAt && record.lastActivityAt
          ? record
          : { ...record, createdAt, lastActivityAt };
      });
      const changed = migrated.filter((record, index) => record !== records[index]);
      if (changed.length) {
        await this.store.set(
          changed.map((record) => ({ key: this.gameKey(record.game.id), value: record })),
        );
      }
      return migrated;
    });
  }
  async resume(id: string) {
    await this.prepareGameStorage();
    const record = await this.store.get<SavedGame>(this.gameKey(id));
    ensure(
      record && record.ownerId === this.actor.identityId,
      'not_found',
      'This game is not saved on this device.',
    );
    return record;
  }
  deleteGame(gameId: string, options: { offline?: boolean } = {}) {
    return this.serial(async () => {
      const record = await this.resume(gameId);
      ensure(
        record.game.hostId === this.actor.identityId,
        'forbidden',
        'Only the host can delete this game.',
      );
      ensure(
        record.game.lifecycle === 'active',
        'invalid_state',
        'Only Ongoing games can be deleted.',
      );
      if ((record.game.shared || record.cloud) && options.offline) {
        await this.store.set([
          { key: this.deletionKey(gameId), value: { gameId, queuedAt: new Date().toISOString() } },
        ]);
        this.notify();
        return;
      }
      if (record.game.shared || record.cloud) {
        ensure(this.transport, 'offline', 'Connect to delete this game.');
        const result = await this.applyDeletionResult(
          gameId,
          await this.remoteDeletionResult(gameId),
          'online',
        );
        if (result.kind === 'rejected') throw result.error;
        if (result.kind === 'retry') return;
        return;
      }
      await this.removeSavedGame(gameId);
      this.notify();
    });
  }
  deleteGames(gameIds: readonly string[], options: { online: boolean }) {
    return this.serial(async () => {
      const records = await Promise.all([...new Set(gameIds)].map((gameId) => this.resume(gameId)));
      ensure(
        records.every(({ game }) => game.hostId === this.actor.identityId),
        'forbidden',
        'Only the Host can delete a game.',
      );
      ensure(
        !records.some(({ game, cloud }) => game.shared || cloud) ||
          (options.online && this.transport),
        'offline',
        'Connect to the internet to delete the selected games.',
      );

      const deletedIds: string[] = [];
      const failures: GameDeletionRejection[] = [];
      for (const { game, cloud } of records) {
        let serverDeleted = false;
        try {
          if (game.shared || cloud) {
            const result = await this.remoteDeletionResult(game.id, game.lifecycle);
            if (result.kind !== 'deleted') throw result.error;
            serverDeleted = true;
          }
          await this.removeSavedGame(game.id);
          deletedIds.push(game.id);
        } catch (error) {
          failures.push({
            gameId: game.id,
            gameName: game.name,
            message: serverDeleted
              ? 'The server copy is gone. Retry to remove the copy from this device.'
              : error instanceof Error
                ? error.message
                : 'Could not delete this game.',
          });
        }
      }
      if (deletedIds.length) this.notify();
      return { deletedIds, failures };
    });
  }
  deleteCloudGames(
    games: readonly Pick<Game, 'id' | 'name'>[],
    lifecycle: Game['lifecycle'],
    accountId: string,
    { keepDeviceCopies }: { keepDeviceCopies: boolean },
  ) {
    return this.serial(async () => {
      ensure(
        this.actor.identityId === accountId,
        'forbidden',
        'Finish syncing your signed-in account and try again.',
      );
      const failures: GameDeletionRejection[] = [];
      for (const game of games) {
        let serverDeleted = false;
        try {
          const result = await this.remoteDeletionResult(game.id, lifecycle);
          if (result.kind !== 'deleted') throw result.error;
          serverDeleted = true;
          await this.store.set([{ key: this.clearedGameKey(game.id), value: true }]);
          this.deletedGameIds.add(this.gameKey(game.id));
          const cached = await this.store.get<SavedGame>(this.gameKey(game.id));
          if (cached && keepDeviceCopies && !cached.game.shared) {
            await this.keepGameOnDevice(cached);
            await this.store.remove(this.deletionKey(game.id));
          } else if (cached) {
            await this.removeSavedGame(game.id);
            this.notify();
          }
        } catch (error) {
          failures.push({
            gameId: game.id,
            gameName: game.name,
            message: serverDeleted
              ? 'The server copy is gone. Could not update the cache on this device.'
              : error instanceof Error
                ? error.message
                : 'Could not delete this game.',
          });
        }
      }
      return failures;
    });
  }
  clearLocalGames(
    lifecycle: Game['lifecycle'],
    {
      excludeIds = [],
      ownerId = this.actor.identityId,
    }: {
      excludeIds?: readonly string[];
      ownerId?: string;
    } = {},
  ) {
    return this.serial(async () => {
      this.ensureClearDataOwner(ownerId);
      const excluded = new Set(excludeIds);
      const records = (await this.gameRecords()).filter(
        ({ game }) => game.lifecycle === lifecycle && !excluded.has(game.id),
      );
      if (records.length === 0) return;
      // Keep account copies out of automatic restore after clearing this device.
      await this.store.set(
        records.map(({ game }) => ({ key: this.clearedGameKey(game.id), value: true })),
      );
      const [key, ...otherKeys] = records.flatMap(({ game }) => this.gameRemovalKeys(game.id));
      if (key) await this.store.remove(key, ...otherKeys);
      this.notify();
    });
  }
  private async removeRemoteCopy(record: SavedGame) {
    if (!record.game.shared) {
      await this.keepGameOnDevice(record);
      return;
    }
    await this.store.remove(this.gameKey(record.game.id), this.voiceNicknamesKey(record.game.id));
    this.notify();
  }
  private keepGameOnDevice(record: SavedGame) {
    return this.save({
      ...record,
      game: {
        ...record.game,
        editor: { ...record.game.editor, deviceId: this.actor.deviceId },
        reconciling: false,
      },
      cloud: false,
      deviceOnly: true,
      syncError: null,
    });
  }
  private ensureClearDataOwner(ownerId: string) {
    ensure(
      this.actor.identityId === ownerId,
      'forbidden',
      'The account changed before the data could be cleared. Try again.',
    );
  }
  private async removeSavedGame(gameId: string) {
    await this.store.remove(...this.gameRemovalKeys(gameId));
    this.deletedGameIds.add(this.gameKey(gameId));
  }
  async hasPendingDeletion(gameId: string) {
    await this.prepareGameStorage();
    return (await this.store.get<PendingDeletion>(this.deletionKey(gameId))) !== null;
  }
  async hasPendingDeletions() {
    await this.prepareGameStorage();
    return (await this.pendingDeletionIds()).size > 0;
  }
  async syncPendingDeletions(): Promise<GameDeletionRejection[]> {
    return this.serial(async () => {
      if (!this.transport) return [];
      const pending = await this.store.list<PendingDeletion>(this.deletionKey(''));
      const rejected: GameDeletionRejection[] = [];
      for (const deletion of pending) {
        const record = await this.store.get<SavedGame>(this.gameKey(deletion.gameId));
        if (!record) {
          await this.store.remove(this.deletionKey(deletion.gameId));
          continue;
        }
        const result = await this.applyDeletionResult(
          deletion.gameId,
          await this.remoteDeletionResult(deletion.gameId),
          'sync',
        );
        if (result.kind === 'rejected') {
          rejected.push({
            gameId: deletion.gameId,
            gameName: record.game.name,
            message: result.error.message,
          });
        }
      }
      return rejected;
    });
  }
  async forgetRemote(gameId: string, ownerId = this.actor.identityId) {
    return this.serial(async () => {
      if (ownerId !== this.actor.identityId) return;
      const record = await this.store.get<SavedGame>(this.gameKey(gameId));
      if (!record || (!record.cloud && !record.game.shared)) return;
      await this.removeRemoteCopy(record);
    });
  }
  create(setup: Setup) {
    return this.serial(async () => {
      const game = createGame(setup, this.actor);
      const createdAt = new Date().toISOString();
      const savedPlayers = await this.savedPlayers('alphabetical');
      const usedNames = new Set(game.players.map((player) => player.name.toLocaleLowerCase()));
      const updatedPlayers = savedPlayers
        .filter((player) => usedNames.has(player.name.toLocaleLowerCase()))
        .map((player) => ({ ...player, lastUsedAt: createdAt }));
      const record: SavedGame = {
        game,
        base: game,
        setup: structuredClone(setup),
        createdAt,
        lastActivityAt: createdAt,
        localOrigin: true,
        queue: [],
        ownerId: this.actor.identityId,
        syncError: null,
      };
      await this.store.set([
        { key: this.gameKey(game.id), value: record },
        ...updatedPlayers.map((player) => ({ key: 'player:' + player.id, value: player })),
      ]);
      this.notify();
      return game;
    });
  }
  dispatch(
    gameId: string,
    command: Command,
    options: { id?: string; offline?: boolean; savePlayer?: boolean } = {},
  ) {
    return this.serial(async () => {
      let record = await this.resume(gameId);
      const transport = this.transport;
      if (
        transport &&
        !options.offline &&
        command.type !== 'takeover' &&
        (record.cloud || record.game.shared) &&
        record.game.hostId === this.actor.identityId &&
        record.game.editor.deviceId !== this.actor.deviceId &&
        !record.queue.length &&
        !record.reviewQueue?.length &&
        !record.game.reconciling
      ) {
        // The account's library can become visible before sign-in refreshes its cached editor.
        const game = await transport.fetch(gameId);
        record = { ...record, game, base: game, syncError: null };
        await this.save(record);
      }
      const actor = { ...this.actor, epoch: record.game.editor.epoch };
      const operation = operationSchema.parse({
        id: options.id ?? crypto.randomUUID(),
        at: new Date().toISOString(),
        command,
        offline: options.offline ?? false,
      });
      if (record.game.appliedOperationIds.includes(operation.id)) return record.game;
      if (command.type === 'takeover') {
        ensure(this.transport && !options.offline, 'offline', 'Connect before taking over a game.');
        const game = await this.transport.mutate(gameId, operation, actor);
        await this.save({
          ...record,
          game,
          base: game,
          queue: [],
          reviewQueue: [...(record.reviewQueue ?? []), ...record.queue],
        });
        return game;
      }
      if (record.game.shared && record.game.hostId !== actor.identityId) {
        ensure(this.transport, 'offline', 'Connect to submit a player score.');
        const game = await this.transport.mutate(gameId, operation, actor);
        await this.save({ ...record, game, base: game });
        return game;
      }
      const game = applyOperation(record.game, actor, operation);
      const saveName =
        options.savePlayer && operation.command.type === 'add_player'
          ? operation.command.name
          : undefined;
      const savedPlayer =
        saveName && !(await this.findSavedPlayerByName(saveName))
          ? { id: crypto.randomUUID(), name: saveName, lastUsedAt: operation.at }
          : undefined;
      // Commit the visible state, durable outbox, and any new Saved player together.
      await this.save({ ...record, game, queue: [...record.queue, operation] }, savedPlayer);
      return game;
    });
  }
  publish(gameId: string) {
    return this.serial(async () => {
      ensure(this.transport, 'unconfigured', 'Configure Supabase to share games.');
      let record = await this.resume(gameId);
      if (record.deviceOnly) {
        const game = await this.publishDeviceGame(record, this.transport);
        await this.save({
          ...record,
          game,
          base: game,
          queue: [],
          cloud: true,
          deviceOnly: false,
          syncError: null,
        });
        await this.store.remove(this.clearedGameKey(gameId), 'cleared:game:' + gameId);
        this.deletedGameIds.delete(this.gameKey(gameId));
        return game;
      }
      if (record.cloud && record.queue.length) {
        const synced = await this.transport.sync(record, {
          ...this.actor,
          epoch: record.game.editor.epoch,
        });
        if (synced.plan) {
          await this.save({ ...record, game: { ...record.game, reconciling: true } });
          throw new Error('Resolve offline changes before sharing this game.');
        }
        record = { ...record, game: synced.game, base: synced.game, queue: [] };
        await this.save(record);
      }
      const game = await this.transport.publish(record, this.actor);
      await this.save({ ...record, game, base: game, queue: [], cloud: true, syncError: null });
      return game;
    });
  }
  private async publishDeviceGame(record: SavedGame, transport: Transport) {
    const safeShareError =
      'This game’s history could not be backed up for sharing. Its device copy is still available.';
    ensure(record.localOrigin && !record.sourceAccountId, 'device_only', safeShareError);
    const { game } = record;
    const offline = new Set([
      ...game.scores.filter((score) => score.offline).map(({ id }) => id),
      ...record.queue.filter((operation) => operation.offline).map(({ id }) => id),
    ]);
    let queue: Operation[];
    let replay: Game;
    try {
      queue = game.events.map(({ id, at, detail }) =>
        operationSchema.parse({ id, at, command: detail, offline: offline.has(id) }),
      );
      replay = queue.reduce(
        (current, operation) =>
          applyOperation(current, { ...this.actor, epoch: current.editor.epoch }, operation),
        createGame(record.setup, { ...this.actor, epoch: 1 }, game.id),
      );
    } catch {
      throw new GameError('device_only', safeShareError);
    }
    const contents = gameContents(replay);
    ensure(contents === gameContents(game), 'device_only', safeShareError);

    const rebuilt = { ...record, queue };
    // Publish the private history first. An existing backup must match before we share it.
    const backedUp = await transport.publish(rebuilt, this.actor, false);
    if (!backedUp.shared)
      ensure(contents === gameContents(backedUp), 'device_only', safeShareError);
    const shared = backedUp.shared ? backedUp : await transport.publish(rebuilt, this.actor);
    const shareEvent = shared.events.at(-1);
    ensure(shareEvent?.type === 'share', 'device_only', safeShareError);
    const expected = applyOperation(
      replay,
      { ...this.actor, epoch: replay.editor.epoch },
      {
        id: shareEvent.id,
        at: shareEvent.at,
        command: shareEvent.detail,
        offline: false,
      },
    );
    ensure(gameContents(expected) === gameContents(shared), 'device_only', safeShareError);
    return shared;
  }
  sync(gameId: string) {
    return this.serial(async () => {
      ensure(this.transport, 'unconfigured', 'Configure Supabase to sync games.');
      let record = await this.resume(gameId);
      if (!record.game.shared && !record.cloud) return null;
      if (record.game.hostId === this.actor.identityId) {
        const patch = missingQueuedSettings(record);
        if (Object.keys(patch).length) {
          const operation = operationSchema.parse({
            id: crypto.randomUUID(),
            at: new Date().toISOString(),
            command: { type: 'settings', patch },
            offline: true,
          });
          record = { ...record, queue: [...record.queue, operation] };
          await this.save(record);
        }
      }
      const hasQueuedSettings = record.queue.some(
        (operation) => operation.command.type === 'settings',
      );
      try {
        if (record.game.hostId !== this.actor.identityId || !record.queue.length) {
          const game = await this.transport.fetch(gameId);
          await this.save({ ...record, game, base: game, syncError: null });
          return null;
        }
        let result = await this.transport.sync(record, {
          ...this.actor,
          epoch: record.game.editor.epoch,
        });
        if (!result.plan && hasQueuedSettings) {
          if (Object.keys(settingsDifference(record.game.settings, result.game.settings)).length) {
            if (!hasSettingsSnapshot(record.queue, record.game.settings)) {
              const patch = settingsSnapshot(record.game.settings);
              const operation = operationSchema.parse({
                id: crypto.randomUUID(),
                at: new Date().toISOString(),
                command: { type: 'settings', patch },
                offline: true,
              });
              record = { ...record, queue: [...record.queue, operation] };
              await this.save(record);
              result = await this.transport.sync(record, {
                ...this.actor,
                epoch: record.game.editor.epoch,
              });
            }
          }
        }
        if (
          !result.plan &&
          hasQueuedSettings &&
          Object.keys(settingsDifference(record.game.settings, result.game.settings)).length
        ) {
          await this.save({
            ...record,
            syncError: 'Table Rules are saved on this device and are still waiting to sync.',
          });
          return null;
        }
        if (result.plan) {
          await this.save({ ...record, game: { ...record.game, reconciling: true } });
          return result.plan;
        }
        await this.save({
          ...record,
          game: result.game,
          base: result.game,
          queue: [],
          syncError: null,
        });
        return null;
      } catch (error) {
        if (error instanceof GameError && error.code === 'not_found') {
          await this.removeRemoteCopy(record);
          if (!record.game.shared) return null;
          throw error;
        }
        if (error instanceof GameError && error.code === 'editor_changed') {
          const game = await this.transport.fetch(gameId);
          await this.save({
            ...record,
            game,
            base: game,
            queue: [],
            reviewQueue: [...(record.reviewQueue ?? []), ...record.queue],
            syncError: error.message,
          });
          throw error;
        }
        await this.save({
          ...record,
          syncError: error instanceof Error ? error.message : 'Sync failed',
        });
        throw error;
      }
    });
  }
  resolve(gameId: string, decisions: Record<string, Resolution>) {
    return this.serial(async () => {
      ensure(this.transport, 'unconfigured', 'Configure Supabase to sync games.');
      const record = await this.resume(gameId);
      const game = await this.transport.resolve(gameId, decisions, {
        ...this.actor,
        epoch: record.game.editor.epoch,
      });
      await this.save({ ...record, game, base: game, queue: [], syncError: null });
      return game;
    });
  }
  async join(code: string, name: string, role: 'player' | 'spectator', claimPlayerId?: string) {
    ensure(this.transport, 'unconfigured', 'Configure Supabase to join games.');
    const actor = this.actor;
    const result = await this.transport.join(
      code.trim().toUpperCase(),
      name,
      role,
      actor,
      claimPlayerId,
    );
    if (result.game) await this.cacheRemote(result.game, { ownerId: actor.identityId });
    ensure(
      actor.identityId === this.actor.identityId,
      'unauthorized',
      'The signed-in identity changed while joining. Try joining again.',
    );
    return result;
  }
  resolveInvitation(code: string) {
    ensure(this.transport?.invitation, 'unconfigured', 'Configure Supabase to join games.');
    return this.transport.invitation(code.trim().toUpperCase());
  }
  cacheRemote(game: Game, { restoring = false, ownerId = this.actor.identityId } = {}) {
    return this.serial(async () => {
      if (ownerId !== this.actor.identityId) return;
      // An account refresh can deliver a snapshot taken before a deletion succeeded.
      if (
        this.deletedGameIds.has(this.gameKey(game.id)) ||
        (await this.hasPendingDeletion(game.id))
      )
        return;
      const cleared = this.clearedGameKey(game.id);
      const legacyCleared = 'cleared:game:' + game.id;
      if (restoring && ((await this.store.get(cleared)) || (await this.store.get(legacyCleared))))
        return;
      const existing = await this.store.get<SavedGame>(this.gameKey(game.id));
      if (
        existing?.deviceOnly ||
        existing?.queue.length ||
        existing?.reviewQueue?.length ||
        existing?.game.reconciling
      )
        return;
      await this.save({
        ...existing,
        game,
        base: game,
        queue: [],
        cloud: true,
        setup: existing?.setup ?? { name: game.name },
        ownerId: this.actor.identityId,
        syncError: null,
      });
      if (!restoring) await this.store.remove(cleared, legacyCleared);
    });
  }
  backup(gameId: string) {
    return this.serial(async () => {
      const transport = this.transport;
      ensure(transport, 'unconfigured', 'Configure Supabase to back up games.');
      const record = await this.resume(gameId);
      if (record.cloud || record.deviceOnly) return;
      const actor = { ...this.actor, epoch: record.game.editor.epoch };
      const markBackedUp = async (game: Game) => {
        await this.save({
          ...record,
          game,
          base: game,
          queue: [],
          cloud: true,
          syncError: null,
        });
      };
      const applyQueuedChanges = async () => {
        const result = await transport.sync(record, actor);
        if (result.plan) {
          await this.save({
            ...record,
            game: { ...record.game, reconciling: true },
            cloud: true,
          });
          return;
        }
        await markBackedUp(result.game);
      };
      const publishNewGame = async () => {
        const game = await transport.publish(record, actor, false);
        // Publishing an existing game is idempotent on the server. It may return
        // the old snapshot without applying this device's queued operations.
        if (record.queue.some((operation) => !game.appliedOperationIds.includes(operation.id))) {
          await applyQueuedChanges();
          return;
        }
        await markBackedUp(game);
      };

      try {
        if (record.queue.length) await applyQueuedChanges();
        else await markBackedUp(await transport.fetch(gameId));
      } catch (error) {
        if (!(error instanceof GameError && error.code === 'not_found')) throw error;
        await publishNewGame();
      }
    });
  }
  async presets() {
    const records = (await this.store.list<Preset>('preset:')).filter(
      (preset) => preset.ownerId === this.actor.identityId,
    );
    const migrated = records.map((preset) => {
      const setup = reusableRules(preset.setup);
      return JSON.stringify(setup) === JSON.stringify(preset.setup) ? preset : { ...preset, setup };
    });
    const changed = migrated.filter((preset, index) => preset !== records[index]);
    if (changed.length)
      await this.store.set(
        changed.map((preset) => ({ key: 'preset:' + preset.id, value: preset })),
      );
    return migrated;
  }
  savePreset(name: string, setup: Setup, id: string = crypto.randomUUID()) {
    return this.serial(async () => {
      createGame(
        {
          ...setup,
          name: setup.name?.trim() || 'Game Night',
          players: ['Preset validation'],
          teams: [],
          settings: { ...setup.settings, gameType: 'individual' },
        },
        this.actor,
        'preset-validation',
      );
      const previous = await this.store.get<Preset>('preset:' + id);
      const preset: Preset = {
        id,
        name: name.trim(),
        setup: reusableRules(setup),
        ownerId: this.actor.identityId,
        updatedAt: new Date().toISOString(),
        cloud: false,
        cloudOwnerId: previous?.cloudOwnerId ?? (previous?.cloud ? true : undefined),
      };
      ensure(preset.name, 'invalid_name', 'Give this preset a name.');
      await this.store.set([{ key: 'preset:' + id, value: preset }]);
      this.notify();
      return preset;
    });
  }
  async renamePreset(id: string, name: string) {
    return this.serial(async () => {
      const preset = (await this.presets()).find((item) => item.id === id);
      ensure(preset, 'not_found', 'This Rule preset is not saved on this device.');
      const cleaned = name.trim();
      ensure(cleaned, 'invalid_name', 'Give this preset a name.');
      const renamed = {
        ...preset,
        name: cleaned,
        updatedAt: new Date().toISOString(),
        cloud: false,
        cloudOwnerId: preset.cloudOwnerId ?? (preset.cloud ? true : undefined),
        deviceOnly: undefined,
      };
      await this.store.set([{ key: 'preset:' + id, value: renamed }]);
      this.notify();
      return renamed;
    });
  }
  async deletePreset(id: string) {
    return this.serial(async () => {
      const preset = (await this.presets()).find((item) => item.id === id);
      ensure(preset, 'not_found', 'This Rule preset is not saved on this device.');
      await this.store.remove('preset:' + id);
      this.notify();
    });
  }
  async deletePresets(
    ids: readonly string[],
    { hideFromRestore = false, ownerId }: { hideFromRestore?: boolean; ownerId?: string } = {},
  ) {
    return this.serial(async () => {
      if (ownerId) this.ensureClearDataOwner(ownerId);
      const selected = new Set(ids);
      const presets = (await this.presets()).filter((preset) => selected.has(preset.id));
      const [key, ...otherKeys] = presets.map((preset) => 'preset:' + preset.id);
      if (!key) return;
      if (hideFromRestore)
        await this.store.set(
          presets.map((preset) => ({ key: 'cleared:preset:' + preset.id, value: true })),
        );
      await this.store.remove(key, ...otherKeys);
      this.notify();
    });
  }
  keepPresetsOnDevice(ownerId: string) {
    return this.serial(async () => {
      this.ensureClearDataOwner(ownerId);
      const presets = await this.presets();
      if (!presets.length) return;
      await this.store.set(
        presets.map((preset) => ({
          key: 'preset:' + preset.id,
          value: {
            ...preset,
            cloud: false,
            cloudOwnerId:
              typeof preset.cloudOwnerId === 'string' && preset.cloudOwnerId !== ownerId
                ? preset.cloudOwnerId
                : undefined,
            deviceOnly: true,
          },
        })),
      );
      this.notify();
    });
  }
  async savedPlayers(sort: SavedPlayerSort = 'recent') {
    return (await this.store.list<SavedPlayer>('player:')).sort((left, right) => {
      if (sort === 'recent') {
        const recent =
          (Date.parse(right.lastUsedAt ?? '') || 0) - (Date.parse(left.lastUsedAt ?? '') || 0);
        if (recent) return recent;
      }
      return left.name.localeCompare(right.name);
    });
  }
  savePlayer(name: string) {
    return this.serial(async () => {
      const cleaned = name.trim();
      ensure(cleaned, 'invalid_name', 'Give this player a name.');
      ensure(
        !(await this.findSavedPlayerByName(cleaned)),
        'duplicate_player',
        'A Saved player with that name already exists.',
      );
      const player = { id: crypto.randomUUID(), name: cleaned };
      await this.store.set([{ key: 'player:' + player.id, value: player }]);
      this.notify();
      return player;
    });
  }
  async renameSavedPlayer(id: string, name: string) {
    return this.serial(async () => {
      const player = (await this.savedPlayers()).find((item) => item.id === id);
      ensure(player, 'not_found', 'This Saved player is not on this device.');
      const cleaned = name.trim();
      ensure(cleaned, 'invalid_name', 'Give this player a name.');
      const players = await this.savedPlayers();
      ensure(
        !players.some(
          (item) => item.id !== id && item.name.toLocaleLowerCase() === cleaned.toLocaleLowerCase(),
        ),
        'duplicate_player',
        'A Saved player with that name already exists.',
      );
      const renamed = { ...player, name: cleaned };
      await this.store.set([{ key: 'player:' + id, value: renamed }]);
      this.notify();
      return renamed;
    });
  }
  async deleteSavedPlayer(id: string) {
    return this.serial(async () => {
      const player = (await this.savedPlayers()).find((item) => item.id === id);
      ensure(player, 'not_found', 'This Saved player is not on this device.');
      await this.store.remove('player:' + id);
      this.notify();
    });
  }
  clearSavedPlayers() {
    return this.serial(async () => {
      const [key, ...otherKeys] = (await this.savedPlayers()).map(({ id }) => 'player:' + id);
      if (!key) return;
      await this.store.remove(key, ...otherKeys);
      this.notify();
    });
  }
  cachePreset(preset: Preset, { restoring = false } = {}) {
    return this.serial(async () => {
      ensure(
        preset.ownerId === this.actor.identityId,
        'forbidden',
        'This preset belongs to another account.',
      );
      if (restoring && (await this.store.get('cleared:preset:' + preset.id))) return;
      const current = await this.store.get<Preset>('preset:' + preset.id);
      const keepLocalEdits =
        current && !current.cloud && Date.parse(current.updatedAt) > Date.parse(preset.updatedAt);
      const saved = keepLocalEdits ? current : { ...preset, cloud: true };
      if (keepLocalEdits && saved.cloudOwnerId === preset.ownerId) return;
      await this.store.set([
        { key: 'preset:' + preset.id, value: { ...saved, cloudOwnerId: preset.ownerId } },
      ]);
      this.notify();
    });
  }
  migrateIdentity(identityId: string, options: { retainCloudOwnership?: boolean } = {}) {
    return this.serial(async () => {
      if (identityId === this.actor.identityId) return;
      const games = await this.gameRecords();
      const presets = await this.presets();
      const previous = this.actor.identityId;
      const entries: { key: string; value: unknown }[] = [];
      const keysToRemove: string[] = [];
      for (const record of games) {
        const gameId = record.game.id;
        const deletion = await this.store.get<PendingDeletion>(this.deletionKey(gameId));
        const retainAccountGame =
          options.retainCloudOwnership && (record.cloud || record.game.shared);
        if (retainAccountGame && (record.game.shared || !record.localOrigin || deletion)) continue;

        let migrated = migrateGameIdentity(record, identityId);
        if (retainAccountGame) {
          // Keep the account snapshot and outbox under the account. Guest edits start from
          // the visible local state and accumulate separately until the same account returns.
          const game = {
            ...migrated.game,
            editor: { ...migrated.game.editor, deviceId: this.actor.deviceId },
            reconciling: false,
          };
          migrated = {
            ...migrated,
            game,
            base: game,
            cloud: false,
            deviceOnly: true,
            sourceAccountId: previous,
            queue: [],
            reviewQueue: undefined,
            syncError: null,
          };
        } else {
          keysToRemove.push(...this.gameRemovalKeys(gameId));
        }

        const destination = await this.store.get<SavedGame>(this.gameKey(gameId, identityId));
        if (destination) {
          if (migrated.sourceAccountId !== identityId || !migrated.queue.length) continue;
          const merged = mergeSignedOutGame(destination, migrated, this.actor.deviceId);
          if (merged) {
            entries.push({ key: this.gameKey(gameId, identityId), value: merged });
            continue;
          }
          // The snapshots diverged. Keep the Guest's version playable on this device.
          const copyId = crypto.randomUUID();
          migrated = {
            ...migrated,
            game: { ...migrated.game, id: copyId },
            base: { ...migrated.base, id: copyId },
            sourceAccountId: undefined,
          };
        }
        const migratedId = migrated.game.id;
        entries.push({ key: this.gameKey(migratedId, identityId), value: migrated });
        const aliases = await this.store.get(this.voiceNicknamesKey(gameId));
        if (aliases)
          entries.push({ key: this.voiceNicknamesKey(migratedId, identityId), value: aliases });
        if (deletion) entries.push({ key: this.deletionKey(gameId, identityId), value: deletion });
      }
      await this.store.set([
        ...entries,
        ...presets.map((preset) => ({
          key: 'preset:' + preset.id,
          value: { ...preset, ownerId: identityId },
        })),
        { key: 'identity', value: identityId },
      ]);
      const [sourceKey, ...otherSourceKeys] = keysToRemove;
      if (sourceKey) await this.store.remove(sourceKey, ...otherSourceKeys);
      this.actor = { ...this.actor, identityId };
      this.notify();
    });
  }
  private async findSavedPlayerByName(name: string) {
    const normalized = name.toLocaleLowerCase();
    return (await this.savedPlayers()).find(
      (player) => player.name.toLocaleLowerCase() === normalized,
    );
  }
  private async save(record: SavedGame, savedPlayer?: SavedPlayer) {
    const createdAt =
      record.createdAt ?? earliestGameActivity(record.game) ?? new Date().toISOString();
    const latestActivityAt = latestGameActivity(record.game);
    const lastActivityAt =
      latestActivityAt &&
      (!record.lastActivityAt || Date.parse(latestActivityAt) > Date.parse(record.lastActivityAt))
        ? latestActivityAt
        : (record.lastActivityAt ?? createdAt);
    await this.store.set([
      {
        key: this.gameKey(record.game.id),
        value: { ...record, createdAt, lastActivityAt },
      },
      ...(savedPlayer ? [{ key: 'player:' + savedPlayer.id, value: savedPlayer }] : []),
    ]);
    this.notify();
  }
  private async pendingDeletionIds() {
    return new Set(
      (await this.store.list<PendingDeletion>(this.deletionKey(''))).map(({ gameId }) => gameId),
    );
  }
  private gameRemovalKeys(gameId: string): [string, string, string] {
    return [this.gameKey(gameId), this.deletionKey(gameId), this.voiceNicknamesKey(gameId)];
  }
}

function gameContents({ editor: _editor, revision: _revision, ...game }: Game) {
  // JSONB can reorder object properties. Editor and revision identify the backup, not its contents.
  return JSON.stringify(game, (_key, value: unknown) =>
    value && typeof value === 'object' && !Array.isArray(value)
      ? Object.fromEntries(Object.entries(value).sort(([a], [b]) => a.localeCompare(b)))
      : value,
  );
}

function migrateGameIdentity(record: SavedGame, identityId: string): SavedGame {
  const previous = record.ownerId;
  const migrate = (state: Game) => {
    const game = structuredClone(state);
    if (game.hostId === previous) game.hostId = identityId;
    for (const member of game.members)
      if (member.identityId === previous) member.identityId = identityId;
    for (const score of game.scores) if (score.actorId === previous) score.actorId = identityId;
    for (const request of game.requests)
      if (request.identityId === previous) request.identityId = identityId;
    for (const event of game.events) if (event.actorId === previous) event.actorId = identityId;
    return game;
  };
  const migrateOperation = (operation: Operation) =>
    remapOperationIdentity(operation, previous, identityId);
  return {
    ...record,
    ownerId: identityId,
    game: migrate(record.game),
    base: migrate(record.base),
    queue: record.queue.map(migrateOperation),
    reviewQueue: record.reviewQueue?.map(migrateOperation),
  };
}

function mergeSignedOutGame(destination: SavedGame, local: SavedGame, deviceId: string) {
  const { game } = destination;
  const baseIds = local.base.appliedOperationIds;
  if (
    game.reconciling ||
    game.editor.deviceId !== deviceId ||
    game.editor.epoch !== local.base.editor.epoch ||
    game.appliedOperationIds.length !== baseIds.length ||
    !baseIds.every((id, index) => game.appliedOperationIds[index] === id)
  )
    return null;

  const actor = { identityId: destination.ownerId, deviceId, epoch: game.editor.epoch };
  try {
    return {
      ...destination,
      game: local.queue.reduce(
        (current, operation) => applyOperation(current, actor, operation),
        game,
      ),
      queue: [...destination.queue, ...local.queue],
      lastActivityAt: local.lastActivityAt,
    };
  } catch (error) {
    if (error instanceof GameError) return null;
    throw error;
  }
}

function remapOperationIdentity(
  operation: Operation,
  previous: string,
  identityId: string,
): Operation {
  return operation.command.type === 'assign_member' && operation.command.identityId === previous
    ? { ...operation, command: { ...operation.command, identityId } }
    : operation;
}

function missingQueuedSettings(record: SavedGame): Partial<Game['settings']> {
  const queued = record.queue.reduce(
    (settings, operation) =>
      operation.command.type === 'settings'
        ? { ...settings, ...operation.command.patch }
        : settings,
    { ...record.base.settings },
  );
  return settingsDifference(record.game.settings, queued);
}

function settingsDifference(
  desired: Game['settings'],
  actual: Game['settings'],
): Partial<Omit<Game['settings'], 'gameType' | 'rounds'>> {
  const desiredPatch = settingsSnapshot(desired);
  return Object.fromEntries(
    Object.entries(desiredPatch).filter(
      ([key, value]) => actual[key as keyof Game['settings']] !== value,
    ),
  ) as Partial<Omit<Game['settings'], 'gameType' | 'rounds'>>;
}

function hasSettingsSnapshot(queue: Operation[], settings: Game['settings']) {
  const snapshot = settingsSnapshot(settings);
  const keys = Object.keys(snapshot) as (keyof typeof snapshot)[];
  return queue.some(
    (operation) =>
      operation.command.type === 'settings' &&
      Object.keys(operation.command.patch).length === keys.length &&
      keys.every(
        (key) =>
          operation.command.type === 'settings' && operation.command.patch[key] === snapshot[key],
      ),
  );
}

function settingsSnapshot(
  settings: Game['settings'],
): Omit<Game['settings'], 'gameType' | 'rounds'> {
  const { gameType: _gameType, rounds: _rounds, ...patch } = settings;
  return patch;
}

function reusableRules(setup: Setup): Setup {
  const format =
    setup.settings?.scoringFormat ??
    (setup.settings?.winRule === 'last_standing' ? 'life' : 'score');
  const primary = setup.trackers?.[setup.primaryTrackerIndex ?? 0] ?? setup.trackers?.[0];
  return {
    players: [],
    teams: [],
    trackers: [
      {
        name: format === 'life' ? 'Lives' : 'Points',
        startingValue: primary?.startingValue ?? (format === 'life' ? 20 : 0),
      },
    ],
    primaryTrackerIndex: 0,
    settings: {
      scoringFormat: format,
      winRule:
        format === 'life'
          ? 'last_standing'
          : setup.settings?.winRule === 'low_score'
            ? 'low_score'
            : 'high_score',
      target: setup.settings?.target,
      targetMode: setup.settings?.targetMode,
      threshold: format === 'life' ? 0 : setup.settings?.threshold,
      rounds: setup.settings?.rounds ?? 'none',
      plannedRounds: setup.settings?.plannedRounds ?? 5,
    },
  };
}

export function setupFromGame(game: Game): Setup {
  return {
    name: game.name,
    players: game.players.map((player) => player.name),
    teams: game.teams.map((team) => team.name),
    trackers: game.trackers.map((tracker) => ({
      name: tracker.name,
      startingValue: tracker.startingValue,
    })),
    settings: { ...game.settings },
    primaryTrackerIndex: game.trackers.findIndex(
      (tracker) => tracker.id === game.settings.primaryTrackerId,
    ),
  };
}
