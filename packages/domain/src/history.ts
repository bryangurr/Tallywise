import type { Game, Score } from './types.ts';

export interface ScoreHistoryEntry {
  score: Score;
  change: number;
  total: number;
}

export interface ScoreHistoryGroup {
  round: number | null;
  kind: 'regular' | 'tiebreak' | null;
  rowCount: number;
  columns: Record<string, ScoreHistoryEntry[]>;
}

export interface ScoreHistory {
  subjectIds: string[];
  groups: ScoreHistoryGroup[];
  totals: Record<string, number>;
}

export function scoreHistory(game: Game, trackerId = game.settings.primaryTrackerId): ScoreHistory {
  const subjects = game.settings.gameType === 'team' ? game.teams : game.players;
  const scores = game.scores.filter(
    (score) => score.trackerId === trackerId && score.status === 'confirmed',
  );
  const trackerStart =
    game.trackers.find((tracker) => tracker.id === trackerId)?.startingValue ?? 0;
  const totals = Object.fromEntries(subjects.map((subject) => [subject.id, trackerStart]));
  const sequenceTime = (score: Score) => {
    let origin = score;
    while (origin.replacesId) {
      const replaced = game.scores.find((item) => item.id === origin.replacesId);
      if (!replaced) break;
      origin = replaced;
    }
    return origin.at;
  };
  const rounds = game.rounds.length
    ? game.rounds.map((round) => ({ round: round.number, kind: round.kind }))
    : [{ round: null, kind: null }];
  const groups = rounds.map(({ round, kind }) => {
    const columns: Record<string, ScoreHistoryEntry[]> = {};
    for (const subject of subjects) {
      const ordered = scores
        .filter((score) => score.subjectId === subject.id && score.round === round)
        .sort((a, b) => sequenceTime(a).localeCompare(sequenceTime(b)) || a.id.localeCompare(b.id));
      columns[subject.id] = ordered.map((score) => {
        const total = (totals[subject.id] ?? trackerStart) + score.value;
        totals[subject.id] = total;
        return { score, change: score.value, total };
      });
    }
    return {
      round,
      kind,
      columns,
      rowCount: Math.max(0, ...Object.values(columns).map((entries) => entries.length)),
    };
  });
  return { subjectIds: subjects.map((subject) => subject.id), groups, totals };
}
