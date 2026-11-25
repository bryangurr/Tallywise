import type { Game, LeaderboardRow, Result, Score } from './types.ts';

export function subjects(game: Game) {
  return game.settings.gameType === 'team' ? game.teams : game.players;
}
export function currentRound(game: Game) {
  return game.rounds.find((round) => round.status === 'open');
}
export function effectiveScores(game: Game, provisional = false): Score[] {
  const confirmed = game.scores.filter((score) => score.status === 'confirmed');
  if (!provisional) return confirmed;
  const pending = game.scores.filter((score) => score.status === 'pending');
  const replaced = new Set(pending.map((score) => score.replacesId));
  return [...confirmed.filter((score) => !replaced.has(score.id)), ...pending];
}
export function leaderboard(game: Game, provisional = false): LeaderboardRow[] {
  const scores = effectiveScores(game, provisional);
  const tiebreak = game.rounds.findLast((round) => round.kind === 'tiebreak');
  return subjects(game)
    .map((subject) => {
      const totals: Record<string, number> = {};
      for (const tracker of game.trackers)
        totals[tracker.id] =
          tracker.startingValue +
          scores
            .filter((score) => score.subjectId === subject.id && score.trackerId === tracker.id)
            .reduce((total, score) => total + score.value, 0);
      const missedRounds = game.rounds.filter((round) => round.number < subject.joinedRound);
      const filled = missedRounds.every((round) =>
        scores.some(
          (score) =>
            score.subjectId === subject.id &&
            score.trackerId === game.settings.primaryTrackerId &&
            score.round === round.number,
        ),
      );
      return {
        subjectId: subject.id,
        name: subject.name,
        color: subject.color ?? null,
        totals,
        total: totals[game.settings.primaryTrackerId] ?? 0,
        eligible:
          subject.status !== 'departed' &&
          (subject.eligible || filled) &&
          (!tiebreak || tiebreak.subjects.includes(subject.id)),
        eliminated: subject.eliminated,
        status: subject.status,
      };
    })
    .sort((a, b) =>
      game.settings.winRule === 'low_score' ? a.total - b.total : b.total - a.total,
    );
}

export function calculatedResult(game: Game): Result {
  const rows = leaderboard(game).filter((row) => row.eligible);
  if (!rows.length) return { winners: [], uncertain: false, reason: 'No eligible participants' };
  if (game.settings.winRule === 'last_standing') {
    const alive = rows.filter((row) => !row.eliminated);
    return {
      winners: alive.length === 1 ? [alive[0]!.subjectId] : [],
      uncertain: false,
      reason: alive.length === 1 ? 'Last standing' : 'Play continues',
    };
  }
  if (
    game.settings.winRule === 'target' &&
    game.settings.rounds === 'none' &&
    game.settings.targetMode === 'first_to_target'
  ) {
    return firstArrival(
      game,
      game.settings.target,
      rows.map((row) => row.subjectId),
    );
  }
  const winning =
    game.settings.winRule === 'low_score'
      ? Math.min(...rows.map((row) => row.total))
      : Math.max(...rows.map((row) => row.total));
  return {
    winners: rows.filter((row) => row.total === winning).map((row) => row.subjectId),
    uncertain: false,
    reason: game.settings.winRule === 'low_score' ? 'Lowest score' : 'Highest score',
  };
}

export function firstArrival(game: Game, target: number, eligibleIds: string[]): Result {
  const tracker = game.trackers.find((item) => item.id === game.settings.primaryTrackerId)!;
  const totals = new Map(eligibleIds.map((id) => [id, tracker.startingValue]));
  const arrivals: { subjectId: string; at: string; offline: boolean }[] = [];
  if (tracker.startingValue >= target)
    return { winners: eligibleIds, uncertain: false, reason: 'Starting value meets target' };
  for (const score of effectiveScores(game)
    .filter((item) => item.trackerId === tracker.id)
    .sort((a, b) => a.at.localeCompare(b.at) || a.id.localeCompare(b.id))) {
    if (!totals.has(score.subjectId)) continue;
    const total = totals.get(score.subjectId)! + score.value;
    totals.set(score.subjectId, total);
    if (total >= target && !arrivals.some((item) => item.subjectId === score.subjectId))
      arrivals.push({ subjectId: score.subjectId, at: score.at, offline: score.offline });
  }
  const first = arrivals[0];
  if (!first) return { winners: [], uncertain: false, reason: 'Target has not been reached' };
  const uncertain =
    new Set(arrivals.map((item) => item.subjectId)).size > 1 &&
    arrivals.some((item) => item.offline);
  return {
    winners: uncertain
      ? arrivals.map((item) => item.subjectId)
      : arrivals.filter((item) => item.at === first.at).map((item) => item.subjectId),
    uncertain,
    reason: uncertain ? 'Offline arrival order needs host review' : 'First to target',
  };
}

export function missingRoundScores(game: Game): string[] {
  const round = currentRound(game);
  if (!round) return [];
  return subjects(game)
    .filter(
      (subject) =>
        round.subjects.includes(subject.id) &&
        subject.status !== 'departed' &&
        !(game.settings.winRule === 'last_standing' && subject.eliminated),
    )
    .filter(
      (subject) =>
        !game.scores.some(
          (score) =>
            score.subjectId === subject.id &&
            score.trackerId === game.settings.primaryTrackerId &&
            score.round === round.number &&
            score.status === 'confirmed',
        ),
    )
    .map((subject) => subject.id);
}

export function roundValue(
  game: Game,
  subjectId: string,
  trackerId: string,
  number: number,
): number | 'Not played' | null {
  const score = effectiveScores(game).find(
    (item) => item.subjectId === subjectId && item.trackerId === trackerId && item.round === number,
  );
  if (score) return score.value;
  const subject = subjects(game).find((item) => item.id === subjectId);
  return subject && number < subject.joinedRound ? 'Not played' : null;
}
