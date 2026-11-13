import { useEffect, useState } from 'react';
import { Alert, Modal, ScrollView, Share, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import QRCode from 'react-native-qrcode-svg';
import {
  calculatedResult,
  canSubmitFor,
  currentRound,
  GameError,
  leaderboard,
  missingRoundScores,
  roundValue,
  subjects,
  type Command,
  type Game,
  type ReconciliationPlan,
  type Resolution,
  type Score,
} from '@tallywise/domain';
import { setupFromGame, type SavedGame } from '@tallywise/client';
import type { Runtime } from './runtime';
import {
  Button,
  Card,
  Choices,
  colors,
  ErrorText,
  Field,
  integerInput,
  message,
  styles,
} from './ui';
import { Controls } from './Controls';

export function GameScreen({
  runtime,
  gameId,
  online,
  onBack,
}: {
  runtime: Runtime;
  gameId: string;
  online: boolean;
  onBack: () => void;
}) {
  const [record, setRecord] = useState<SavedGame | null>(null);
  const [tab, setTab] = useState('scores');
  const [error, setError] = useState<string | null>(null);
  const [editing, setEditing] = useState<{
    subjectId: string;
    score?: Score;
    roundNumber?: number;
  } | null>(null);
  const [plan, setPlan] = useState<ReconciliationPlan | null>(null);
  const [hostSeen, setHostSeen] = useState<string | null>(null);
  const refresh = async () => {
    try {
      setRecord(await runtime.sessions.resume(gameId));
    } catch (error) {
      setError(message(error));
    }
  };
  useEffect(() => {
    void refresh();
    return runtime.sessions.subscribe(() => {
      void refresh();
    });
  }, [gameId, runtime]);
  useEffect(() => {
    if (!record || record.cloud || !runtime.client || !online) return;
    void runtime.client.auth
      .getSession()
      .then(async ({ data }) => {
        if (
          data.session &&
          !data.session.user.is_anonymous &&
          record.game.hostId === data.session.user.id
        )
          await runtime.sessions.backup(gameId);
      })
      .catch((error) => setError(message(error)));
  }, [gameId, record?.game.id, record?.cloud, runtime, online]);
  useEffect(() => {
    if ((!record?.game.shared && !record?.cloud) || !runtime.remote || !online) return;
    let stopped = false;
    const sync = async () => {
      try {
        const pending = await runtime.sessions.sync(gameId);
        if (!stopped) setPlan(pending);
        const presence = await runtime
          .client!.from('game_presence')
          .select('last_seen')
          .eq('game_id', gameId)
          .maybeSingle();
        if (!stopped) setHostSeen(presence.data?.last_seen ?? null);
        const saved = await runtime.sessions.resume(gameId);
        if (saved.game.hostId === runtime.sessions.actor.identityId)
          await runtime.client!.rpc('host_heartbeat', {
            game_key: gameId,
            device_id: runtime.sessions.actor.deviceId,
            editor_epoch: saved.game.editor.epoch,
          });
      } catch (error) {
        if (!stopped) setError(message(error));
      }
    };
    void sync();
    const timer = setInterval(() => {
      void sync();
    }, 12000);
    const unsubscribe = runtime.remote.subscribe(gameId, () => {
      void sync();
    });
    return () => {
      stopped = true;
      clearInterval(timer);
      unsubscribe();
    };
  }, [gameId, record?.game.shared, record?.cloud, runtime, online]);
  if (!record)
    return (
      <View style={styles.content}>
        <Text style={styles.body}>Opening your game…</Text>
        <ErrorText error={error} />
        <Button title="Back" onPress={onBack} />
      </View>
    );
  const game = record.game;
  const host = game.hostId === runtime.sessions.actor.identityId;
  const round = currentRound(game);
  const result = calculatedResult(game);
  const rows = leaderboard(game);
  const confirmed = game.confirmations.at(-1);
  async function run(task: () => Promise<unknown>) {
    setError(null);
    try {
      await task();
    } catch (error) {
      setError(message(error));
    }
  }
  async function dispatch(command: Command) {
    await runtime.sessions.dispatch(gameId, command, { offline: !online });
    if ((game.shared || record!.cloud) && online) setPlan(await runtime.sessions.sync(gameId));
  }
  async function advance() {
    const missing = missingRoundScores(game);
    if (game.scores.some((score) => score.round === round?.number && score.status === 'pending')) {
      setTab('review');
      setError('Review pending scores before closing this round.');
      return;
    }
    if (missing.length)
      Alert.alert(
        'Missing round scores',
        `${missing.map((id) => rows.find((row) => row.subjectId === id)?.name).join(', ')} still need a score. Continue records an explicit zero for each.`,
        [
          { text: 'Keep round open', style: 'cancel' },
          {
            text: 'Record zeros & close',
            onPress: () => {
              void run(() => dispatch({ type: 'advance', fillMissing: true }));
            },
          },
        ],
      );
    else await run(() => dispatch({ type: 'advance', fillMissing: false, finishRounds: false }));
  }
  const mayScore = (subjectId: string) =>
    canSubmitFor(game, runtime.sessions.actor.identityId, subjectId);
  const invitationUrl = process.env.EXPO_PUBLIC_JOIN_URL
    ? `${process.env.EXPO_PUBLIC_JOIN_URL}/?code=${game.invitation}`
    : `tallywise://join?code=${game.invitation}`;
  return (
    <>
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <View style={styles.between}>
          <Button title="‹ My games" small secondary onPress={onBack} />
          <Text style={styles.label}>{game.shared ? 'Shared table' : 'On this device'}</Text>
        </View>
        <Text style={styles.title}>{game.name}</Text>
        <View style={styles.row}>
          <View style={styles.pill}>
            <Text style={styles.muted}>
              {game.lifecycle === 'confirmed'
                ? 'Finished'
                : game.paused
                  ? 'Paused'
                  : round
                    ? `Round ${round.number}${game.settings.rounds === 'fixed' ? ` of ${game.settings.plannedRounds}` : ''}`
                    : 'In play'}
            </Text>
          </View>
          <Text style={styles.muted}>
            {game.settings.winRule.replaceAll('_', ' ')} ·{' '}
            {game.trackers.find((tracker) => tracker.id === game.settings.primaryTrackerId)?.name}
          </Text>
        </View>
        {!online && (
          <Card style={{ backgroundColor: '#F5DFC3' }}>
            <Text style={styles.body}>{host ? 'Offline? Keep playing.' : 'You’re offline.'}</Text>
            <Text style={styles.muted}>
              {host
                ? 'Your changes save on this device and sync when you reconnect.'
                : 'These are the last synced scores. Reconnect to submit.'}
            </Text>
          </Card>
        )}
        {game.shared && !host && (!hostSeen || Date.now() - Date.parse(hostSeen) > 35000) && (
          <Card>
            <Text style={styles.body}>Host is offline</Text>
            <Text style={styles.muted}>
              Showing the last host-synced round and settings.{' '}
              {online ? 'You can still submit under these settings.' : ''}
            </Text>
          </Card>
        )}
        {record.queue.length > 0 && (game.shared || record.cloud) && (
          <Text style={styles.muted}>{record.queue.length} changes waiting to sync</Text>
        )}
        {!!record.reviewQueue?.length && (
          <Card>
            <Text style={styles.heading}>Changes from an earlier editor</Text>
            <Text style={styles.muted}>
              These were retained after takeover. Review the values and record any corrections you
              want to keep.
            </Text>
            {record.reviewQueue.map((operation) => (
              <Text key={operation.id} selectable style={styles.muted}>
                {new Date(operation.at).toLocaleString()} ·{' '}
                {describeRetainedChange(game, operation.command)}
              </Text>
            ))}
          </Card>
        )}
        <ErrorText error={error ?? record.syncError} />
        {plan && (
          <Reconciliation
            game={game}
            plan={plan}
            onResolve={(decisions) =>
              run(async () => {
                await runtime.sessions.resolve(gameId, decisions);
                setPlan(null);
              })
            }
          />
        )}
        {game.lifecycle === 'confirmed' && confirmed && (
          <Card style={{ backgroundColor: colors.green }}>
            <Text style={styles.label}>Result confirmed</Text>
            <Text style={styles.heading}>
              {confirmed.winners.length
                ? confirmed.winners
                    .map((id) => rows.find((row) => row.subjectId === id)?.name)
                    .join(' & ') + (confirmed.winners.length > 1 ? ' are co-winners' : ' wins!')
                : 'No winner recorded'}
            </Text>
            {host && (
              <Button
                title="Reopen game"
                secondary
                onPress={() => run(() => dispatch({ type: 'reopen' }))}
              />
            )}
          </Card>
        )}
        <Choices
          label="At the table"
          value={tab}
          onChange={setTab}
          options={[
            { value: 'scores', label: 'Scores' },
            { value: 'history', label: 'History' },
            ...(host
              ? [
                  {
                    value: 'review',
                    label: `Review${game.scores.some((score) => score.status === 'pending') ? ' •' : ''}`,
                  },
                  { value: 'controls', label: 'Controls' },
                ]
              : []),
          ]}
        />
        {tab === 'scores' && (
          <>
            {rows.map((row, index) => (
              <Card
                key={row.subjectId}
                style={
                  row.subjectId === result.winners[0]
                    ? { borderColor: '#9DAF9C', backgroundColor: '#EDF2E9' }
                    : undefined
                }
              >
                <View style={styles.between}>
                  <View style={[styles.row, { flex: 1 }]}>
                    <Text style={[styles.muted, { fontSize: 18, minWidth: 24 }]}>
                      {String(index + 1).padStart(2, '0')}
                    </Text>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.heading}>{row.name}</Text>
                      <Text style={styles.muted}>
                        {row.status === 'departed'
                          ? 'Departed'
                          : row.eliminated && game.settings.winRule === 'last_standing'
                            ? 'Eliminated'
                            : !row.eligible
                              ? 'Late entry · not result-eligible'
                              : result.winners.includes(row.subjectId)
                                ? result.uncertain
                                  ? 'Arrival needs review'
                                  : 'Calculated leader'
                                : row.status === 'view_only'
                                  ? 'View-only player'
                                  : 'In play'}
                      </Text>
                    </View>
                  </View>
                  <Text
                    style={{
                      fontSize: 42,
                      fontWeight: '600',
                      color: colors.ink,
                      letterSpacing: -2,
                    }}
                  >
                    {row.total}
                  </Text>
                </View>
                {game.trackers.length > 1 && (
                  <View style={styles.row}>
                    {game.trackers
                      .filter((tracker) => tracker.id !== game.settings.primaryTrackerId)
                      .map((tracker) => (
                        <Text key={tracker.id} style={styles.muted}>
                          {tracker.name}: {row.totals[tracker.id]}
                        </Text>
                      ))}
                  </View>
                )}
                {game.lifecycle === 'active' &&
                  !game.paused &&
                  !game.reconciling &&
                  mayScore(row.subjectId) &&
                  row.status !== 'departed' &&
                  !(row.eliminated && game.settings.winRule === 'last_standing') && (
                    <Button
                      title="+ Record score"
                      secondary
                      small
                      onPress={() => setEditing({ subjectId: row.subjectId })}
                    />
                  )}
              </Card>
            ))}
            {game.scores.some((score) => score.status === 'pending') && (
              <Card>
                <Text style={styles.heading}>Provisional leaderboard</Text>
                <Text style={styles.muted}>
                  Includes the latest pending submissions. These totals are not official.
                </Text>
                {leaderboard(game, true).map((row) => (
                  <View key={row.subjectId} style={styles.between}>
                    <Text style={styles.body}>{row.name}</Text>
                    <Text style={styles.heading}>{row.total}</Text>
                  </View>
                ))}
              </Card>
            )}
            {host && game.lifecycle === 'active' && (
              <>
                {round && (
                  <Button
                    title={
                      game.settings.rounds === 'fixed' &&
                      round.number >= game.settings.plannedRounds
                        ? 'Close final round'
                        : 'Close round & continue →'
                    }
                    onPress={advance}
                    disabled={game.paused}
                  />
                )}
                {round && game.settings.rounds === 'open_ended' && (
                  <Button
                    title="Close this round & finish scoring"
                    secondary
                    disabled={game.paused}
                    onPress={() => {
                      const missing = missingRoundScores(game);
                      Alert.alert(
                        'Close the last round?',
                        missing.length
                          ? `Record zero for ${missing.map((id) => rows.find((row) => row.subjectId === id)?.name).join(', ')} and close this round?`
                          : 'Close this round and review the result?',
                        [
                          { text: 'Cancel', style: 'cancel' },
                          {
                            text: 'Close round',
                            onPress: () => {
                              void run(() =>
                                dispatch({
                                  type: 'advance',
                                  fillMissing: true,
                                  finishRounds: true,
                                }),
                              );
                            },
                          },
                        ],
                      );
                    }}
                  />
                )}
                {!round && game.settings.rounds !== 'none' && result.winners.length > 1 && (
                  <View style={styles.row}>
                    <Button
                      title="Tiebreak: leaders"
                      secondary
                      onPress={() =>
                        run(() => dispatch({ type: 'tiebreak', scope: 'tied_leaders' }))
                      }
                    />
                    <Button
                      title="Tiebreak: everyone"
                      secondary
                      onPress={() => run(() => dispatch({ type: 'tiebreak', scope: 'all_active' }))}
                    />
                  </View>
                )}
                <FinishGame game={game} onConfirm={(command) => run(() => dispatch(command))} />
              </>
            )}
          </>
        )}
        {tab === 'history' && (
          <>
            {game.rounds.length > 0 && (
              <Card>
                <Text style={styles.heading}>Round record</Text>
                {game.rounds.map((item) => (
                  <View key={item.number} style={{ gap: 6 }}>
                    <Text style={styles.label}>
                      Round {item.number} · {item.status}
                    </Text>
                    {subjects(game).map((subject) => (
                      <View key={subject.id} style={styles.between}>
                        <Text style={[styles.muted, { flex: 1 }]}>{subject.name}</Text>
                        <Text style={styles.body}>
                          {roundValue(
                            game,
                            subject.id,
                            game.settings.primaryTrackerId,
                            item.number,
                          ) ?? '—'}
                        </Text>
                        {host &&
                          game.lifecycle === 'active' &&
                          !game.reconciling &&
                          (item.subjects.includes(subject.id) ||
                            item.number < subject.joinedRound) &&
                          typeof roundValue(
                            game,
                            subject.id,
                            game.settings.primaryTrackerId,
                            item.number,
                          ) !== 'number' && (
                            <Button
                              title="Add score"
                              small
                              secondary
                              onPress={() =>
                                setEditing({ subjectId: subject.id, roundNumber: item.number })
                              }
                            />
                          )}
                      </View>
                    ))}
                  </View>
                ))}
              </Card>
            )}
            {!game.scores.length && (
              <Card>
                <Text style={styles.muted}>
                  The story of your game will appear here. Every score and correction stays in the
                  record.
                </Text>
              </Card>
            )}
            {[...game.scores].reverse().map((score) => (
              <Card key={score.id}>
                <View style={styles.between}>
                  <Text style={styles.heading}>
                    {rows.find((row) => row.subjectId === score.subjectId)?.name}
                  </Text>
                  <Text style={styles.heading}>
                    {score.value >= 0 ? '+' : ''}
                    {score.value}
                  </Text>
                </View>
                <Text style={styles.muted}>
                  {game.trackers.find((tracker) => tracker.id === score.trackerId)?.name}
                  {score.round ? ` · Round ${score.round}` : ''} · {score.status}
                  {score.replacesId ? ' · Correction' : ''}
                </Text>
                <Text style={styles.muted}>
                  {new Date(score.at).toLocaleString()} · {score.source}
                  {score.offline ? ' · Offline' : ''}
                </Text>
                {game.lifecycle === 'active' &&
                  (host ||
                    (mayScore(score.subjectId) &&
                      score.actorId === runtime.sessions.actor.identityId)) &&
                  (score.status === 'confirmed' || score.status === 'pending') && (
                    <Button
                      title={score.status === 'pending' ? 'Revise submission' : 'Correct score'}
                      small
                      secondary
                      onPress={() => setEditing({ subjectId: score.subjectId, score })}
                    />
                  )}
              </Card>
            ))}
            {game.confirmations.map((confirmation, index) => (
              <Card key={confirmation.id}>
                <Text style={styles.label}>Result confirmation {index + 1}</Text>
                <Text style={styles.body}>
                  {confirmation.winners
                    .map((id) => rows.find((row) => row.subjectId === id)?.name)
                    .join(' & ') || 'No winner'}
                </Text>
                <Text style={styles.muted}>
                  {new Date(confirmation.at).toLocaleString()}
                  {confirmation.reopenedAt ? ' · Reopened' : ''}
                </Text>
              </Card>
            ))}
            {game.events
              .filter((event) => !['score', 'review', 'confirm'].includes(event.type))
              .slice()
              .reverse()
              .map((event) => (
                <Text key={event.id} style={styles.muted}>
                  {event.type.replaceAll('_', ' ')} · {new Date(event.at).toLocaleString()}
                </Text>
              ))}
          </>
        )}
        {tab === 'review' && host && (
          <>
            {!game.scores.some((score) => score.status === 'pending') &&
              !game.requests.some((request) => request.status === 'pending') && (
                <Card>
                  <Text style={styles.heading}>All caught up.</Text>
                  <Text style={styles.muted}>
                    New submissions and join requests will appear here.
                  </Text>
                </Card>
              )}
            {game.scores
              .filter((score) => score.status === 'pending')
              .map((score) => (
                <Card key={score.id}>
                  <Text style={styles.label}>
                    {score.replacesId ? 'Correction request' : 'Score submission'}
                  </Text>
                  <Text style={styles.heading}>
                    {rows.find((row) => row.subjectId === score.subjectId)?.name}:{' '}
                    {score.value >= 0 ? '+' : ''}
                    {score.value}
                  </Text>
                  <Text style={styles.muted}>
                    {game.trackers.find((tracker) => tracker.id === score.trackerId)?.name}
                    {score.round ? ` · Round ${score.round}` : ''}
                  </Text>
                  <Text style={styles.muted}>
                    Earlier revisions:{' '}
                    {game.scores
                      .filter(
                        (item) =>
                          item.subjectId === score.subjectId &&
                          item.trackerId === score.trackerId &&
                          item.round === score.round &&
                          item.status === 'superseded' &&
                          item.actorId === score.actorId,
                      )
                      .map((item) => item.value)
                      .join(', ') || 'None'}
                  </Text>
                  <View style={styles.row}>
                    <Button
                      title="Approve"
                      onPress={() =>
                        run(() => dispatch({ type: 'review', scoreId: score.id, approve: true }))
                      }
                    />
                    <Button
                      title="Reject"
                      secondary
                      onPress={() =>
                        run(() => dispatch({ type: 'review', scoreId: score.id, approve: false }))
                      }
                    />
                  </View>
                </Card>
              ))}
            {game.requests
              .filter((request) => request.status === 'pending')
              .map((request) => (
                <Card key={request.id}>
                  <Text style={styles.label}>
                    {request.claimPlayerId
                      ? 'Player place claim · host confirmation'
                      : 'Join request'}
                  </Text>
                  <Text style={styles.heading}>{request.name}</Text>
                  <Text style={styles.muted}>
                    {request.role}
                    {request.claimPlayerId
                      ? ' · Approval transfers this place and its scoring permission.'
                      : ''}
                  </Text>
                  <View style={styles.row}>
                    <Button
                      title="Admit"
                      onPress={() =>
                        run(() =>
                          dispatch({ type: 'review_join', requestId: request.id, approve: true }),
                        )
                      }
                    />
                    <Button
                      title="Decline"
                      secondary
                      onPress={() =>
                        run(() =>
                          dispatch({ type: 'review_join', requestId: request.id, approve: false }),
                        )
                      }
                    />
                  </View>
                </Card>
              ))}
          </>
        )}
        {tab === 'controls' && host && (
          <>
            {!game.shared ? (
              <Card>
                <Text style={styles.heading}>Bring everyone to the table.</Text>
                <Text style={styles.muted}>
                  Share this game without losing a single score. Guests can join without creating an
                  account.
                </Text>
                <Button
                  title="Share this game"
                  onPress={() =>
                    run(async () => {
                      await runtime.ensureOnlineIdentity();
                      await runtime.sessions.publish(gameId);
                    })
                  }
                />
              </Card>
            ) : (
              <Card>
                <Text style={styles.label}>Game invitation</Text>
                <View style={{ alignItems: 'center', gap: 18, padding: 12 }}>
                  <QRCode
                    value={invitationUrl}
                    size={160}
                    backgroundColor={colors.white}
                    color={colors.ink}
                  />
                  <Text selectable style={[styles.title, { letterSpacing: 4 }]}>
                    {game.invitation}
                  </Text>
                </View>
                <Text style={styles.muted}>
                  {game.lifecycle === 'confirmed'
                    ? 'Invitations are closed until this game is reopened.'
                    : 'Scan, enter the code, or share the link.'}
                </Text>
                <Button
                  title="Share invitation"
                  onPress={() =>
                    Share.share({
                      message: `Join ${game.name} on Tallywise: ${invitationUrl}\nGame code: ${game.invitation}`,
                    })
                  }
                />
                <Button
                  title="Rotate invitation"
                  secondary
                  onPress={() =>
                    run(() =>
                      dispatch({
                        type: 'rotate_invitation',
                        code: crypto
                          .randomUUID()
                          .replaceAll('-', '')
                          .slice(0, 8)
                          .toUpperCase()
                          .replaceAll('0', 'A')
                          .replaceAll('1', 'B'),
                      }),
                    )
                  }
                />
              </Card>
            )}
            <Controls
              game={game}
              actorId={runtime.sessions.actor.identityId}
              deviceId={runtime.sessions.actor.deviceId}
              dispatch={(command) => run(() => dispatch(command))}
            />
            <Button
              title="Save this setup as a preset"
              secondary
              onPress={() =>
                run(async () => {
                  const preset = await runtime.sessions.savePreset(game.name, setupFromGame(game));
                  await runtime.saveCloudPreset(preset);
                  Alert.alert('Preset saved', 'Future games get their own copy of this setup.');
                })
              }
            />
          </>
        )}
        {!host && game.lifecycle === 'active' && game.settings.allowSelfNaming && (
          <SelfRename
            game={game}
            identityId={runtime.sessions.actor.identityId}
            dispatch={(command) => run(() => dispatch(command))}
          />
        )}
        {!host && (
          <Button
            title="Leave this game"
            secondary
            onPress={() =>
              run(async () => {
                const member = game.members.find(
                  (item) => item.identityId === runtime.sessions.actor.identityId,
                );
                if (member?.playerId)
                  await dispatch({ type: 'player', playerId: member.playerId, status: 'departed' });
                onBack();
              })
            }
          />
        )}
      </ScrollView>
      {editing && (
        <ScoreEditor
          game={game}
          subjectId={editing.subjectId}
          score={editing.score}
          roundNumber={editing.roundNumber}
          onClose={() => setEditing(null)}
          onSubmit={async (command) => {
            await dispatch(command);
            setEditing(null);
          }}
        />
      )}
    </>
  );
}

