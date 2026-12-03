import {
  applyOperation,
  canRead,
  createGame,
  ensure,
  operationSchema,
  planReconciliation,
  resolveReconciliation,
  type Actor,
  type Game,
  type Operation,
  type ReconciliationPlan,
  type Resolution,
} from '../../domain/src/index.ts';

export interface GameRepository {
  load(id: string): Promise<Game | null>;
  revision(id: string, revision: number): Promise<Game | null>;
  findInvitation(code: string): Promise<Game | null>;
  commit(game: Game, expectedRevision: number, plan?: ReconciliationPlan | null): Promise<boolean>;
  plan(id: string): Promise<ReconciliationPlan | null>;
  delete(
    id: string,
    hostId: string,
    expectedRevision: number,
    lifecycle: Game['lifecycle'],
  ): Promise<boolean>;
}
export class GameServer {
  constructor(private repository: GameRepository) {}
  async invitation(code: string) {
    const game = await this.repository.findInvitation(code.toUpperCase());
    ensure(game?.shared, 'invalid_invitation', 'This invitation is no longer valid.');
    return {
      name: game.name,
      joinPolicy: game.settings.joinPolicy,
      players: game.players.map(({ id, name, status }) => ({ id, name, status })),
    };
  }
  async joinStatus(code: string, actor: Actor) {
    const game = await this.repository.findInvitation(code.toUpperCase());
    ensure(game?.shared, 'invalid_invitation', 'This invitation is no longer valid.');
    if (canRead(game, actor.identityId)) return { status: 'joined' as const, game };
    const request = game.requests.findLast((item) => item.identityId === actor.identityId);
    if (request?.status === 'pending') return { status: 'waiting' as const, game: null };
    if (request?.status === 'rejected') return { status: 'rejected' as const, game: null };
    return { status: 'not_joined' as const, game: null };
  }
  async fetch(gameId: string, actor: Actor) {
    const game = await this.load(gameId);
    ensure(canRead(game, actor.identityId), 'forbidden', 'You are not a member of this game.');
    return game;
  }
  async delete(gameId: string, actor: Actor, lifecycle: Game['lifecycle'] = 'active') {
    const game = await this.load(gameId);
    ensure(game.hostId === actor.identityId, 'forbidden', 'Only the host can delete this game.');
    ensure(
      game.lifecycle === lifecycle,
      'invalid_state',
      lifecycle === 'active'
        ? 'Only Ongoing games can be deleted.'
        : 'Only Past games can be deleted.',
    );
    ensure(
      await this.repository.delete(gameId, actor.identityId, game.revision, lifecycle),
      'conflict',
      'This game changed. Refresh before deleting.',
    );
  }
  async publish(gameId: string, setup: unknown, operations: unknown[], actor: Actor, share = true) {
    if (share || operations.some((operation) => isShareOperation(operation)))
      this.requireSignedInHost(actor);
    const existing = await this.repository.load(gameId);
    if (existing) {
      ensure(
        existing.hostId === actor.identityId,
        'forbidden',
        'This game belongs to another host.',
      );
      if (share && !existing.shared)
        return this.mutate(
          gameId,
          {
            id: gameId + ':share',
            at: new Date().toISOString(),
            command: { type: 'share', code: this.newInvitationCode() },
          },
          { ...actor, epoch: existing.editor.epoch },
        );
      return existing;
    }
    let game = createGame(setup, { ...actor, epoch: 1 }, gameId);
    for (const operation of operations)
      game = applyOperation(game, { ...actor, epoch: game.editor.epoch }, operation);
    if (share)
      game = applyOperation(game, actor, {
        id: gameId + ':share',
        at: new Date().toISOString(),
        command: { type: 'share', code: this.newInvitationCode() },
      });
    ensure(
      await this.repository.commit(game, -1),
      'conflict',
      'This game was published concurrently. Try again.',
    );
    return game;
  }
  async mutate(gameId: string, operation: unknown, actor: Actor) {
    const parsed = operationSchema.parse(operation);
    if (parsed.command.type === 'share') this.requireSignedInHost(actor);
    // Client clocks cannot backdate an online player score to win a target race.
    return this.update(gameId, (game) => {
      ensure(
        !game.reconciling || parsed.command.type === 'takeover',
        'reconciling',
        'Offline changes are under host review.',
      );
      const next = applyOperation(
        game,
        actor,
        game.hostId === actor.identityId
          ? parsed
          : { ...parsed, offline: false, at: new Date().toISOString() },
      );
      if (parsed.command.type === 'takeover') next.reconciling = false;
      return next;
    });
  }
  async join(
    code: string,
    name: string,
    role: 'player' | 'spectator',
    actor: Actor,
    operationId: string,
    claimPlayerId?: string,
  ) {
    const found = await this.repository.findInvitation(code.toUpperCase());
    ensure(found, 'invalid_invitation', 'This invitation is no longer valid.');
    const game = await this.update(found.id, (current) =>
      applyOperation(current, actor, {
        id: operationId,
        at: new Date().toISOString(),
        command: {
          type: 'join',
          code: code.toUpperCase(),
          name,
          role,
          ...(claimPlayerId ? { claimPlayerId } : {}),
        },
      }),
    );
    return { game: canRead(game, actor.identityId) ? game : null, gameId: game.id };
  }
  async sync(
    gameId: string,
    baseRevision: number,
    operations: Operation[],
    actor: Actor,
  ): Promise<{ game: Game; plan: ReconciliationPlan | null }> {
    if (operations.some((operation) => operation.command.type === 'share'))
      this.requireSignedInHost(actor);
    for (let attempt = 0; attempt < 5; attempt++) {
      const server = await this.load(gameId);
      this.requireEditor(server, actor);
      if (server.reconciling) {
        const plan = await this.repository.plan(gameId);
        ensure(plan, 'missing_plan', 'The reconciliation plan is missing.');
        return { game: server, plan };
      }
      if (operations.every((operation) => server.appliedOperationIds.includes(operation.id)))
        return { game: server, plan: null };
      const base = await this.repository.revision(gameId, baseRevision);
      ensure(
        base,
        'missing_revision',
        'This device’s base revision is unavailable. Keep its unsynced changes for review.',
      );
      let local = base;
      for (const operation of operations) local = applyOperation(local, actor, operation);
      const plan = planReconciliation(base, local, server);
      if (!plan.conflicts.length) {
        const game = resolveReconciliation(plan, {});
        if (await this.repository.commit(game, server.revision)) return { game, plan: null };
      } else {
        const frozen = { ...server, reconciling: true, revision: server.revision + 1 };
        if (await this.repository.commit(frozen, server.revision, plan))
          return { game: frozen, plan };
      }
    }
    throw new Error('This game is busy. Try syncing again.');
  }
  async resolve(gameId: string, decisions: Record<string, Resolution>, actor: Actor) {
    const current = await this.load(gameId);
    this.requireEditor(current, actor);
    const plan = await this.repository.plan(gameId);
    // A lost response after a successful resolution can be retried safely.
    if (!plan && !current.reconciling) return current;
    ensure(plan && current.reconciling, 'missing_plan', 'There is no reconciliation to resolve.');
    const game = resolveReconciliation(plan, decisions);
    game.revision = current.revision + 1;
    ensure(
      await this.repository.commit(game, current.revision),
      'conflict',
      'The game changed. Refresh before resolving.',
    );
    return game;
  }
  private requireEditor(game: Game, actor: Actor) {
    ensure(
      game.hostId === actor.identityId,
      'forbidden',
      'Only the host can synchronize this game.',
    );
    ensure(
      game.editor.deviceId === actor.deviceId && game.editor.epoch === actor.epoch,
      'editor_changed',
      'Another device is editing. This device’s queued changes remain available for review.',
    );
  }
  private requireSignedInHost(actor: Actor) {
    ensure(!actor.isAnonymous, 'forbidden', 'Sign in to host a shared game.');
  }
  private async load(id: string) {
    const game = await this.repository.load(id);
    ensure(game, 'not_found', 'Game not found.');
    return game;
  }
  private async update(gameId: string, change: (game: Game) => Game) {
    for (let attempt = 0; attempt < 5; attempt++) {
      const before = await this.load(gameId);
      const next = change(before);
      if (next.revision === before.revision) return next;
      if (await this.repository.commit(next, before.revision)) return next;
    }
    throw new Error('This game is busy. Try again.');
  }
  private newInvitationCode() {
    const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    return Array.from(
      crypto.getRandomValues(new Uint8Array(8)),
      (value) => alphabet[value % alphabet.length],
    ).join('');
  }
}

function isShareOperation(operation: unknown) {
  if (!operation || typeof operation !== 'object' || !('command' in operation)) return false;
  const command = operation.command;
  return Boolean(
    command && typeof command === 'object' && 'type' in command && command.type === 'share',
  );
}
