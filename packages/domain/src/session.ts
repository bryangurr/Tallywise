import {
  calculatedResult,
  currentRound,
  firstArrival,
  leaderboard,
  missingRoundScores,
  subjects,
} from './results.ts';
import {
  ensure,
  operationSchema,
  settingsSchema,
  setupSchema,
  type Actor,
  type Command,
  type ParsedCommand,
  type Game,
  type Operation,
  type Player,
  type Score,
} from './types.ts';

export function createGame(
  input: unknown,
  host: Actor,
  gameId: string = crypto.randomUUID(),
): Game {
  const setup = setupSchema.parse(input);
  const trackers = setup.trackers.map((tracker, index) => ({
    ...tracker,
    id: `${gameId}:tracker:${index}`,
  }));
  ensure(
    trackers[setup.primaryTrackerIndex],
    'invalid_tracker',
    'Choose an existing primary tracker.',
  );
  const settings = settingsSchema.parse({
    ...setup.settings,
    primaryTrackerId: trackers[setup.primaryTrackerIndex]!.id,
  });
  const teams = setup.teams.map((name, index) => ({
    id: `${gameId}:team:${index}`,
    name,
    status: 'active' as const,
    submitterId: null,
    joinedRound: 1,
    eligible: true,
    eliminated: false,
  }));
  ensure(
    settings.gameType !== 'team' || setup.teams.length > 0,
    'missing_teams',
    'Add at least one team.',
  );
  ensure(
    settings.gameType !== 'individual' || setup.players.length > 0,
    'missing_players',
    'Add at least one player.',
  );
  const game: Game = {
    id: gameId,
    name: setup.name,
    hostId: host.identityId,
    shared: false,
    lifecycle: 'active',
    paused: false,
    reconciling: false,
    settings,
    trackers,
    players: setup.players.map((name, index) => ({
      id: `${gameId}:player:${index}`,
      name,
      status: 'active',
      teamId:
        settings.gameType === 'team'
          ? (teams.find((team) => team.name === setup.teamAssignments[name])?.id ?? null)
          : null,
      joinedRound: 1,
      eligible: true,
      eliminated: false,
    })),
    teams,
    members: [{ identityId: host.identityId, role: 'host', playerId: null }],
    requests: [],
    rounds: [],
    scores: [],
    confirmations: [],
    events: [],
    appliedOperationIds: [],
    invitation: '',
    editor: { deviceId: host.deviceId, epoch: host.epoch },
    revision: 0,
  };
  if (settings.rounds !== 'none')
    game.rounds.push({
      number: 1,
      status: 'open',
      kind: 'regular',
      subjects: subjects(game).map((subject) => subject.id),
    });
  updateEliminations(game);
  return game;
}