function describeRetainedChange(game: Game, command: Command): string {
  if (command.type === 'score') {
    const participant =
      subjects(game).find((subject) => subject.id === command.subjectId)?.name ?? 'Participant';
    const tracker = game.trackers.find((item) => item.id === command.trackerId)?.name ?? 'Score';
    return `${participant}: ${command.value >= 0 ? '+' : ''}${command.value} ${tracker}${command.round ? ` in round ${command.round}` : ''}`;
  }
  if (command.type === 'pause') return command.paused ? 'Paused scoring' : 'Resumed scoring';
  if (command.type === 'add_player') return `Added player ${command.name}`;
  if (command.type === 'add_team') return `Added team ${command.name}`;
  if (command.type === 'player')
    return `Updated ${game.players.find((player) => player.id === command.playerId)?.name ?? 'a player'}${command.name ? ` to ${command.name}` : command.status ? `: ${command.status.replaceAll('_', ' ')}` : ''}`;
  const labels: Partial<Record<Command['type'], string>> = {
    advance: 'Advanced the round',
    settings: 'Changed game settings',
    confirm: 'Confirmed a result',
    reopen: 'Reopened the game',
    review: 'Reviewed a submission',
    restore: 'Restored a participant',
    assign_member: 'Assigned a player place',
    assign_team: 'Changed a team assignment',
    team_submitter: 'Changed a team score submitter',
    rotate_invitation: 'Rotated the invitation',
    review_join: 'Reviewed a join request',
    share: 'Shared the game',
    team: 'Changed team eligibility',
    tiebreak: 'Started a tiebreak round',
  };
  return labels[command.type] ?? 'Updated the game';
}

