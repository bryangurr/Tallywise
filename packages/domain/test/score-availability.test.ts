import { describe, expect, it } from 'vitest';
import { canAddScoreFor, createGame, type Actor } from '../src/index.ts';

const host: Actor = { identityId: 'host', deviceId: 'phone', epoch: 1 };

describe('score entry availability', () => {
  it('allows the host to score an active participant while the game is open', () => {
    const game = createGame({ players: ['Ada'] }, host, 'score-availability');

    expect(canAddScoreFor(game, host.identityId, game.players[0]!.id)).toBe(true);
  });

  it('hides score entry when the participant cannot accept a score change', () => {
    const game = createGame({ players: ['Ada'] }, host, 'score-availability');
    const player = game.players[0]!;

    expect(canAddScoreFor({ ...game, paused: true }, host.identityId, player.id)).toBe(false);
    expect(canAddScoreFor({ ...game, reconciling: true }, host.identityId, player.id)).toBe(false);
    expect(canAddScoreFor({ ...game, lifecycle: 'confirmed' }, host.identityId, player.id)).toBe(
      false,
    );
    expect(
      canAddScoreFor(
        { ...game, players: [{ ...player, status: 'departed' }] },
        host.identityId,
        player.id,
      ),
    ).toBe(false);
  });

  it('requires an open round in a round-scored game', () => {
    const game = createGame(
      { players: ['Ada'], settings: { rounds: 'open_ended' } },
      host,
      'score-availability',
    );

    expect(canAddScoreFor(game, host.identityId, game.players[0]!.id)).toBe(true);
    expect(canAddScoreFor({ ...game, rounds: [] }, host.identityId, game.players[0]!.id)).toBe(
      false,
    );
  });
});
