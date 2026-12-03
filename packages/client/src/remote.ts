import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import type { Actor, Game, Operation, ReconciliationPlan, Resolution } from '@tallywise/domain';
import { ensure, GameError } from '@tallywise/domain';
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
  async request<T>(body: Record<string, unknown>, headers?: Record<string, string>): Promise<T> {
    const { data, error } = await this.client.functions.invoke('game-api', { body, headers });
    if (error) {
      const operation =
        typeof body.action === 'string' && /^[a-z_]+$/.test(body.action) ? body.action : 'request';
      let status: number | null = null;
      let code: string | null = null;
      let safeMessage: string | null = null;
      let details: unknown = null;
      const context: unknown = 'context' in error ? error.context : null;
      // Expo's fetch returns FetchResponse, which implements Response without
      // inheriting from the global Response constructor.
      if (isResponseContext(context)) {
        status = context.status;
        const payload = await context.json().catch(() => null);
        if (payload && typeof payload === 'object') {
          const response = payload as { code?: unknown; error?: unknown; details?: unknown };
          if (typeof response.code === 'string' && response.code.trim()) code = response.code;
          if (typeof response.error === 'string' && response.error.trim())
            safeMessage = response.error;
          details = response.details ?? null;
        }
      }
      if (!code) {
        if (status === 401) code = 'unauthorized';
        if (status === 403) code = 'forbidden';
        if (status === 409) code = 'conflict';
      }
      console.warn('Edge Function request rejected', { operation, status, code });
      if (code)
        throw new GameError(code, safeMessage ?? rejectionMessage(operation, status), details);
      throw new Error(safeMessage ?? rejectionMessage(operation, status));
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
  async delete(gameId: string, actor: Actor, lifecycle?: Game['lifecycle']) {
    const { data, error } = await this.client.auth.getSession();
    if (error) throw error;
    const session = data.session;
    ensure(
      session?.user.id === actor.identityId,
      'unauthorized',
      'Sign in as the Host to finish deleting this game.',
    );
    await this.request<{ deleted: true }>(
      lifecycle ? { action: 'delete_scoped', gameId, lifecycle } : { action: 'delete', gameId },
      { Authorization: 'Bearer ' + session.access_token },
    );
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

function isResponseContext(value: unknown): value is Pick<Response, 'status' | 'json'> {
  return (
    value !== null &&
    typeof value === 'object' &&
    'status' in value &&
    typeof value.status === 'number' &&
    'json' in value &&
    typeof value.json === 'function'
  );
}

function rejectionMessage(operation: string, status: number | null) {
  if (operation === 'delete_scoped') operation = 'delete';
  if (status === 401) return 'Your sign-in has expired. Sign in again, then retry this request.';
  if (status === 403)
    return `You do not have permission to ${operation.replaceAll('_', ' ')}. Ask the game host to check your access.`;
  if (status === 409)
    return `The game changed before this ${operation.replaceAll('_', ' ')} request finished. Refresh the game and try again.`;
  return status === null
    ? `The ${operation.replaceAll('_', ' ')} request could not be completed. Check your connection and try again.`
    : `The ${operation.replaceAll('_', ' ')} request was rejected (HTTP ${status}). Try again.`;
}
