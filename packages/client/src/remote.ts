import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import type { Actor, Game, Operation, ReconciliationPlan, Resolution } from '@tallywise/domain';
import { GameError } from '@tallywise/domain';
import type { SavedGame, Transport } from './sessions.ts';

export { createClient };
export class SupabaseTransport implements Transport {
  constructor(public client: SupabaseClient) {}
  invitation(code: string) {
    return this.request<{
      name: string;
      joinPolicy: 'open' | 'approval_required' | 'closed';
      players: { id: string; name: string; status: string }[];
    }>({ action: 'invitation', code });
  }
  async request<T>(body: Record<string, unknown>): Promise<T> {
    const { data, error } = await this.client.functions.invoke('game-api', { body });
    if (error) {
      let message = error.message;
      if ('context' in error && error.context instanceof Response) {
        const payload = await error.context.json().catch(() => null);
        if (payload?.code) throw new GameError(payload.code, payload.error, payload.details);
        message = payload?.error ?? message;
      }
      throw new Error(message);
    }
    return data as T;
  }
  publish(record: SavedGame, actor: Actor, share = true) {
    return this.request<Game>({
      action: 'publish',
      gameId: record.game.id,
      setup: record.setup,
      operations: record.queue,
      deviceId: actor.deviceId,
      share,
    });
  }
  fetch(gameId: string) {
    return this.request<Game>({ action: 'fetch', gameId });
  }
  async delete(gameId: string) {
    await this.request<{ deleted: true }>({ action: 'delete', gameId });
  }
  mutate(gameId: string, operation: Operation, actor: Actor) {
    return this.request<Game>({
      action: 'mutate',
      gameId,
      operation,
      deviceId: actor.deviceId,
      epoch: actor.epoch,
    });
  }
  sync(record: SavedGame, actor: Actor) {
    return this.request<{ game: Game; plan: ReconciliationPlan | null }>({
      action: 'sync',
      gameId: record.game.id,
      baseRevision: record.base.revision,
      operations: record.queue,
      deviceId: actor.deviceId,
      epoch: actor.epoch,
    });
  }
  resolve(gameId: string, decisions: Record<string, Resolution>, actor: Actor) {
    return this.request<Game>({
      action: 'resolve',
      gameId,
      decisions,
      deviceId: actor.deviceId,
      epoch: actor.epoch,
    });
  }
  join(
    code: string,
    name: string,
    role: 'player' | 'spectator',
    actor: Actor,
    claimPlayerId?: string,
  ) {
    return this.request<{ game: Game | null; gameId: string }>({
      action: 'join',
      code,
      name,
      role,
      claimPlayerId,
      deviceId: actor.deviceId,
      operationId: crypto.randomUUID(),
    });
  }
  subscribe(gameId: string, listener: (deleted: boolean) => void) {
    const channel = this.client
      .channel('game:' + gameId)
      .on(
        'postgres_changes',
        { event: 'UPDATE', schema: 'public', table: 'games', filter: 'id=eq.' + gameId },
        () => listener(false),
      )
      .on('postgres_changes', { event: 'DELETE', schema: 'public', table: 'games' }, (payload) => {
        if (payload.old.id === gameId) listener(true);
      })
      .subscribe();
    return () => {
      void this.client.removeChannel(channel);
    };
  }
}
