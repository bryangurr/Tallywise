import { describe, expect, it } from 'vitest';
import { applyOperation, createGame, scoreHistory, type Actor } from '../src/index.ts';

const host: Actor = { identityId: 'host', deviceId: 'phone', epoch: 1 };
let sequence = 0;
function apply(game: ReturnType<typeof createGame>, command: unknown) {
  sequence++;
  return applyOperation(game, host, {
    id: `history-${sequence}`,
    at: new Date(Date.UTC(2026, 10, 21, 12, 0, sequence)).toISOString(),
    command,
  });
}

describe('score history', () => {
  it("aligns each subject's entries by sequence and keeps corrections in their original position", () => {
    let game = createGame({ players: ['Ada', 'Lin'] }, host, 'history');
    const ada = game.players[0]!.id;
    const lin = game.players[1]!.id;
    const trackerId = game.settings.primaryTrackerId;
    game = apply(game, { type: 'score', subjectId: ada, trackerId, value: 10 });
    game = apply(game, { type: 'score', subjectId: lin, trackerId, value: 3 });
    game = apply(game, { type: 'score', subjectId: ada, trackerId, value: 5 });
    const correctedEntryId = game.scores.at(-1)!.id;
    game = apply(game, {
      type: 'score',
      subjectId: ada,
      trackerId,
      value: 8,
      replacesId: correctedEntryId,
    });

    const history = scoreHistory(game);
    const group = history.groups[0]!;
    expect(group.rowCount).toBe(2);
    expect(group.columns[ada]?.map(({ change, total }) => [change, total])).toEqual([
      [10, 10],
      [8, 18],
    ]);
    expect(group.columns[lin]?.map(({ change, total }) => [change, total])).toEqual([[3, 3]]);
    expect(history.totals).toMatchObject({ [ada]: 18, [lin]: 3 });
  });

  it('keeps round groups and aligns entries by ordinal position within each round', () => {
    let game = createGame(
      { players: ['Ada', 'Lin'], settings: { rounds: 'open_ended' } },
      host,
      'round-history',
    );
    const ada = game.players[0]!.id;
    const lin = game.players[1]!.id;
    const trackerId = game.settings.primaryTrackerId;
    game = apply(game, { type: 'score', subjectId: ada, trackerId, value: 2, round: 1 });
    game = apply(game, { type: 'score', subjectId: lin, trackerId, value: 7, round: 1 });
    game = apply(game, { type: 'advance', fillMissing: true });
    game = apply(game, { type: 'score', subjectId: ada, trackerId, value: 4, round: 2 });

    const history = scoreHistory(game);
    expect(history.groups.map(({ round, rowCount }) => [round, rowCount])).toEqual([
      [1, 1],
      [2, 1],
    ]);
    expect(history.groups[1]?.columns[ada]?.[0]).toMatchObject({ change: 4, total: 6 });
    expect(history.groups[1]?.columns[lin]).toEqual([]);
    expect(history.totals).toMatchObject({ [ada]: 6, [lin]: 7 });
  });
});
