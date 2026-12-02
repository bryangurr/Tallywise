const invitationPattern = /^[A-Z2-9]{6,12}$/;

export function cleanInvitationCode(value) {
  const code = String(value ?? '')
    .trim()
    .toUpperCase();
  return invitationPattern.test(code) ? code : '';
}

export function createParticipantApi(client, deviceId = crypto.randomUUID()) {
  async function request(body) {
    const { data, error } = await client.functions.invoke('game-api', { body });
    if (error) {
      const context = error.context;
      const payload = context instanceof Response ? await context.json().catch(() => null) : null;
      const failure = new Error(
        payload?.error ?? error.message ?? 'The game could not be updated.',
      );
      failure.code = payload?.code;
      throw failure;
    }
    return data;
  }
  return {
    resolve(code) {
      return request({ action: 'invitation', code: cleanInvitationCode(code) });
    },
    join(code, name, role, claimPlayerId) {
      return request({
        action: 'join',
        code: cleanInvitationCode(code),
        name,
        role,
        claimPlayerId,
        deviceId,
        operationId: crypto.randomUUID(),
      });
    },
    status(code) {
      return request({ action: 'join_status', code: cleanInvitationCode(code), deviceId });
    },
    mutate(game, command) {
      return request({
        action: 'mutate',
        gameId: game.id,
        deviceId,
        epoch: game.editor.epoch,
        operation: {
          id: crypto.randomUUID(),
          at: new Date().toISOString(),
          command,
        },
      });
    },
  };
}

export function canBrowserScore(game, identityId, subjectId) {
  return !game.paused && !game.reconciling && canBrowserDraftScore(game, identityId, subjectId);
}

export function canBrowserDraftScore(game, identityId, subjectId) {
  if (game.lifecycle !== 'active') return false;
  if (identityId === game.hostId) return true;
  if (game.settings.scoringMode === 'host_only') return false;
  const member = game.members.find((item) => item.identityId === identityId);
  if (!member?.playerId) return false;
  const player = game.players.find(
    (item) => item.id === member.playerId && item.status === 'active',
  );
  if (!player) return false;
  if (game.settings.gameType === 'individual') return player.id === subjectId;
  return (
    player.teamId === subjectId &&
    game.teams.some((team) => team.id === subjectId && team.submitterId === player.id)
  );
}

export function browserRows(game) {
  const subjects = game.settings.gameType === 'team' ? game.teams : game.players;
  const tracker = game.trackers.find((item) => item.id === game.settings.primaryTrackerId);
  const rows = subjects.map((subject) => {
    const total =
      (tracker?.startingValue ?? 0) +
      game.scores
        .filter(
          (score) =>
            score.subjectId === subject.id &&
            score.trackerId === game.settings.primaryTrackerId &&
            score.status === 'confirmed',
        )
        .reduce((sum, score) => sum + score.value, 0);
    return { id: subject.id, name: subject.name, total };
  });
  return rows.sort((a, b) =>
    game.settings.winRule === 'low_score' ? a.total - b.total : b.total - a.total,
  );
}

export function browserHistory(game) {
  const scores = [...game.scores]
    .filter((score) => score.status === 'confirmed' || score.status === 'pending')
    .sort((a, b) => a.at.localeCompare(b.at) || a.id.localeCompare(b.id));
  const totals = new Map(game.trackers.map((tracker) => [tracker.id, new Map()]));
  return scores.map((score) => {
    const trackerTotals = totals.get(score.trackerId);
    const startingValue =
      game.trackers.find((tracker) => tracker.id === score.trackerId)?.startingValue ?? 0;
    const total =
      (trackerTotals?.get(score.subjectId) ?? startingValue) +
      (score.status === 'confirmed' ? score.value : 0);
    if (score.status === 'confirmed') trackerTotals?.set(score.subjectId, total);
    return { ...score, total };
  });
}