function SelfRename({
  game,
  identityId,
  dispatch,
}: {
  game: Game;
  identityId: string;
  dispatch: (command: Command) => Promise<void>;
}) {
  const playerId = game.members.find((member) => member.identityId === identityId)?.playerId;
  const player = game.players.find((item) => item.id === playerId);
  const [name, setName] = useState(player?.name ?? '');
  if (!player) return null;
  return (
    <Card>
      <Field label="Your display name" value={name} onChangeText={setName} maxLength={80} />
      <Button
        title="Update my name"
        secondary
        onPress={() => dispatch({ type: 'player', playerId: player.id, name })}
      />
    </Card>
  );
}

function ScoreEditor({
  game,
  subjectId,
  score,
  roundNumber,
  onClose,
  onSubmit,
}: {
  game: Game;
  subjectId: string;
  score?: Score;
  roundNumber?: number;
  onClose: () => void;
  onSubmit: (command: Command) => Promise<void>;
}) {
  const [trackerId, setTrackerId] = useState(score?.trackerId ?? game.settings.primaryTrackerId);
  const [value, setValue] = useState(score ? String(score.value) : '');
  const [error, setError] = useState<string | null>(null);
  return (
    <Modal animationType="slide" onRequestClose={onClose}>
      <SafeAreaView style={styles.page}>
        <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
          <Button title="Cancel" secondary onPress={onClose} />
          <Text style={styles.title}>{score ? 'Make it right.' : 'Every point counts.'}</Text>
          <Text style={styles.heading}>
            {subjects(game).find((subject) => subject.id === subjectId)?.name}
          </Text>
          {(roundNumber ?? score?.round) && (
            <Text style={styles.label}>Round {roundNumber ?? score?.round}</Text>
          )}
          <Text style={styles.muted}>
            {score
              ? 'Enter the corrected signed change. The original stays in history.'
              : 'Enter a signed change, such as +5 points or -3 life, rather than a new total.'}
          </Text>
          <Choices
            label="Tracker"
            options={game.trackers
              .filter((tracker) => !score || tracker.id === score.trackerId)
              .map((tracker) => ({ value: tracker.id, label: tracker.name }))}
            value={trackerId}
            onChange={setTrackerId}
          />
          <Field
            label="Score change"
            value={value}
            onChangeText={setValue}
            keyboardType="numbers-and-punctuation"
            autoFocus
          />
          <View style={styles.row}>
            {[-10, -5, -1, 1, 5, 10].map((change) => (
              <Button
                key={change}
                title={change > 0 ? `+${change}` : String(change)}
                small
                secondary
                onPress={() => setValue(String((Number(value) || 0) + change))}
              />
            ))}
          </View>
          <ErrorText error={error} />
          <Button
            title={score ? 'Save correction' : 'Record score'}
            onPress={async () => {
              setError(null);
              try {
                await onSubmit({
                  type: 'score',
                  subjectId,
                  trackerId,
                  value: integerInput(value.replace(/^\+/, '')),
                  ...(roundNumber ? { round: roundNumber } : {}),
                  ...(score ? { replacesId: score.id, round: score.round } : {}),
                });
              } catch (error) {
                setError(error instanceof GameError ? error.message : message(error));
              }
            }}
          />
        </ScrollView>
      </SafeAreaView>
    </Modal>
  );
}