export function canRead(game: Game, identityId: string) {
  return (
    game.hostId === identityId || game.members.some((member) => member.identityId === identityId)
  );
}
export function applyOperation(input: Game, actor: Actor, raw: unknown): Game {
  const operation = operationSchema.parse(raw);
  const submitted = operation.command;
  const command =
    submitted.type === 'score' && submitted.usePrimaryTracker
      ? { ...submitted, trackerId: input.settings.primaryTrackerId }
      : submitted;
  ensure(
    command.type === 'join' || canRead(input, actor.identityId),
    'forbidden',
    'Join this game before making changes.',
  );
  if (input.appliedOperationIds.includes(operation.id)) return structuredClone(input);
  ensure(
    !input.reconciling || command.type === 'takeover',
    'reconciling',
    'Resolve the reconciliation before making more changes.',
  );
  const reservedIds = new Set([
    input.id,
    ...input.players.map((item) => item.id),
    ...input.teams.map((item) => item.id),
    ...input.trackers.map((item) => item.id),
    ...input.scores.map((item) => item.id),
  ]);
  ensure(
    !reservedIds.has(operation.id),
    'identifier_collision',
    'This operation identifier is already used by a game record.',
  );
  const host = actor.identityId === input.hostId;
  if (host && command.type !== 'takeover' && command.type !== 'join')
    ensure(
      actor.deviceId === input.editor.deviceId && actor.epoch === input.editor.epoch,
      'editor_changed',
      'Another device is editing this game. Unsynced changes need review.',
    );
  const publicCommands = ['join', 'score', 'player', 'team'];
  ensure(host || publicCommands.includes(command.type), 'forbidden', 'Only the host can do that.');
  const allowedAfterEnd = ['reopen', 'takeover', 'rotate_invitation'];
  ensure(
    input.lifecycle === 'active' ||
      allowedAfterEnd.includes(command.type) ||
      (command.type === 'join' && canRead(input, actor.identityId)),
    'game_ended',
    'Reopen the game before making changes.',
  );
  const game = structuredClone(input);
  switch (command.type) {
    case 'score':
      submitScore(game, actor, operation, command);
      break;
    case 'review': {
      const score = game.scores.find((item) => item.id === command.scoreId);
      ensure(
        score?.status === 'pending',
        'not_pending',
        'This submission has already been reviewed.',
      );
      if (command.approve) confirmScore(game, score);
      else score.status = 'rejected';
      break;
    }
    case 'delete_score': {
      ensure(host, 'forbidden', 'Only the Host can delete a score.');
      ensure(
        game.lifecycle === 'active',
        'game_finished',
        'Scores can only be deleted from an ongoing game.',
      );
      const score = game.scores.find((item) => item.id === command.scoreId);
      ensure(
        score?.status === 'confirmed',
        'not_confirmed',
        'Only a confirmed score can be deleted.',
      );
      const restoreId = score.replacesId;
      const deletedIds = new Set([score.id]);
      let added = true;
      while (added) {
        added = false;
        for (const item of game.scores)
          if (
            item.status === 'confirmed' &&
            item.replacesId &&
            deletedIds.has(item.replacesId) &&
            !deletedIds.has(item.id)
          ) {
            deletedIds.add(item.id);
            added = true;
          }
      }
      game.scores = game.scores.filter(
        (item) => item.status === 'pending' || !deletedIds.has(item.id),
      );
      const previous = restoreId ? game.scores.find((item) => item.id === restoreId) : undefined;
      if (previous?.status === 'superseded') previous.status = 'confirmed';
      break;
    }
    case 'advance': {
      ensure(!game.paused, 'paused', 'Resume scoring before advancing.');
      const round = currentRound(game);
      ensure(round, 'no_open_round', 'There is no open round.');
      ensure(
        !game.scores.some((score) => score.round === round.number && score.status === 'pending'),
        'pending_scores',
        'Review pending round submissions before advancing.',
      );
      const missing = missingRoundScores(game);
      ensure(
        !missing.length || command.fillMissing,
        'missing_scores',
        'Some participants need a primary round score.',
        missing,
      );
      for (const subjectId of missing)
        addScore(
          game,
          actor,
          operation,
          {
            type: 'score',
            subjectId,
            trackerId: game.settings.primaryTrackerId,
            value: 0,
            round: round.number,
          },
          null,
          false,
          `:zero:${subjectId}`,
          'system',
        );
      round.status = 'closed';
      if (
        game.settings.rounds === 'open_ended'
          ? !command.finishRounds
          : round.number < game.settings.plannedRounds
      )
        game.rounds.push({
          number: round.number + 1,
          status: 'open',
          kind: 'regular',
          subjects: activeSubjectIds(game),
        });
      break;
    }
    case 'tiebreak': {
      ensure(
        game.settings.rounds !== 'none' && !currentRound(game),
        'round_open',
        'Close the current round before a tiebreak.',
      );
      const leaders = calculatedResult(game).winners;
      ensure(leaders.length > 1, 'not_tied', 'A tiebreak requires tied leaders.');
      game.rounds.push({
        number: (game.rounds.at(-1)?.number ?? 0) + 1,
        status: 'open',
        kind: 'tiebreak',
        subjects: command.scope === 'tied_leaders' ? leaders : activeSubjectIds(game),
      });
      break;
    }
    case 'settings': {
      ensure(
        !command.patch.primaryTrackerId ||
          game.trackers.some((tracker) => tracker.id === command.patch.primaryTrackerId),
        'invalid_tracker',
        'Choose a tracker in this game.',
      );
      game.settings = settingsSchema.parse({ ...game.settings, ...command.patch });
      if (
        game.settings.rounds === 'fixed' &&
        !currentRound(game) &&
        (game.rounds.at(-1)?.number ?? 0) < game.settings.plannedRounds
      )
        game.rounds.push({
          number: (game.rounds.at(-1)?.number ?? 0) + 1,
          status: 'open',
          kind: 'regular',
          subjects: activeSubjectIds(game),
        });
      break;
    }
    case 'pause':
      game.paused = command.paused;
      break;
    case 'confirm':
      confirmResult(game, operation, command);
      break;
    case 'reopen':
      game.lifecycle = 'active';
      if (game.confirmations.at(-1)) game.confirmations.at(-1)!.reopenedAt = operation.at;
      break;
    case 'share':
      game.shared = true;
      game.invitation = command.code;
      break;
    case 'rotate_invitation':
      ensure(game.shared, 'not_shared', 'Share this game first.');
      game.invitation = command.code;
      break;
    case 'join':
      joinGame(game, actor, operation, command);
      break;
    case 'review_join': {
      const request = game.requests.find((item) => item.id === command.requestId);
      ensure(
        request?.status === 'pending',
        'not_pending',
        'This join request has already been reviewed.',
      );
      request.status = command.approve ? 'approved' : 'rejected';
      if (command.approve)
        admit(
          game,
          request.identityId,
          request.name,
          request.role,
          request.claimPlayerId,
          operation.id,
          command.teamId,
        );
      break;
    }
    case 'add_player':
      addPlayer(game, command.name, operation.id, command.teamId);
      break;
    case 'remove_player': {
      ensure(host, 'forbidden', 'Only the host can remove a player.');
      ensure(
        game.lifecycle === 'active',
        'game_finished',
        'Players can only be removed from an ongoing game.',
      );
      const player = findPlayer(game, command.playerId);
      game.players = game.players.filter((item) => item.id !== player.id);
      game.scores = game.scores.filter((score) => score.subjectId !== player.id);
      for (const round of game.rounds)
        round.subjects = round.subjects.filter((subjectId) => subjectId !== player.id);
      for (const team of game.teams) if (team.submitterId === player.id) team.submitterId = null;
      for (const member of game.members)
        if (member.playerId === player.id) {
          member.playerId = null;
          if (member.role !== 'host') member.role = 'spectator';
        }
      break;
    }
    case 'add_team': {
      ensure(
        game.settings.gameType === 'team',
        'not_team_game',
        'This game scores individual players.',
      );
      const joinedRound = currentRound(game)?.number ?? (game.rounds.at(-1)?.number ?? 0) + 1;
      game.teams.push({
        id: operation.id + ':team',
        name: command.name,
        status: 'active',
        submitterId: null,
        joinedRound,
        eligible: joinedRound <= 1,
        eliminated: false,
      });
      currentRound(game)?.subjects.push(operation.id + ':team');
      break;
    }
    case 'assign_team': {
      const player = findPlayer(game, command.playerId);
      ensure(
        game.settings.gameType === 'team',
        'not_team_game',
        'This game scores individual players.',
      );
      ensure(
        command.teamId === null || game.teams.some((team) => team.id === command.teamId),
        'invalid_team',
        'Choose an existing team.',
      );
      for (const team of game.teams) if (team.submitterId === player.id) team.submitterId = null;
      player.teamId = command.teamId;
      break;
    }
    case 'team': {
      const team = game.teams.find((item) => item.id === command.teamId);
      ensure(team, 'invalid_team', 'Choose an existing team.');
      if (!host) {
        ensure(
          command.name !== undefined || command.color !== undefined,
          'forbidden',
          'Only the host can change team settings.',
        );
        ensure(
          command.eligible === undefined,
          'forbidden',
          'Only the host can change team settings.',
        );
        if (command.name !== undefined || command.color !== undefined) {
          ensure(
            game.members.some((member) => {
              if (member.identityId !== actor.identityId || !member.playerId) return false;
              return game.players.some(
                (player) => player.id === member.playerId && player.teamId === team.id,
              );
            }),
            'forbidden',
            command.name !== undefined
              ? 'You can only rename a team you belong to.'
              : 'You can only change the color of a team you belong to.',
          );
        }
      }
      if (command.name) team.name = command.name;
      if (command.color !== undefined) team.color = command.color;
      if (command.eligible !== undefined) team.eligible = command.eligible;
      break;
    }
    case 'team_submitter': {
      const team = game.teams.find((item) => item.id === command.teamId);
      ensure(team, 'invalid_team', 'Choose an existing team.');
      ensure(
        command.playerId === null || findPlayer(game, command.playerId).teamId === team.id,
        'invalid_submitter',
        'The submitter must belong to this team.',
      );
      team.submitterId = command.playerId;
      break;
    }
    case 'player': {
      const player = findPlayer(game, command.playerId);
      if (!host) {
        ensure(
          game.members.some(
            (member) => member.identityId === actor.identityId && member.playerId === player.id,
          ),
          'forbidden',
          'You can only manage your own player.',
        );
        ensure(
          command.name === undefined || game.settings.allowSelfNaming,
          'forbidden',
          'Ask the host to change your name.',
        );
        ensure(
          command.eligible === undefined &&
            (command.status === undefined || command.status === 'departed'),
          'forbidden',
          'Only the host can change scoring permissions or reinstate players.',
        );
      }
      if (command.name) player.name = command.name;
      if (command.color !== undefined) player.color = command.color;
      if (command.status) player.status = command.status;
      if (command.eligible !== undefined) player.eligible = command.eligible;
      break;
    }
    case 'assign_member': {
      const member = game.members.find((item) => item.identityId === command.identityId);
      ensure(member, 'not_member', 'Choose a current game member.');
      findPlayer(game, command.playerId);
      for (const other of game.members)
        if (other.playerId === command.playerId) {
          other.playerId = null;
          if (other.role !== 'host') other.role = 'spectator';
        }
      member.playerId = command.playerId;
      if (member.role !== 'host') member.role = 'player';
      break;
    }
    case 'restore': {
      ensure(
        game.settings.allowRestoration && game.settings.winRule === 'last_standing',
        'restoration_disabled',
        'Restoration is not enabled.',
      );
      ensure(
        command.life > game.settings.threshold,
        'invalid_life',
        'Restored life must be above the elimination threshold.',
      );
      ensure(!game.paused, 'paused', 'Resume scoring before restoring life.');
      const subject = subjects(game).find((item) => item.id === command.subjectId);
      ensure(subject, 'invalid_subject', 'Choose a participant in this game.');
      const total = leaderboard(game).find((row) => row.subjectId === subject.id)!.total;
      const round = currentRound(game)?.number ?? null;
      ensure(
        game.settings.rounds === 'none' || round !== null,
        'no_open_round',
        'Open a round before restoring life.',
      );
      const previous =
        round === null
          ? undefined
          : game.scores.find(
              (score) =>
                score.subjectId === subject.id &&
                score.trackerId === game.settings.primaryTrackerId &&
                score.round === round &&
                score.status === 'confirmed',
            );
      if (round !== null && !currentRound(game)!.subjects.includes(subject.id))
        currentRound(game)!.subjects.push(subject.id);
      addScore(
        game,
        actor,
        operation,
        {
          type: 'score',
          subjectId: subject.id,
          trackerId: game.settings.primaryTrackerId,
          value: command.life - total + (previous?.value ?? 0),
          round,
        },
        previous?.id ?? null,
        false,
      );
      subject.eliminated = false;
      break;
    }
    case 'takeover':
      game.editor = { deviceId: actor.deviceId, epoch: game.editor.epoch + 1 };
      break;
  }
  updateEliminations(game);
  game.events.push({
    id: operation.id,
    at: operation.at,
    actorId: actor.identityId,
    type: command.type,
    detail: command,
  });
  game.appliedOperationIds.push(operation.id);
  game.revision++;
  return game;
}

