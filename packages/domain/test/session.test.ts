import { describe, expect, it } from 'vitest';
import {
  applyOperation,
  createGame,
  leaderboard,
  calculatedResult,
  type Actor,
} from '../src/index.ts';

const host: Actor = { identityId: 'host', deviceId: 'phone', epoch: 1 };
const op = (command: unknown, id: string = crypto.randomUUID()) => ({
  id,
  at: '2026-11-12T18:00:00.000Z',
  command,
});

describe('GameSession operations', () => {
  it('keeps Table rules independent when each choice is patched', () => {
    let game = createGame({ players: ['Ada'], settings: { joinPolicy: 'closed' } }, host, 'rules');
    game = applyOperation(game, host, op({ type: 'settings', patch: { scoringMode: 'direct' } }));
    expect(game.settings).toMatchObject({ scoringMode: 'direct', joinPolicy: 'closed' });
    game = applyOperation(game, host, op({ type: 'settings', patch: { joinPolicy: 'open' } }));
    expect(game.settings).toMatchObject({ scoringMode: 'direct', joinPolicy: 'open' });
    game = applyOperation(game, host, op({ type: 'settings', patch: { allowSelfNaming: true } }));
    game = applyOperation(game, host, op({ type: 'settings', patch: { allowOlderEdits: true } }));
    expect(game.settings).toMatchObject({ allowSelfNaming: true, allowOlderEdits: true });
  });

  it('links an unclaimed roster player without approval and requires approval for a claimed identity', () => {
    let game = createGame({ players: ['Ada'] }, host, 'claims');
    const playerId = game.players[0]!.id;
    game = applyOperation(game, host, op({ type: 'share', code: 'ABC234' }));
    const guest: Actor = { identityId: 'guest', deviceId: 'guest-phone', epoch: 1 };
    game = applyOperation(
      game,
      guest,
      op({ type: 'join', code: 'ABC234', name: 'Ada', role: 'player', claimPlayerId: playerId }),
    );
    expect(game.requests).toHaveLength(0);
    expect(game.players).toHaveLength(1);
    expect(game.members.find((member) => member.identityId === 'guest')?.playerId).toBe(playerId);

    const other: Actor = { identityId: 'other', deviceId: 'other-phone', epoch: 1 };
    game = applyOperation(
      game,
      other,
      op({ type: 'join', code: 'ABC234', name: 'Ada', role: 'player', claimPlayerId: playerId }),
    );
    expect(game.requests.at(-1)).toMatchObject({ claimPlayerId: playerId, status: 'pending' });
  });

  it('applies Approval required admission independently when a guest selects an unclaimed Player', () => {
    let game = createGame(
      { players: ['Ada'], settings: { joinPolicy: 'approval_required' } },
      host,
      'policy-claim',
    );
    const playerId = game.players[0]!.id;
    game = applyOperation(game, host, op({ type: 'share', code: 'ABC234' }));
    const guest: Actor = { identityId: 'policy-guest', deviceId: 'guest-phone', epoch: 1 };
    game = applyOperation(
      game,
      guest,
      op({ type: 'join', code: 'ABC234', name: 'Ada', role: 'player', claimPlayerId: playerId }),
    );

    expect(game.players).toHaveLength(1);
    expect(game.members.some((member) => member.identityId === guest.identityId)).toBe(false);
    expect(game.requests.at(-1)).toMatchObject({ claimPlayerId: playerId, status: 'pending' });

    game = applyOperation(
      game,
      host,
      op({ type: 'review_join', requestId: game.requests.at(-1)!.id, approve: true }),
    );
    expect(game.players).toHaveLength(1);
    expect(game.members.find((member) => member.identityId === guest.identityId)?.playerId).toBe(
      playerId,
    );
  });

  it('edits Player details without changing score history', () => {
    let game = createGame({ players: ['Ada', 'Lin'] }, host, 'player-details');
    const [ada] = game.players;
    const trackerId = game.settings.primaryTrackerId;
    game = applyOperation(
      game,
      host,
      op({ type: 'score', subjectId: ada!.id, trackerId, value: 7 }, 'ada-score'),
    );
    const scoreBeforeEdit = structuredClone(game.scores[0]);

    game = applyOperation(
      game,
      host,
      op({ type: 'player', playerId: ada!.id, name: 'Ada Lovelace' }, 'rename-ada'),
    );
    game = applyOperation(
      game,
      host,
      op({ type: 'player', playerId: ada!.id, status: 'view_only' }, 'ada-view-only'),
    );

    expect(game.players.find((player) => player.id === ada!.id)).toMatchObject({
      name: 'Ada Lovelace',
      status: 'view_only',
    });
    expect(game.scores).toEqual([scoreBeforeEdit]);
    expect(leaderboard(game).find((row) => row.subjectId === ada!.id)?.total).toBe(7);
  });

  it('lets Players change only their own score-card color and lets the Host change any color', () => {
    let game = createGame(
      {
        players: ['Ada', 'Lin'],
        teams: ['Blue'],
        teamAssignments: { Ada: 'Blue', Lin: 'Blue' },
        settings: { gameType: 'team' },
      },
      host,
      'score-card-colors',
    );
    const [ada, lin] = game.players;
    const team = game.teams[0]!;
    expect(ada?.color ?? null).toBeNull();
    expect(team.color ?? null).toBeNull();
    game = applyOperation(game, host, op({ type: 'share', code: 'ABC234' }));
    const adaActor: Actor = { identityId: 'ada', deviceId: 'ada-phone', epoch: 1 };
    game = applyOperation(
      game,
      adaActor,
      op({ type: 'join', code: 'ABC234', name: 'Ada', role: 'player', claimPlayerId: ada!.id }),
    );
    const spectator: Actor = { identityId: 'watcher', deviceId: 'watcher-phone', epoch: 1 };
    game = applyOperation(
      game,
      spectator,
      op({ type: 'join', code: 'ABC234', name: 'Watch', role: 'spectator' }),
    );

    game = applyOperation(
      game,
      adaActor,
      op({ type: 'player', playerId: ada!.id, color: 'coral' }),
    );
    game = applyOperation(game, adaActor, op({ type: 'team', teamId: team.id, color: 'sky' }));
    expect(game.players.find((player) => player.id === ada!.id)?.color).toBe('coral');
    expect(game.teams.find((item) => item.id === team.id)?.color).toBe('sky');
    expect(() =>
      applyOperation(game, adaActor, op({ type: 'player', playerId: lin!.id, color: 'plum' })),
    ).toThrow('You can only manage your own player.');
    expect(() =>
      applyOperation(game, spectator, op({ type: 'team', teamId: team.id, color: 'plum' })),
    ).toThrow('You can only change the color of a team you belong to.');

    game = applyOperation(game, host, op({ type: 'player', playerId: lin!.id, color: 'mint' }));
    game = applyOperation(game, host, op({ type: 'team', teamId: team.id, color: null }));
    expect(game.players.find((player) => player.id === lin!.id)?.color).toBe('mint');
    expect(game.teams.find((item) => item.id === team.id)?.color ?? null).toBeNull();
  });

  it('lets a Player change their name only when self-naming is allowed', () => {
    let game = createGame(
      { players: ['Ada'], settings: { allowSelfNaming: true } },
      host,
      'self-name',
    );
    const player = game.players[0]!;
    game = applyOperation(game, host, op({ type: 'share', code: 'ABC234' }));
    const guest: Actor = { identityId: 'ada', deviceId: 'ada-phone', epoch: 1 };
    game = applyOperation(
      game,
      guest,
      op({ type: 'join', code: 'ABC234', name: 'Ada', role: 'player', claimPlayerId: player.id }),
    );
    const other: Actor = { identityId: 'other', deviceId: 'other-phone', epoch: 1 };
    game = applyOperation(
      game,
      other,
      op({ type: 'join', code: 'ABC234', name: 'Other', role: 'spectator' }),
    );

    game = applyOperation(game, guest, op({ type: 'player', playerId: player.id, name: 'Ada G.' }));

    expect(game.players[0]?.name).toBe('Ada G.');
    expect(() =>
      applyOperation(game, other, op({ type: 'player', playerId: player.id, name: 'Ada H.' })),
    ).toThrow('You can only manage your own player.');
  });

  it('lets assigned Team members rename their Team while keeping Team settings host-only', () => {
    let game = createGame(
      {
        players: ['Ada', 'Lin'],
        teams: ['Blue'],
        teamAssignments: { Ada: 'Blue', Lin: 'Blue' },
        settings: { gameType: 'team' },
      },
      host,
      'team-name',
    );
    const [ada, lin] = game.players;
    const team = game.teams[0]!;
    game = applyOperation(game, host, op({ type: 'share', code: 'ABC234' }));
    const guest: Actor = { identityId: 'ada', deviceId: 'ada-phone', epoch: 1 };
    game = applyOperation(
      game,
      guest,
      op({ type: 'join', code: 'ABC234', name: 'Ada', role: 'player', claimPlayerId: ada!.id }),
    );
    const other: Actor = { identityId: 'other', deviceId: 'other-phone', epoch: 1 };
    game = applyOperation(
      game,
      other,
      op({ type: 'join', code: 'ABC234', name: 'Other', role: 'spectator' }),
    );

    game = applyOperation(game, guest, op({ type: 'team', teamId: team.id, name: 'Blue Jays' }));
    expect(game.teams[0]?.name).toBe('Blue Jays');
    expect(() =>
      applyOperation(game, other, op({ type: 'team', teamId: team.id, name: 'Reds' })),
    ).toThrow('You can only rename a team you belong to.');
    expect(() =>
      applyOperation(
        game,
        guest,
        op({ type: 'team', teamId: team.id, eligible: false, name: 'Blue Jays' }),
      ),
    ).toThrow('Only the host can change team settings.');

    game = applyOperation(game, host, op({ type: 'team', teamId: team.id, name: 'Home' }));
    expect(game.teams[0]?.name).toBe('Home');
    expect(lin?.teamId).toBe(team.id);
  });

  it('Player removal removes the Player score entries while preserving Team scores', () => {
    let game = createGame(
      {
        players: ['Ada', 'Lin'],
        teams: ['Blue'],
        teamAssignments: { Ada: 'Blue', Lin: 'Blue' },
        settings: { gameType: 'team' },
      },
      host,
      'remove',
    );
    const [ada, lin] = game.players;
    const team = game.teams[0]!;
    const trackerId = game.settings.primaryTrackerId;
    game = applyOperation(
      game,
      host,
      op({ type: 'team_submitter', teamId: team.id, playerId: ada!.id }),
    );
    game = applyOperation(
      game,
      host,
      op({ type: 'score', subjectId: team.id, trackerId, value: 5 }),
    );
    game = applyOperation(game, host, op({ type: 'remove_player', playerId: ada!.id }));
    expect(game.players.map((player) => player.id)).toEqual([lin!.id]);
    expect(game.scores.map((score) => score.subjectId)).toEqual([team.id]);
    expect(leaderboard(game)).toMatchObject([{ subjectId: team.id, total: 5 }]);
    expect(game.teams[0]?.submitterId).toBeNull();
  });

  it('Player removal updates totals and the calculated result', () => {
    let game = createGame({ players: ['Ada', 'Lin'] }, host, 'individual-remove');
    const [ada, lin] = game.players;
    const trackerId = game.settings.primaryTrackerId;
    game = applyOperation(
      game,
      host,
      op({ type: 'score', subjectId: ada!.id, trackerId, value: 12 }),
    );
    game = applyOperation(
      game,
      host,
      op({ type: 'score', subjectId: lin!.id, trackerId, value: 5 }),
    );
    expect(calculatedResult(game).winners).toEqual([ada!.id]);
    game = applyOperation(game, host, op({ type: 'remove_player', playerId: ada!.id }));
    expect(game.scores.map((score) => score.subjectId)).toEqual([lin!.id]);
    expect(leaderboard(game)).toMatchObject([{ subjectId: lin!.id, total: 5 }]);
    expect(calculatedResult(game).winners).toEqual([lin!.id]);
  });

  it('removes a team Player and roster link while preserving Team history', () => {
    let game = createGame(
      {
        players: ['Ada', 'Lin'],
        teams: ['Blue'],
        teamAssignments: { Ada: 'Blue', Lin: 'Blue' },
        settings: { gameType: 'team', rounds: 'open_ended' },
      },
      host,
      'remove-team-player',
    );
    const [ada, lin] = game.players;
    const team = game.teams[0]!;
    const trackerId = game.settings.primaryTrackerId;
    const member: Actor = { identityId: 'ada', deviceId: 'ada-phone', epoch: 1 };
    game = applyOperation(game, host, op({ type: 'share', code: 'ABC234' }));
    game = applyOperation(
      game,
      member,
      op({
        type: 'join',
        code: 'ABC234',
        name: ada!.name,
        role: 'player',
        claimPlayerId: ada!.id,
      }),
    );
    game = applyOperation(
      game,
      host,
      op({ type: 'score', subjectId: team.id, trackerId, value: 9, round: 1 }),
    );

    game = applyOperation(game, host, op({ type: 'remove_player', playerId: ada!.id }));

    expect(game.players.map(({ id }) => id)).toEqual([lin!.id]);
    expect(game.players[0]?.teamId).toBe(team.id);
    expect(game.members.find((item) => item.identityId === member.identityId)).toMatchObject({
      role: 'spectator',
      playerId: null,
    });
    expect(game.rounds[0]?.subjects).toEqual([team.id]);
    expect(game.scores.map(({ subjectId }) => subjectId)).toEqual([team.id]);
    expect(leaderboard(game)).toMatchObject([{ subjectId: team.id, total: 9 }]);
  });

  it('does not allow Player removal after the Game result is confirmed', () => {
    let game = createGame({ players: ['Ada'] }, host, 'confirmed-remove');
    const playerId = game.players[0]!.id;
    game = applyOperation(game, host, op({ type: 'confirm', rejectPending: false }));

    expect(() => applyOperation(game, host, op({ type: 'remove_player', playerId }))).toThrow(
      'Reopen the game before making changes.',
    );
    expect(game.players.map(({ id }) => id)).toEqual([playerId]);
  });

  it('allows one-player individual games and empty team rosters while requiring one individual player', () => {
    expect(createGame({ players: ['Ada'] }, host).players.map(({ name }) => name)).toEqual(['Ada']);
    expect(
      createGame({ players: [], teams: ['Team 1'], settings: { gameType: 'team' } }, host).players,
    ).toEqual([]);
    const assigned = createGame(
      {
        players: ['Ada'],
        teams: ['Blue'],
        teamAssignments: { Ada: 'Blue' },
        settings: { gameType: 'team' },
      },
      host,
    );
    expect(assigned.players[0]?.teamId).toBe(assigned.teams[0]?.id);
    expect(() => createGame({ players: [] }, host)).toThrow('Add at least one player.');
  });

  it('allows a cleared optional game name', () => {
    expect(createGame({ name: '', players: ['Ada'] }, host).name).toBe('');
  });

  it('starts locally, accepts signed changes, retains corrections, and requires host confirmation', () => {
    let game = createGame({ name: 'Game night', players: ['Ada', 'Lin'] }, host, 'game');
    const ada = game.players[0]!.id;
    const tracker = game.settings.primaryTrackerId;
    game = applyOperation(
      game,
      host,
      op({ type: 'score', subjectId: ada, trackerId: tracker, value: 12 }),
    );
    const original = game.scores[0]!.id;
    game = applyOperation(
      game,
      host,
      op({ type: 'score', subjectId: ada, trackerId: tracker, value: -2, replacesId: original }),
    );
    expect(leaderboard(game)[0]).toMatchObject({ subjectId: game.players[1]!.id, total: 0 });
    expect(leaderboard(game).find((row) => row.subjectId === ada)?.total).toBe(-2);
    expect(game.scores.find((score) => score.id === original)).toMatchObject({
      value: 12,
      status: 'superseded',
    });
    expect(game.lifecycle).toBe('active');
    game = applyOperation(game, host, op({ type: 'confirm', rejectPending: false }));
    expect(game.confirmations[0]?.winners).toEqual([game.players[1]!.id]);
    game = applyOperation(game, host, op({ type: 'reopen' }));
    expect(game.lifecycle).toBe('active');
    expect(game.confirmations).toHaveLength(1);
    expect(calculatedResult(game).winners).toEqual([game.players[1]!.id]);
  });

  it('lets the Host delete a confirmed score and its confirmed correction lineage', () => {
    let game = createGame(
      { players: ['Ada', 'Lin'], settings: { scoringMode: 'approval_required' } },
      host,
      'delete-score',
    );
    const [ada, lin] = game.players;
    const trackerId = game.settings.primaryTrackerId;
    game = applyOperation(
      game,
      host,
      op({ type: 'score', subjectId: ada!.id, trackerId, value: 12 }, 'root-score'),
    );
    game = applyOperation(
      game,
      host,
      op(
        {
          type: 'score',
          subjectId: ada!.id,
          trackerId,
          value: -2,
          replacesId: 'root-score',
        },
        'confirmed-correction',
      ),
    );
    game = applyOperation(
      game,
      host,
      op({ type: 'score', subjectId: lin!.id, trackerId, value: 4 }, 'other-score'),
    );
    game = applyOperation(game, host, op({ type: 'share', code: 'ABC234' }, 'share-game'));
    const guest: Actor = { identityId: 'guest', deviceId: 'guest-phone', epoch: 1 };
    game = applyOperation(
      game,
      guest,
      op(
        {
          type: 'join',
          code: 'ABC234',
          name: 'Ada',
          role: 'player',
          claimPlayerId: ada!.id,
        },
        'guest-join',
      ),
    );
    game = applyOperation(
      game,
      guest,
      op(
        {
          type: 'score',
          subjectId: ada!.id,
          trackerId,
          value: 20,
          replacesId: 'confirmed-correction',
        },
        'pending-correction',
      ),
    );

    game = applyOperation(
      game,
      host,
      op({ type: 'delete_score', scoreId: 'confirmed-correction' }, 'delete-op'),
    );

    expect(game.scores.map((score) => [score.id, score.status])).toEqual([
      ['root-score', 'confirmed'],
      ['other-score', 'confirmed'],
      ['pending-correction', 'pending'],
    ]);
    expect(leaderboard(game).find((row) => row.subjectId === ada!.id)?.total).toBe(12);
    expect(leaderboard(game).find((row) => row.subjectId === lin!.id)?.total).toBe(4);
    expect(
      applyOperation(game, host, op({ type: 'delete_score', scoreId: 'root-score' }, 'delete-op')),
    ).toEqual(game);
    expect(() =>
      applyOperation(game, guest, op({ type: 'delete_score', scoreId: 'other-score' })),
    ).toThrow('Only the host can do that.');
  });

  it('does not allow deleting scores from a Past game', () => {
    let game = createGame({ players: ['Ada'] }, host, 'delete-past-score');
    const score = applyOperation(
      game,
      host,
      op(
        {
          type: 'score',
          subjectId: game.players[0]!.id,
          trackerId: game.settings.primaryTrackerId,
          value: 3,
        },
        'past-score',
      ),
    );
    game = applyOperation(score, host, op({ type: 'confirm' }, 'confirm-game'));
    expect(() =>
      applyOperation(game, host, op({ type: 'delete_score', scoreId: 'past-score' })),
    ).toThrow('Reopen the game before making changes.');
  });
});