function FinishGame({
  game,
  onConfirm,
}: {
  game: Game;
  onConfirm: (command: Command) => Promise<void>;
}) {
  const [basis, setBasis] = useState<
    'calculated' | 'highest_score' | 'first_at_highest' | 'uncertain_order' | 'no_winner'
  >('calculated');
  const [winners, setWinners] = useState<string[]>([]);
  const result = calculatedResult(game);
  const [open, setOpen] = useState(false);
  if (!open)
    return <Button title="Review result & finish" secondary onPress={() => setOpen(true)} />;
  return (
    <Card>
      <Text style={styles.heading}>One for the books.</Text>
      <Text style={styles.muted}>
        {result.reason}:{' '}
        {result.winners
          .map((id) => subjects(game).find((subject) => subject.id === id)?.name)
          .join(' & ') || 'No winner yet'}
        . The host confirms when play is done.
      </Text>
      <Choices
        label="Record result"
        value={basis}
        onChange={setBasis}
        options={[
          ...(!result.uncertain
            ? [{ value: 'calculated' as const, label: 'Calculated result' }]
            : [{ value: 'uncertain_order' as const, label: 'Resolve arrival order' }]),
          ...(game.settings.winRule === 'target' && game.settings.rounds === 'none'
            ? [
                { value: 'highest_score' as const, label: 'Highest current score' },
                { value: 'first_at_highest' as const, label: 'First at highest score' },
              ]
            : []),
          { value: 'no_winner', label: 'No winner' },
        ]}
      />
      {basis === 'uncertain_order' &&
        subjects(game)
          .filter((subject) => result.winners.includes(subject.id))
          .map((subject) => (
            <Button
              key={subject.id}
              title={`${winners.includes(subject.id) ? '✓ ' : ''}${subject.name}`}
              secondary
              onPress={() =>
                setWinners(
                  winners.includes(subject.id)
                    ? winners.filter((id) => id !== subject.id)
                    : [...winners, subject.id],
                )
              }
            />
          ))}
      <Button
        title="Confirm game end"
        onPress={async () => {
          const pending = game.scores.filter((score) => score.status === 'pending').length;
          const confirm = () =>
            onConfirm({
              type: 'confirm',
              basis,
              rejectPending: true,
              ...(basis === 'uncertain_order' ? { winners } : {}),
            });
          if (pending)
            Alert.alert(
              'Reject pending submissions?',
              `${pending} pending submissions or corrections will be rejected when this game ends.`,
              [
                { text: 'Cancel', style: 'cancel' },
                {
                  text: 'Reject & finish',
                  onPress: () => {
                    void confirm();
                  },
                },
              ],
            );
          else await confirm();
        }}
      />
      <Button title="Keep playing" secondary onPress={() => setOpen(false)} />
    </Card>
  );
}