function submitScore(
  game: Game,
  actor: Actor,
  operation: Operation,
  command: Extract<Command, { type: 'score' }>,
) {
  ensure(!game.paused, 'paused', 'Scoring is paused.');
  ensure(!game.reconciling, 'reconciling', 'The host is reconciling offline changes.');
  const host = actor.identityId === game.hostId;
  const subject = subjects(game).find((item) => item.id === command.subjectId);
  ensure(subject, 'invalid_subject', 'Choose a scoring participant.');
  ensure(
    game.trackers.some((tracker) => tracker.id === command.trackerId),
    'invalid_tracker',
    'Choose a tracker in this game.',
  );
  ensure(subject.status !== 'departed', 'departed', 'Reinstate this participant before scoring.');
  ensure(
    game.settings.winRule !== 'last_standing' || !subject.eliminated || host,
    'eliminated',
    'This participant is eliminated.',
  );
  const round =
    game.settings.rounds === 'none' ? null : (command.round ?? currentRound(game)?.number);
  ensure(round !== undefined, 'no_open_round', 'There is no open round.');
  if (round !== null) {
    const played = game.rounds.find((item) => item.number === round);
    ensure(played, 'invalid_round', 'Choose an existing round.');
    ensure(
      played.subjects.includes(subject.id) || (host && round < subject.joinedRound),
      'not_playing',
      'This participant is not playing in that round.',
    );
  }
  let replacesId = command.replacesId ?? null;
  if (round !== null && !replacesId)
    replacesId =
      game.scores.findLast(
        (score) =>
          score.subjectId === subject.id &&
          score.trackerId === command.trackerId &&
          score.round === round &&
          (score.status === 'pending' || score.status === 'confirmed'),
      )?.id ?? null;
  const previous = replacesId ? game.scores.find((score) => score.id === replacesId) : undefined;
  if (replacesId)
    ensure(
      previous &&
        previous.subjectId === subject.id &&
        previous.trackerId === command.trackerId &&
        previous.round === round &&
        (previous.status === 'confirmed' || previous.status === 'pending'),
      'invalid_correction',
      'Correct the latest active entry for this score.',
    );
  let pending = false;
  if (!host) {
    ensure(
      game.settings.scoringMode !== 'host_only',
      'forbidden',
      'Only the host can submit scores.',
    );
    const places = game.members
      .filter((item) => item.identityId === actor.identityId)
      .map((member) => member.playerId);
    const player =
      game.players.find(
        (item) =>
          places.includes(item.id) &&
          (game.settings.gameType === 'individual'
            ? item.id === subject.id
            : item.teamId === subject.id),
      ) ?? game.players.find((item) => places.includes(item.id));
    ensure(player?.status === 'active', 'forbidden', 'This membership cannot submit scores.');
    ensure(
      game.settings.gameType === 'individual'
        ? player.id === subject.id
        : player.teamId === subject.id &&
            game.teams.some((team) => team.id === subject.id && team.submitterId === player.id),
      'forbidden',
      'Submit only for yourself or your designated team.',
    );
    const latest = game.scores.findLast(
      (score) =>
        score.actorId === actor.identityId &&
        score.subjectId === subject.id &&
        score.trackerId === command.trackerId &&
        score.status === 'confirmed',
    );
    const open = round === null || currentRound(game)?.number === round;
    pending =
      previous?.status === 'pending' ||
      game.settings.scoringMode === 'approval_required' ||
      (!open && !game.settings.allowOlderEdits) ||
      (!!previous && previous.source === 'host') ||
      (!!previous &&
        previous.status === 'confirmed' &&
        previous.id !== latest?.id &&
        !game.settings.allowOlderEdits);
    if (previous?.status === 'pending')
      ensure(
        previous.actorId === actor.identityId,
        'pending_scores',
        'Another submission is awaiting review.',
      );
  }
  addScore(game, actor, operation, { ...command, round }, replacesId, pending);
}

