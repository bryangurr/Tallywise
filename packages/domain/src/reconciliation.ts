import { calculatedResult, leaderboard, subjects } from './results.ts';
import { ensure, type Game, type Score } from './types.ts';
import { canSubmitFor } from './permissions.ts';

export interface Conflict {
  id: string;
  kind: 'score' | 'stale_submission';
  subjectId: string;
  trackerId: string;
  round: number | null;
  host: Score[];
  server: Score[];
}
export interface ReconciliationPlan {
  base: Game;
  local: Game;
  server: Game;
  conflicts: Conflict[];
}
export type Resolution = 'host' | 'server';

function scoreKey(score: Score, game: Game): string {
  if (score.round !== null) return JSON.stringify([score.subjectId, score.trackerId, score.round]);
  let original = score;
  const visited = new Set<string>();
  while (original.replacesId && !visited.has(original.id)) {
    visited.add(original.id);
    const previous = game.scores.find((item) => item.id === original.replacesId);
    if (!previous) break;
    original = previous;
  }
  return JSON.stringify([score.subjectId, score.trackerId, original.id]);
}
const active = (scores: Score[]) =>
  scores.filter((score) => score.status === 'confirmed' || score.status === 'pending');
const signature = (scores: Score[]) =>
  JSON.stringify(
    active(scores)
      .map((score) => [score.id, score.value, score.status])
      .sort(),
  );

export function planReconciliation(base: Game, local: Game, server: Game): ReconciliationPlan {
  ensure(
    base.id === local.id && base.id === server.id,
    'different_games',
    'These states belong to different games.',
  );
  ensure(
    local.editor.deviceId === server.editor.deviceId && local.editor.epoch === server.editor.epoch,
    'editor_changed',
    'The active editor changed. Keep this device’s queue for manual review.',
  );
  const keys = new Set([
    ...local.scores.map((score) => scoreKey(score, local)),
    ...server.scores.map((score) => scoreKey(score, server)),
  ]);
  const conflicts: Conflict[] = [];
  for (const key of keys) {
    const before = base.scores.filter((score) => scoreKey(score, base) === key);
    const host = local.scores.filter((score) => scoreKey(score, local) === key);
    const remote = server.scores.filter((score) => scoreKey(score, server) === key);
    const hostChanged = signature(before) !== signature(host);
    const serverChanged = signature(before) !== signature(remote);
    if (!serverChanged) continue;
    const score = active(remote)[0];
    if (!score) continue;
    const stale =
      (score.source === 'player' && !canSubmitFor(local, score.actorId, score.subjectId)) ||
      local.lifecycle !== base.lifecycle ||
      local.paused !== base.paused ||
      JSON.stringify(local.settings) !== JSON.stringify(base.settings) ||
      (score.round !== null &&
        local.rounds.find((round) => round.number === score.round)?.status === 'closed' &&
        base.rounds.find((round) => round.number === score.round)?.status !== 'closed');
    if (stale || (hostChanged && signature(host) !== signature(remote)))
      conflicts.push({
        id: key,
        kind: stale ? 'stale_submission' : 'score',
        subjectId: score.subjectId,
        trackerId: score.trackerId,
        round: score.round,
        host: active(host),
        server: active(remote),
      });
  }
  return {
    base: structuredClone(base),
    local: structuredClone(local),
    server: structuredClone(server),
    conflicts,
  };
}