function Reconciliation({
  game,
  plan,
  onResolve,
}: {
  game: Game;
  plan: ReconciliationPlan;
  onResolve: (decisions: Record<string, Resolution>) => Promise<void>;
}) {
  const [decisions, setDecisions] = useState<Record<string, Resolution>>({});
  return (
    <Card style={{ borderColor: colors.accent }}>
      <Text style={styles.heading}>Let’s bring the scores together.</Text>
      <Text style={styles.muted}>
        New submissions pause while you review these offline differences. Both versions stay in
        history.
      </Text>
      {plan.conflicts.map((conflict) => (
        <View key={conflict.id} style={{ gap: 10 }}>
          <Text style={styles.body}>
            {subjects(game).find((subject) => subject.id === conflict.subjectId)?.name} ·{' '}
            {game.trackers.find((tracker) => tracker.id === conflict.trackerId)?.name}
            {conflict.round ? ` · Round ${conflict.round}` : ''}
          </Text>
          <Text style={styles.muted}>
            {conflict.kind === 'stale_submission'
              ? 'Submitted under settings or a round that changed offline.'
              : 'Two values for the same score.'}
          </Text>
          <Choices
            label="Keep"
            options={[
              {
                value: 'host',
                label: `This device: ${conflict.host.map((score) => score.value).join(', ') || 'No entry'}`,
              },
              {
                value: 'server',
                label: `Server: ${conflict.server.map((score) => score.value).join(', ') || 'No entry'}`,
              },
            ]}
            value={decisions[conflict.id] ?? ''}
            onChange={(value) => setDecisions({ ...decisions, [conflict.id]: value as Resolution })}
          />
        </View>
      ))}
      <Button
        title="Use all host-device values"
        secondary
        onPress={() =>
          setDecisions(Object.fromEntries(plan.conflicts.map((conflict) => [conflict.id, 'host'])))
        }
      />
      <Button
        title="Resolve & resume sync"
        disabled={plan.conflicts.some((conflict) => !decisions[conflict.id])}
        onPress={() => onResolve(decisions)}
      />
    </Card>
  );
}