function addScore(
  game: Game,
  actor: Actor,
  operation: Operation,
  command: Extract<Command, { type: 'score' }>,
  replacesId: string | null,
  pending: boolean,
  suffix = '',
  source?: Score['source'],
) {
  const previous = game.scores.find((item) => item.id === replacesId);
  const root = previous?.status === 'pending' ? previous.replacesId : replacesId;
  if (previous?.status === 'pending') previous.status = 'superseded';
  const score: Score = {
    id: operation.id + suffix,
    subjectId: command.subjectId,
    trackerId: command.trackerId,
    round: command.round ?? null,
    value: command.value,
    status: pending ? 'pending' : 'confirmed',
    actorId: actor.identityId,
    source: source ?? (actor.identityId === game.hostId ? 'host' : 'player'),
    at: operation.at,
    replacesId: root,
    operationId: operation.id,
    offline: operation.offline,
  };
  if (!pending) confirmScore(game, score);
  game.scores.push(score);
}
function confirmScore(game: Game, score: Score) {
  if (score.replacesId) {
    const original = game.scores.find((item) => item.id === score.replacesId);
    ensure(
      original?.status === 'confirmed',
      'stale_correction',
      'The original score has changed. Review the newer value first.',
    );
    original.status = 'superseded';
  }
  // A host's decision closes competing proposals for the same score slot.
  for (const other of game.scores)
    if (
      other.status === 'pending' &&
      other.id !== score.id &&
      ((score.round !== null &&
        other.subjectId === score.subjectId &&
        other.trackerId === score.trackerId &&
        other.round === score.round) ||
        (score.replacesId && other.replacesId === score.replacesId))
    )
      other.status = 'rejected';
  score.status = 'confirmed';
}
function confirmResult(
  game: Game,
  operation: Operation,
  command: Extract<ParsedCommand, { type: 'confirm' }>,
) {
  const pending = game.scores.filter((score) => score.status === 'pending');
  ensure(
    !pending.length || command.rejectPending,
    'pending_scores',
    'Finishing rejects pending submissions and corrections.',
    pending.length,
  );
  if (game.settings.rounds !== 'none') {
    ensure(
      !currentRound(game) || command.basis === 'no_winner',
      'round_open',
      'Close the round before confirming the result.',
    );
    ensure(
      game.settings.rounds !== 'fixed' ||
        game.rounds.length >= game.settings.plannedRounds ||
        command.basis === 'no_winner',
      'rounds_remaining',
      'Play the planned rounds before confirming.',
    );
  }
  let result = calculatedResult(game);
  if (command.basis === 'highest_score' || command.basis === 'first_at_highest') {
    ensure(
      game.settings.winRule === 'target' && game.settings.rounds === 'none',
      'invalid_result',
      'This result choice is only available in a target race.',
    );
    const rows = leaderboard(game).filter((row) => row.eligible);
    const top = Math.max(...rows.map((row) => row.total));
    const leaders = rows.filter((row) => row.total === top).map((row) => row.subjectId);
    result =
      command.basis === 'highest_score'
        ? { winners: leaders, uncertain: false, reason: 'Highest score' }
        : firstArrival(game, top, leaders);
  }
  let winners = result.winners;
  if (command.basis === 'no_winner') winners = [];
  else if (result.uncertain) {
    ensure(
      command.basis === 'uncertain_order' &&
        command.winners?.length &&
        command.winners.every((id) => result.winners.includes(id)),
      'uncertain_result',
      'Choose the winner or co-winners from the uncertain arrivals.',
    );
    winners = [...new Set(command.winners)];
  } else {
    ensure(command.basis !== 'uncertain_order', 'invalid_result', 'Arrival order is known.');
    ensure(
      !command.winners ||
        (command.winners.length === winners.length &&
          command.winners.every((id) => winners.includes(id))),
      'invalid_result',
      'Correct the scores to change the calculated winners.',
    );
    ensure(winners.length, 'no_calculated_winner', 'Continue playing or confirm no winner.');
  }
  for (const score of pending) score.status = 'rejected';
  if (command.basis === 'no_winner' && currentRound(game)) currentRound(game)!.status = 'closed';
  game.confirmations.push({ id: operation.id, at: operation.at, winners, basis: command.basis });
  game.lifecycle = 'confirmed';
}
function joinGame(
  game: Game,
  actor: Actor,
  operation: Operation,
  command: Extract<Command, { type: 'join' }>,
) {
  ensure(
    game.shared && command.code.toUpperCase() === game.invitation,
    'invalid_invitation',
    'This invitation is no longer valid.',
  );
  if (canRead(game, actor.identityId)) return;
  const claim =
    command.role === 'player' && command.claimPlayerId
      ? findPlayer(game, command.claimPlayerId)
      : undefined;
  const alreadyClaimed = Boolean(
    claim && game.members.some((member) => member.playerId === claim.id),
  );
  ensure(
    game.settings.joinPolicy !== 'closed',
    'joining_closed',
    'This game is closed to new entrants.',
  );
  ensure(
    !game.requests.some(
      (request) => request.identityId === actor.identityId && request.status === 'pending',
    ),
    'pending_join',
    'Your request is awaiting host approval.',
  );
  if (game.settings.joinPolicy === 'approval_required' || alreadyClaimed)
    game.requests.push({
      id: operation.id,
      identityId: actor.identityId,
      name: command.name,
      role: command.role,
      claimPlayerId: claim?.id ?? null,
      status: 'pending',
    });
  else admit(game, actor.identityId, command.name, command.role, claim?.id ?? null, operation.id);
}
function admit(
  game: Game,
  identityId: string,
  name: string,
  role: 'player' | 'spectator',
  claimPlayerId: string | null,
  seed: string,
  teamId?: string,
) {
  const playerId =
    role === 'spectator' ? null : (claimPlayerId ?? addPlayer(game, name, seed, teamId).id);
  if (playerId)
    for (const member of game.members)
      if (member.playerId === playerId) {
        member.playerId = null;
        if (member.role !== 'host') member.role = 'spectator';
      }
  const existing = game.members.find((member) => member.identityId === identityId);
  if (existing) {
    existing.role = role;
    existing.playerId = playerId;
  } else game.members.push({ identityId, role, playerId });
}
function addPlayer(game: Game, name: string, seed: string, teamId?: string): Player {
  ensure(
    !teamId || (game.settings.gameType === 'team' && game.teams.some((team) => team.id === teamId)),
    'invalid_team',
    'Choose a team in this game.',
  );
  const joinedRound = currentRound(game)?.number ?? (game.rounds.at(-1)?.number ?? 0) + 1;
  const player: Player = {
    id: seed + ':player',
    name,
    status: 'active',
    teamId: teamId ?? null,
    joinedRound,
    eligible: joinedRound <= 1,
    eliminated: false,
  };
  game.players.push(player);
  if (game.settings.gameType === 'individual') currentRound(game)?.subjects.push(player.id);
  return player;
}
function findPlayer(game: Game, playerId: string) {
  const player = game.players.find((item) => item.id === playerId);
  ensure(player, 'invalid_player', 'Choose a player in this game.');
  return player;
}
function activeSubjectIds(game: Game) {
  return subjects(game)
    .filter(
      (subject) =>
        subject.status !== 'departed' &&
        !(game.settings.winRule === 'last_standing' && subject.eliminated),
    )
    .map((subject) => subject.id);
}
function updateEliminations(game: Game) {
  if (game.settings.winRule !== 'last_standing') return;
  const rows = leaderboard(game);
  for (const subject of subjects(game))
    if (
      (rows.find((row) => row.subjectId === subject.id)?.total ?? Infinity) <=
      game.settings.threshold
    )
      subject.eliminated = true;
}
export function previewSettings(
  game: Game,
  patch: Extract<Command, { type: 'settings' }>['patch'],
) {
  const preview = structuredClone(game);
  preview.settings = settingsSchema.parse({ ...game.settings, ...patch });
  updateEliminations(preview);
  return {
    result: calculatedResult(preview),
    newlyEliminated: subjects(preview)
      .filter(
        (subject) =>
          subject.eliminated && !subjects(game).find((old) => old.id === subject.id)?.eliminated,
      )
      .map((subject) => subject.name),
  };
}