export function resolveReconciliation(
  plan: ReconciliationPlan,
  resolutions: Record<string, Resolution>,
): Game {
  for (const conflict of plan.conflicts)
    ensure(
      resolutions[conflict.id] === 'host' || resolutions[conflict.id] === 'server',
      'unresolved_conflict',
      'Choose a value for every conflict.',
    );
  const { base, local, server } = plan;
  const merged = structuredClone(local);
  // Host configuration is authoritative; members admitted on the server are preserved.
  for (const player of server.players)
    if (!merged.players.some((item) => item.id === player.id))
      merged.players.push(structuredClone(player));
    else {
      const before = base.players.find((item) => item.id === player.id);
      const host = local.players.find((item) => item.id === player.id)!;
      const result = merged.players.find((item) => item.id === player.id)!;
      // Online self-renames and explicit departures survive a host reconnect.
      if (before && host.name === before.name) result.name = player.name;
      if (before && host.status === before.status) result.status = player.status;
      if (before && host.color === before.color) result.color = player.color;
    }
  for (const team of server.teams)
    if (!merged.teams.some((item) => item.id === team.id)) merged.teams.push(structuredClone(team));
    else {
      const before = base.teams.find((item) => item.id === team.id);
      const host = local.teams.find((item) => item.id === team.id)!;
      const result = merged.teams.find((item) => item.id === team.id)!;
      if (before && host.color === before.color) result.color = team.color;
    }
  for (const member of server.members)
    if (!merged.members.some((item) => item.identityId === member.identityId))
      merged.members.push(structuredClone(member));
  for (const request of server.requests)
    if (!merged.requests.some((item) => item.id === request.id))
      merged.requests.push(structuredClone(request));
  for (const round of merged.rounds) {
    for (const player of merged.players)
      if (
        merged.settings.gameType === 'individual' &&
        player.joinedRound <= round.number &&
        !round.subjects.includes(player.id) &&
        !local.players.some((item) => item.id === player.id) &&
        round.kind !== 'tiebreak'
      )
        round.subjects.push(player.id);
  }
  const scoreIds = new Set([
    ...local.scores.map((score) => score.id),
    ...server.scores.map((score) => score.id),
  ]);
  merged.scores = [];
  for (const id of scoreIds) {
    const before = base.scores.find((score) => score.id === id);
    const host = local.scores.find((score) => score.id === id);
    const remote = server.scores.find((score) => score.id === id);
    let chosen = host && JSON.stringify(host) !== JSON.stringify(before) ? host : (remote ?? host!);
    const key = scoreKey(chosen, host ? local : server);
    const conflict = plan.conflicts.find((item) => item.id === key);
    if (conflict) {
      const selected = resolutions[conflict.id] === 'host' ? local : server;
      const selectedScore = selected.scores.find((score) => score.id === id);
      if (selectedScore) chosen = selectedScore;
      else if (chosen.status === 'confirmed' || chosen.status === 'pending')
        chosen = { ...chosen, status: chosen.status === 'pending' ? 'rejected' : 'superseded' };
    }
    merged.scores.push(structuredClone(chosen));
  }
  merged.events = [
    ...new Map([...server.events, ...local.events].map((event) => [event.id, event])).values(),
  ];
  merged.appliedOperationIds = [
    ...new Set([...local.appliedOperationIds, ...server.appliedOperationIds]),
  ];
  merged.revision = server.revision + 1;
  merged.reconciling = false;
  if (merged.lifecycle === 'confirmed')
    for (const score of merged.scores) if (score.status === 'pending') score.status = 'rejected';
  if (merged.settings.winRule === 'last_standing')
    for (const row of leaderboard(merged))
      if (row.total <= merged.settings.threshold)
        subjects(merged).find((subject) => subject.id === row.subjectId)!.eliminated = true;
  const confirmation = merged.confirmations.at(-1);
  if (
    merged.lifecycle === 'confirmed' &&
    confirmation &&
    confirmation.basis !== 'no_winner' &&
    plan.conflicts.some((conflict) => resolutions[conflict.id] === 'server')
  ) {
    const calculated = calculatedResult(merged);
    if (
      calculated.uncertain ||
      JSON.stringify([...calculated.winners].sort()) !==
        JSON.stringify([...confirmation.winners].sort())
    ) {
      merged.lifecycle = 'active';
      confirmation.reopenedAt = new Date().toISOString();
      merged.events.push({
        id: `reconciliation:${merged.revision}`,
        at: confirmation.reopenedAt,
        actorId: merged.hostId,
        type: 'reopened_after_reconciliation',
        detail: 'Accepted server scores changed the suggested result. The host must confirm again.',
      });
    }
  }
  return merged;
}
