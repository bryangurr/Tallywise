import { useEffect, useRef, useState, type ComponentRef } from 'react';
import {
  ActionSheetIOS,
  Alert,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  Share,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import QRCode from 'react-native-qrcode-svg';
import { SymbolView } from 'expo-symbols';
import Constants from 'expo-constants';
import {
  calculatedResult,
  canAddScoreFor,
  canSubmitFor,
  currentRound,
  GameError,
  leaderboard,
  missingRoundScores,
  roundValue,
  scoreHistory,
  subjects,
  type Command,
  type Game,
  type ReconciliationPlan,
  type Resolution,
  type Score,
  type ScoreCardColor,
} from '@tallywise/domain';
import { setupFromGame, type SavedGame } from '@tallywise/client';
import type { Runtime } from './runtime';
import { createLatestRefresh } from './latest-refresh';
import { gameHeaderLayout } from './game-header-layout';
import {
  Button,
  Card,
  Choices,
  colors,
  ErrorText,
  Field,
  integerInput,
  KeyboardAvoidingSurface,
  message,
  SheetHandle,
  SheetHeader,
  styles,
} from './ui';
import { Controls } from './Controls';
import { BackSwipe, BackSwipeScrollView } from './BackSwipe';
import { confirmOngoingGameDeletion } from './confirm-game-deletion';
import { scoreCardBackground, scoreCardTints } from './score-card-colors';
import { VoiceReviewSheet } from './VoiceReviewSheet';
import { VoiceCaptureSheet } from './VoiceCaptureSheet';
import { interpretVoiceTranscript, type VoiceDraftRow } from './voice-score-entry';
import { interpretWithLocalModel } from './voice-model';

const voiceButtonSize = 58;
const voiceButtonMargin = 22;

function gameInvitationUrl(code: string) {
  const origin = process.env.EXPO_PUBLIC_JOIN_URL;
  const query = `code=${encodeURIComponent(code)}`;
  return origin ? `${origin.replace(/\/+$/, '')}/join/?${query}` : `tallywise://join?${query}`;
}

export function GameScreen({
  runtime,
  gameId,
  online,
  onBack,
  onRequestSignIn,
  resumeShare,
  onShareResumed,
}: {
  runtime: Runtime;
  gameId: string;
  online: boolean;
  onBack: () => void;
  onRequestSignIn: () => void;
  resumeShare: boolean;
  onShareResumed: () => void;
}) {
  const [record, setRecord] = useState<SavedGame | null>(null);
  const [tab, setTab] = useState('scores');
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [settingsTab, setSettingsTab] = useState<'people' | 'rules' | 'adjustments'>('people');
  const [podiumOpen, setPodiumOpen] = useState(false);
  const [inviteOpen, setInviteOpen] = useState(false);
  const [reviewSubject, setReviewSubject] = useState<string | null>(null);
  const [scoreDetail, setScoreDetail] = useState<Score | null>(null);
  const [finishOpen, setFinishOpen] = useState(false);
  const [joinBanner, setJoinBanner] = useState<string | null>(null);
  const [voiceEntry, setVoiceEntry] = useState<{
    sample: boolean;
    transcript: string;
    rows: VoiceDraftRow[];
    processing?: boolean;
    interpretationError?: string;
  } | null>(null);
  const seenEventIds = useRef<Set<string> | null>(null);
  const deletingGame = useRef(false);
  const [refreshLatest] = useState(() => createLatestRefresh());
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
      await refreshLatest(() => runtime.sessions.resume(gameId), setRecord);
    } catch (error) {
      if (error instanceof GameError && error.code === 'not_found') {
        if (deletingGame.current) return;
        setRecord(null);
        Alert.alert('Game deleted', 'The host removed this shared game.');
        onBack();
        return;
      }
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
    if (!record || record.cloud || record.deviceOnly || !runtime.client || !online) return;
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
  }, [gameId, record?.game.id, record?.cloud, record?.deviceOnly, runtime, online]);
  useEffect(() => {
    if ((!record?.game.shared && !record?.cloud) || !runtime.remote || !online) return;
    let stopped = false;
    const ownerId = runtime.sessions.actor.identityId;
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
        const actor = runtime.sessions.actor;
        if (
          !stopped &&
          saved.game.hostId === actor.identityId &&
          saved.game.editor.deviceId === actor.deviceId
        )
          await runtime.client!.rpc('host_heartbeat', {
            game_key: gameId,
            device_id: actor.deviceId,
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
    const unsubscribe = runtime.remote.subscribe(gameId, (deleted) => {
      if (stopped || runtime.sessions.actor.identityId !== ownerId) return;
      if (deleted) void runtime.sessions.forgetRemote(gameId, ownerId);
      else void sync();
    });
    return () => {
      stopped = true;
      clearInterval(timer);
      unsubscribe();
    };
  }, [gameId, record?.game.shared, record?.cloud, runtime, online]);
  useEffect(() => {
    if (!record) return;
    const game = record.game;
    const events = game.events.filter((event) => event.type === 'join');
    const seen = seenEventIds.current;
    if (seen) {
      const joined = events.find(
        (event) => !seen.has(event.id) && event.actorId !== runtime.sessions.actor.identityId,
      );
      if (
        joined &&
        (game.settings.joinPolicy === 'open' ||
          (game.hostId === runtime.sessions.actor.identityId &&
            game.requests.some(
              (request) => request.status === 'pending' && request.identityId === joined.actorId,
            )))
      ) {
        setJoinBanner(
          game.settings.joinPolicy === 'open'
            ? 'Someone joined the game.'
            : 'A new join request needs review.',
        );
      }
    }
    seenEventIds.current = new Set(events.map((event) => event.id));
  }, [record?.game.revision, runtime]);
  useEffect(() => {
    if (!joinBanner) return;
    const timer = setTimeout(() => setJoinBanner(null), 8000);
    return () => clearTimeout(timer);
  }, [joinBanner]);
  useEffect(() => {
    if (!resumeShare || !record) return;
    onShareResumed();
    void openInvitationOptions();
  }, [resumeShare, record?.game.id]);
  if (!record)
    return (
      <BackSwipe onBack={onBack}>
        <View style={styles.content}>
          <Text style={styles.body}>Opening your game…</Text>
          <ErrorText error={error} />
          <Button title="Back" onPress={onBack} />
        </View>
      </BackSwipe>
    );
  const game = record.game;
  const host = game.hostId === runtime.sessions.actor.identityId;
  const showVoiceButton = host && game.lifecycle === 'active';
  const round = currentRound(game);
  const rows = leaderboard(game);
  const confirmed = game.confirmations.at(-1);
  const voiceSubjects = subjects(game).map(({ id, name }) => ({ id, name }));
  const sampleVoiceAvailable = __DEV__ && Constants.appOwnership === 'expo';
  function openVoiceEntry() {
    if (sampleVoiceAvailable) {
      const sampleSubjects = voiceSubjects.slice(0, 4);
      const clauses = sampleSubjects.map(
        (subject, index) =>
          `${subject.name} ${index === 1 || index === 3 ? 'lost' : 'got'} ${index === 1 || index === 3 ? 7 : index === 2 ? 4 : 5}${index === 1 || index === 3 ? '' : ' points'}`,
      );
      if (clauses.length === 1) clauses.push(`${sampleSubjects[0]!.name} lost 7`);
      const transcript = clauses.join(', ');
      setVoiceEntry({
        sample: true,
        transcript,
        rows: interpretVoiceTranscript(transcript, voiceSubjects),
      });
      return;
    }
    setVoiceEntry({ sample: false, transcript: '', rows: [] });
  }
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
    await syncChanges();
  }
  async function addPlayer(name: string, savePlayer: boolean) {
    setError(null);
    try {
      await runtime.sessions.dispatch(
        gameId,
        { type: 'add_player', name },
        { offline: !online, savePlayer },
      );
    } catch (error) {
      setError(message(error));
      return false;
    }
    void run(syncChanges);
    return true;
  }
  async function syncChanges() {
    const shouldSync = Boolean((game.shared || record!.cloud) && online);
    if (shouldSync) setPlan(await runtime.sessions.sync(gameId));
  }
  async function advance() {
    const missing = missingRoundScores(game);
    if (game.scores.some((score) => score.round === round?.number && score.status === 'pending')) {
      setReviewSubject(
        game.scores.find((score) => score.round === round?.number && score.status === 'pending')!
          .subjectId,
      );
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
  const invitationUrl = gameInvitationUrl(game.invitation);
  const pendingRequests = game.requests.filter((request) => request.status === 'pending').length;
  async function openInvitationOptions() {
    let invitationGame = game;
    if (!game.shared) {
      try {
        const session = (await runtime.client?.auth.getSession())?.data.session;
        if (!session || session.user.is_anonymous) {
          onRequestSignIn();
          return;
        }
        invitationGame = await runtime.sessions.publish(gameId);
        await refresh();
      } catch (error) {
        setError(message(error));
        return;
      }
    }
    const actions = [
      () => setInviteOpen(true),
      () => {
        const url = gameInvitationUrl(invitationGame.invitation);
        return Share.share({
          message: `Join ${invitationGame.name} on Tallywise: ${url}\nGame code: ${invitationGame.invitation}`,
        });
      },
    ];
    if (Platform.OS === 'ios') {
      ActionSheetIOS.showActionSheetWithOptions(
        { options: ['Show code', 'Send as text', 'Cancel'], cancelButtonIndex: 2 },
        (index) => {
          if (index < 2) void actions[index]?.();
        },
      );
    } else {
      Alert.alert('Share invitation', 'Choose how to share this game.', [
        { text: 'Show code', onPress: actions[0] },
        { text: 'Send as text', onPress: actions[1] },
        { text: 'Cancel', style: 'cancel' },
      ]);
    }
  }
  async function closeOpenRound() {
    if (game.scores.some((score) => score.round === round?.number && score.status === 'pending')) {
      setSettingsTab('people');
      setSettingsOpen(true);
      setError('Review pending scores before ending this round.');
      return;
    }
    const missing = missingRoundScores(game);
    Alert.alert(
      'End game?',
      missing.length
        ? `Record zero for ${missing.map((id) => subjects(game).find((subject) => subject.id === id)?.name).join(', ')} and close this round?`
        : 'Close this round and review the result?',
      [
        { text: 'Keep playing', style: 'cancel' },
        {
          text: 'End game',
          onPress: () =>
            run(async () => {
              await dispatch({ type: 'advance', fillMissing: true, finishRounds: true });
              setFinishOpen(true);
            }),
        },
      ],
    );
  }
  async function finishFixedRound() {
    if (game.scores.some((score) => score.round === round?.number && score.status === 'pending')) {
      setSettingsTab('people');
      setSettingsOpen(true);
      setError('Review pending scores before closing this round.');
      return;
    }
    const missing = missingRoundScores(game);
    const finish = () =>
      run(async () => {
        await dispatch({ type: 'advance', fillMissing: true, finishRounds: true });
        setFinishOpen(true);
      });
    if (missing.length) {
      Alert.alert(
        'Missing round scores',
        `${missing.map((id) => subjects(game).find((subject) => subject.id === id)?.name).join(', ')} still need a score. Record zero and finish?`,
        [
          { text: 'Keep round open', style: 'cancel' },
          {
            text: 'Record zeros & finish',
            onPress: () => {
              void finish();
            },
          },
        ],
      );
    } else await finish();
  }
  return (
    <>
      {settingsOpen ? (
        <Modal
          animationType="slide"
          presentationStyle="pageSheet"
          allowSwipeDismissal
          onRequestClose={() => setSettingsOpen(false)}
        >
          <KeyboardAvoidingSurface>
            <SafeAreaView style={styles.page}>
              <SheetHandle onDismiss={() => setSettingsOpen(false)} />
              <ScrollView
                contentContainerStyle={styles.content}
                keyboardShouldPersistTaps="handled"
                keyboardDismissMode="on-drag"
              >
                <SheetHeader
                  title="Game settings"
                  onClose={() => setSettingsOpen(false)}
                  onDone={() => setSettingsOpen(false)}
                />
                <View style={{ flexDirection: 'row', gap: 8 }}>
                  {(
                    [
                      ['people', 'person.2', 'groups', 'People'],
                      ['rules', 'gearshape', 'settings', 'Table rules'],
                      ['adjustments', 'slider.horizontal.3', 'tune', 'Adjustments'],
                    ] as const
                  ).map(([key, iosIcon, androidIcon, label]) => (
                    <Pressable
                      key={key}
                      accessibilityRole="tab"
                      accessibilityState={{ selected: settingsTab === key }}
                      onPress={() => setSettingsTab(key)}
                      style={{
                        flex: 1,
                        minWidth: 0,
                        alignItems: 'center',
                        justifyContent: 'center',
                        gap: 4,
                        paddingHorizontal: 4,
                        paddingVertical: 10,
                        borderRadius: 12,
                        backgroundColor: settingsTab === key ? colors.soft : colors.white,
                      }}
                    >
                      <SymbolView
                        name={{ ios: iosIcon, android: androidIcon }}
                        size={18}
                        tintColor={colors.ink}
                      />
                      <Text
                        numberOfLines={1}
                        adjustsFontSizeToFit
                        style={{ color: colors.ink, fontSize: 14, fontWeight: '600' }}
                      >
                        {label}
                        {key === 'people' && pendingRequests ? ` · ${pendingRequests}` : ''}
                      </Text>
                    </Pressable>
                  ))}
                </View>
                {host && settingsTab === 'people' && (
                  <PendingReviews
                    game={game}
                    onDispatch={(command) => run(() => dispatch(command))}
                    onEdit={(score) => setEditing({ subjectId: score.subjectId, score })}
                  />
                )}
                {host && (
                  <Controls
                    game={game}
                    actorId={runtime.sessions.actor.identityId}
                    dispatch={(command) => run(() => dispatch(command))}
                    onAddPlayer={addPlayer}
                    section={
                      settingsTab === 'people'
                        ? 'people'
                        : settingsTab === 'rules'
                          ? 'table_rules'
                          : 'adjustments'
                    }
                  />
                )}
                {host && settingsTab === 'adjustments' && (
                  <Button
                    title="Save this setup as a preset"
                    secondary
                    onPress={() =>
                      run(async () => {
                        const preset = await runtime.sessions.savePreset(
                          game.name,
                          setupFromGame(game),
                        );
                        await runtime.saveCloudPreset(preset);
                        Alert.alert(
                          'Preset saved',
                          'Future games get their own copy of this setup.',
                        );
                      })
                    }
                  />
                )}
                {host && settingsTab === 'adjustments' && game.lifecycle === 'active' && (
                  <Button
                    title="Delete game"
                    danger
                    onPress={() =>
                      confirmOngoingGameDeletion(record, online, async () => {
                        if (deletingGame.current) return;
                        deletingGame.current = true;
                        try {
                          await runtime.sessions.deleteGame(gameId, { offline: !online });
                        } catch (error) {
                          deletingGame.current = false;
                          throw error;
                        }
                        onBack();
                      })
                    }
                  />
                )}
                {!host && <Text style={styles.muted}>Only the host can change game settings.</Text>}
                <ErrorText error={error} />
              </ScrollView>
            </SafeAreaView>
          </KeyboardAvoidingSurface>
        </Modal>
      ) : (
        <BackSwipeScrollView
          onBack={onBack}
          blocked={Boolean(
            podiumOpen ||
            inviteOpen ||
            reviewSubject ||
            scoreDetail ||
            finishOpen ||
            editing ||
            voiceEntry,
          )}
          contentContainerStyle={[
            styles.content,
            { paddingTop: 0 },
            showVoiceButton && { paddingBottom: voiceButtonSize + 2 * voiceButtonMargin },
          ]}
          keyboardShouldPersistTaps="handled"
          stickyHeaderIndices={[0]}
        >
          <View
            style={[
              gameHeaderLayout.container,
              { backgroundColor: colors.paper, paddingVertical: 8 },
            ]}
          >
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="My Games"
              onPress={onBack}
              hitSlop={10}
              style={({ pressed }) => [gameHeaderLayout.back, { opacity: pressed ? 0.65 : 1 }]}
            >
              <Text style={{ color: colors.ink, fontSize: 15, fontWeight: '600' }}>‹ My Games</Text>
            </Pressable>
            <View style={gameHeaderLayout.actions}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Leaderboard"
                onPress={() => setPodiumOpen(true)}
                hitSlop={10}
              >
                <SymbolView
                  name={{ ios: 'trophy', android: 'emoji_events' }}
                  size={23}
                  tintColor={colors.ink}
                />
              </Pressable>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Share"
                onPress={openInvitationOptions}
                hitSlop={10}
              >
                <SymbolView
                  name={{ ios: 'square.and.arrow.up', android: 'share' }}
                  size={23}
                  tintColor={colors.ink}
                />
              </Pressable>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`Settings${pendingRequests ? `, ${pendingRequests} pending` : ''}`}
                onPress={() => {
                  setSettingsTab('people');
                  setSettingsOpen(true);
                }}
                hitSlop={10}
              >
                <SymbolView
                  name={{ ios: 'gearshape', android: 'settings' }}
                  size={23}
                  tintColor={colors.ink}
                />
              </Pressable>
            </View>
          </View>
          {!online && (
            <Card style={{ backgroundColor: colors.warningFill }}>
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
          {host && game.editor.deviceId !== runtime.sessions.actor.deviceId && (
            <Card>
              <Text style={styles.heading}>Another device is editing</Text>
              <Text style={styles.muted}>
                Taking over can leave unsynced changes on the other device. Those changes stay
                available for review there.
              </Text>
              <Button
                title="Take over on this device"
                disabled={!online}
                onPress={() => run(() => dispatch({ type: 'takeover', acknowledgeUnsynced: true }))}
              />
            </Card>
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
          {joinBanner && (
            <Card style={{ backgroundColor: colors.accentSoft }}>
              <View style={styles.between}>
                <Pressable
                  onPress={() => {
                    if (host) {
                      setSettingsTab('people');
                      setSettingsOpen(true);
                    }
                  }}
                >
                  <Text style={styles.body}>
                    {joinBanner}
                    {host ? ' · Open People' : ''}
                  </Text>
                </Pressable>
                <Button title="Dismiss" small secondary onPress={() => setJoinBanner(null)} />
              </View>
            </Card>
          )}
          {game.lifecycle === 'confirmed' && confirmed && (
            <Card style={{ backgroundColor: colors.accentSoft }}>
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
          <View
            style={[
              styles.row,
              { alignSelf: 'center', backgroundColor: colors.soft, borderRadius: 100, padding: 4 },
            ]}
          >
            {(['scores', 'history'] as const).map((value) => (
              <Pressable
                key={value}
                accessibilityRole="tab"
                accessibilityState={{ selected: tab === value }}
                onPress={() => setTab(value)}
                style={{
                  borderRadius: 100,
                  paddingHorizontal: 24,
                  paddingVertical: 10,
                  backgroundColor: tab === value ? colors.primary : 'transparent',
                }}
              >
                <Text
                  style={{
                    color: tab === value ? colors.primaryText : colors.ink,
                    fontWeight: '600',
                  }}
                >
                  {value === 'scores' ? 'Score' : 'History'}
                </Text>
              </Pressable>
            ))}
          </View>
          {tab === 'scores' ? (
            <>
              {subjects(game).map((subject) => {
                const row = rows.find((item) => item.subjectId === subject.id)!;
                const pending = game.scores.filter(
                  (score) => score.subjectId === subject.id && score.status === 'pending',
                );
                return (
                  <ScoreCard
                    key={subject.id}
                    game={game}
                    subject={subject}
                    total={row.total}
                    host={host}
                    identityId={runtime.sessions.actor.identityId}
                    pending={pending}
                    canScore={canAddScoreFor(game, runtime.sessions.actor.identityId, subject.id)}
                    onReview={() => setReviewSubject(subject.id)}
                    onScore={() => setEditing({ subjectId: subject.id })}
                    onQuickScore={(value) =>
                      run(() =>
                        dispatch({
                          type: 'score',
                          subjectId: subject.id,
                          trackerId: game.settings.primaryTrackerId,
                          value,
                        }),
                      )
                    }
                    onDispatch={(command) => run(() => dispatch(command))}
                  />
                );
              })}
              {game.scores.some((score) => score.status === 'pending') && !host && (
                <Card>
                  <Text style={styles.label}>Pending proposals</Text>
                  {leaderboard(game, true).map((row) => (
                    <View
                      key={row.subjectId}
                      style={[
                        styles.between,
                        {
                          backgroundColor: scoreCardBackground(row.color),
                          padding: 8,
                          borderRadius: 10,
                        },
                      ]}
                    >
                      <Text style={styles.muted}>{row.name}</Text>
                      <Text style={styles.body}>{row.total}</Text>
                    </View>
                  ))}
                  <Text style={styles.muted}>
                    Proposed changes are excluded from confirmed totals.
                  </Text>
                </Card>
              )}
              {host && game.lifecycle === 'active' && (
                <>
                  {round &&
                    (game.settings.rounds === 'fixed' &&
                    round.number >= game.settings.plannedRounds ? (
                      <Button
                        title="End round and finish game"
                        onPress={finishFixedRound}
                        disabled={game.paused}
                      />
                    ) : (
                      <Button title="End round" onPress={advance} disabled={game.paused} />
                    ))}
                  {game.settings.rounds === 'fixed' &&
                    round &&
                    round.number < game.settings.plannedRounds && (
                      <Button
                        title="Finish early"
                        secondary
                        disabled={game.paused}
                        onPress={() =>
                          Alert.alert(
                            'Skip remaining rounds?',
                            `Finish now and skip ${game.settings.plannedRounds - round.number} remaining rounds?`,
                            [
                              { text: 'Keep playing', style: 'cancel' },
                              {
                                text: 'Skip & finish',
                                onPress: () =>
                                  run(async () => {
                                    await dispatch({
                                      type: 'advance',
                                      fillMissing: true,
                                      finishRounds: true,
                                    });
                                    setFinishOpen(true);
                                  }),
                              },
                            ],
                          )
                        }
                      />
                    )}
                  {round && game.settings.rounds === 'open_ended' && (
                    <Button
                      title="End game"
                      secondary
                      disabled={game.paused}
                      onPress={() => closeOpenRound()}
                    />
                  )}
                  {(!round || game.settings.rounds === 'none') && (
                    <FinishGame
                      game={game}
                      onConfirm={(command) => run(() => dispatch(command))}
                      onTiebreak={(scope) => run(() => dispatch({ type: 'tiebreak', scope }))}
                    />
                  )}
                </>
              )}
            </>
          ) : (
            <HistoryGrid
              game={game}
              host={host}
              identityId={runtime.sessions.actor.identityId}
              onReviewScore={(score) => setReviewSubject(score.subjectId)}
              onInspect={(score) => setScoreDetail(score)}
              onEdit={(subjectId, score, roundNumber) =>
                setEditing({ subjectId, score, roundNumber })
              }
            />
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
                    await dispatch({
                      type: 'player',
                      playerId: member.playerId,
                      status: 'departed',
                    });
                  onBack();
                })
              }
            />
          )}
        </BackSwipeScrollView>
      )}
      {podiumOpen && <Podium rows={rows} onClose={() => setPodiumOpen(false)} />}
      {inviteOpen && (
        <InvitationSheet
          game={game}
          invitationUrl={invitationUrl}
          host={host}
          onClose={() => setInviteOpen(false)}
          onRotate={() =>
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
      )}
      {host && reviewSubject && (
        <PendingScoreSheet
          game={game}
          subjectId={reviewSubject}
          onClose={() => setReviewSubject(null)}
          onDecision={(scoreId, approve) => dispatch({ type: 'review', scoreId, approve })}
        />
      )}
      {scoreDetail && (
        <ScoreDetailSheet
          game={game}
          score={scoreDetail}
          canEdit={
            game.lifecycle === 'active' &&
            (host ||
              (mayScore(scoreDetail.subjectId) &&
                scoreDetail.actorId === runtime.sessions.actor.identityId))
          }
          canDelete={host && game.lifecycle === 'active' && scoreDetail.status === 'confirmed'}
          onClose={() => setScoreDetail(null)}
          onEdit={() => {
            setEditing({ subjectId: scoreDetail.subjectId, score: scoreDetail });
            setScoreDetail(null);
          }}
          onDelete={() =>
            Alert.alert(
              'Delete score?',
              'This Score change and its corrections will be permanently deleted and cannot be restored.',
              [
                { text: 'Cancel', style: 'cancel' },
                {
                  text: 'Delete score',
                  style: 'destructive',
                  onPress: () => {
                    void run(async () => {
                      await dispatch({ type: 'delete_score', scoreId: scoreDetail.id });
                      setScoreDetail(null);
                    });
                  },
                },
              ],
            )
          }
        />
      )}
      {finishOpen && (
        <Modal
          animationType="slide"
          presentationStyle="pageSheet"
          allowSwipeDismissal
          onRequestClose={() => setFinishOpen(false)}
        >
          <SafeAreaView style={styles.page}>
            <SheetHandle onDismiss={() => setFinishOpen(false)} />
            <ScrollView contentContainerStyle={styles.content}>
              <SheetHeader
                title="Finish game"
                onClose={() => setFinishOpen(false)}
                onDone={() => setFinishOpen(false)}
              />
              <FinishGame
                game={game}
                onConfirm={async (command) => {
                  await run(() => dispatch(command));
                  setFinishOpen(false);
                }}
                onTiebreak={(scope) => run(() => dispatch({ type: 'tiebreak', scope }))}
              />
            </ScrollView>
          </SafeAreaView>
        </Modal>
      )}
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
      {showVoiceButton && (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={
            sampleVoiceAvailable ? 'Preview sample voice score entry' : 'Start voice score entry'
          }
          onPress={openVoiceEntry}
          style={({ pressed }) => ({
            position: 'absolute',
            right: voiceButtonMargin,
            bottom: voiceButtonMargin,
            width: voiceButtonSize,
            height: voiceButtonSize,
            borderRadius: voiceButtonSize / 2,
            backgroundColor: colors.primary,
            alignItems: 'center',
            justifyContent: 'center',
            opacity: pressed ? 0.75 : 1,
            elevation: 5,
          })}
        >
          <SymbolView
            name={{ ios: 'mic.fill', android: 'mic' }}
            size={24}
            tintColor={colors.primaryText}
          />
        </Pressable>
      )}
      {voiceEntry && (
        <Modal
          visible
          animationType="slide"
          presentationStyle="pageSheet"
          onRequestClose={() => setVoiceEntry(null)}
        >
          {voiceEntry.sample || voiceEntry.transcript ? (
            <VoiceReviewSheet
              key={`${game.id}:${voiceEntry.sample ? 'sample' : 'dictation'}:${voiceEntry.transcript}`}
              sample={voiceEntry.sample}
              processing={voiceEntry.processing}
              interpretationError={voiceEntry.interpretationError}
              transcript={voiceEntry.transcript}
              initialRows={voiceEntry.rows}
              subjects={voiceSubjects}
              roundActive={Boolean(round)}
              onClose={() => setVoiceEntry(null)}
              onNicknameConfirmed={
                voiceEntry.sample
                  ? undefined
                  : (nickname, subjectId) =>
                      runtime.sessions.rememberVoiceNickname(gameId, nickname, subjectId)
              }
              onRecord={
                voiceEntry.sample
                  ? undefined
                  : async (row) => {
                      if (!row.subjectId || row.value === null)
                        throw new Error('Choose a valid subject and score.');
                      await dispatch({
                        type: 'score',
                        subjectId: row.subjectId,
                        trackerId: game.settings.primaryTrackerId,
                        value: row.value,
                        ...(round ? { round: round.number } : {}),
                      });
                    }
              }
            />
          ) : (
            <VoiceCaptureSheet
              subjects={voiceSubjects}
              onClose={() => setVoiceEntry(null)}
              onTranscript={(transcript) => {
                setVoiceEntry({ sample: false, transcript, rows: [], processing: true });
                void (async () => {
                  let nicknames: Record<string, string> = {};
                  try {
                    nicknames = await runtime.sessions.voiceNicknames(gameId);
                    const rows = await interpretWithLocalModel(
                      transcript,
                      voiceSubjects,
                      nicknames,
                    );
                    setVoiceEntry((current) =>
                      current?.transcript === transcript
                        ? { sample: false, transcript, rows, processing: false }
                        : current,
                    );
                  } catch (error) {
                    setVoiceEntry((current) =>
                      current?.transcript === transcript
                        ? {
                            sample: false,
                            transcript,
                            rows: interpretVoiceTranscript(transcript, voiceSubjects, nicknames),
                            processing: false,
                            interpretationError: message(error),
                          }
                        : current,
                    );
                  }
                })();
              }}
            />
          )}
        </Modal>
      )}
    </>
  );
}

function Podium({ rows, onClose }: { rows: ReturnType<typeof leaderboard>; onClose: () => void }) {
  return (
    <Modal
      animationType="slide"
      presentationStyle="pageSheet"
      allowSwipeDismissal
      onRequestClose={onClose}
    >
      <KeyboardAvoidingSurface>
        <SafeAreaView style={styles.page}>
          <SheetHandle onDismiss={onClose} />
          <ScrollView contentContainerStyle={styles.content}>
            <SheetHeader title="Podium" onClose={onClose} onDone={onClose} />
            {rows.map((row, index) => (
              <Card
                key={row.subjectId}
                style={{
                  backgroundColor: row.color
                    ? scoreCardBackground(row.color)
                    : index === 0
                      ? colors.accentSoft
                      : colors.white,
                }}
              >
                <View style={styles.between}>
                  <Text style={styles.heading}>
                    {index + 1}. {row.name}
                  </Text>
                  <Text style={styles.heading}>{row.total}</Text>
                </View>
              </Card>
            ))}
          </ScrollView>
        </SafeAreaView>
      </KeyboardAvoidingSurface>
    </Modal>
  );
}

function InvitationSheet({
  game,
  invitationUrl,
  host,
  onClose,
  onRotate,
}: {
  game: Game;
  invitationUrl: string;
  host: boolean;
  onClose: () => void;
  onRotate: () => void;
}) {
  return (
    <Modal
      animationType="slide"
      presentationStyle="pageSheet"
      allowSwipeDismissal
      onRequestClose={onClose}
    >
      <SafeAreaView style={styles.page}>
        <SheetHandle onDismiss={onClose} />
        <ScrollView contentContainerStyle={styles.content}>
          <SheetHeader title="Invitation" onClose={onClose} onDone={onClose} />
          <Card>
            <View style={{ alignItems: 'center', gap: 18, padding: 12 }}>
              <QRCode
                value={invitationUrl}
                size={220}
                backgroundColor={colors.white}
                color={colors.ink}
              />
              <Text selectable style={[styles.title, { letterSpacing: 4 }]}>
                {game.invitation}
              </Text>
            </View>
          </Card>
          <Text style={styles.muted}>
            {game.lifecycle === 'confirmed'
              ? 'Invitations are closed until this game is reopened.'
              : 'Scan the QR code or enter the invitation code.'}
          </Text>
          {host && game.lifecycle !== 'confirmed' && (
            <Button title="Rotate invitation" secondary onPress={onRotate} />
          )}
        </ScrollView>
      </SafeAreaView>
    </Modal>
  );
}

function PendingReviews({
  game,
  onDispatch,
  onEdit,
}: {
  game: Game;
  onDispatch: (command: Command) => Promise<void>;
  onEdit: (score: Score) => void;
}) {
  const scores = game.scores.filter((score) => score.status === 'pending');
  const requests = game.requests.filter((request) => request.status === 'pending');
  return (
    <Card>
      <Text style={styles.heading}>People</Text>
      {!scores.length && !requests.length && (
        <Text style={styles.muted}>No pending scores or join requests.</Text>
      )}
      {scores.map((score) => (
        <View key={score.id} style={{ gap: 8 }}>
          <Text style={styles.label}>
            {score.replacesId ? 'Correction request' : 'Score proposal'}
          </Text>
          <Text style={styles.body}>
            {subjects(game).find((subject) => subject.id === score.subjectId)?.name}:{' '}
            {score.value >= 0 ? '+' : ''}
            {score.value}
            {score.round ? ` · Round ${score.round}` : ''}
          </Text>
          {score.replacesId && (
            <Text style={styles.muted}>Tap the proposal to inspect its correction.</Text>
          )}
          <Pressable accessibilityRole="button" onPress={() => onEdit(score)}>
            <Text style={styles.label}>Inspect proposal</Text>
          </Pressable>
          <View style={styles.row}>
            <Button
              title="Approve"
              onPress={() => onDispatch({ type: 'review', scoreId: score.id, approve: true })}
            />
            <Button
              title="Reject"
              secondary
              onPress={() => onDispatch({ type: 'review', scoreId: score.id, approve: false })}
            />
          </View>
        </View>
      ))}
      {requests.map((request) => (
        <View key={request.id} style={{ gap: 8 }}>
          <Text style={styles.label}>
            {request.claimPlayerId ? 'Player place claim' : 'Join request'}
          </Text>
          <Text style={styles.body}>{request.name}</Text>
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
                onDispatch({ type: 'review_join', requestId: request.id, approve: true })
              }
            />
            <Button
              title="Decline"
              secondary
              onPress={() =>
                onDispatch({ type: 'review_join', requestId: request.id, approve: false })
              }
            />
          </View>
        </View>
      ))}
    </Card>
  );
}

function PendingScoreSheet({
  game,
  subjectId,
  onClose,
  onDecision,
}: {
  game: Game;
  subjectId: string;
  onClose: () => void;
  onDecision: (scoreId: string, approve: boolean) => Promise<void>;
}) {
  const scores = game.scores.filter(
    (score) => score.subjectId === subjectId && score.status === 'pending',
  );
  const [busy, setBusy] = useState(false);
  const [decisionError, setDecisionError] = useState<string | null>(null);
  useEffect(() => {
    if (!scores.length) onClose();
  }, [scores.length, onClose]);
  async function decide(scoreId: string, approve: boolean) {
    setBusy(true);
    setDecisionError(null);
    try {
      await onDecision(scoreId, approve);
    } catch (error) {
      setDecisionError(message(error));
    } finally {
      setBusy(false);
    }
  }
  return (
    <Modal transparent animationType="slide" onRequestClose={onClose}>
      <View style={{ flex: 1, justifyContent: 'flex-end', backgroundColor: colors.overlay }}>
        <SafeAreaView
          style={[
            styles.page,
            { maxHeight: '78%', borderTopLeftRadius: 24, borderTopRightRadius: 24 },
          ]}
        >
          <SheetHandle onDismiss={onClose} />
          <ScrollView contentContainerStyle={styles.content}>
            <SheetHeader title="Pending scores" onClose={onClose} onDone={onClose} />
            <ErrorText error={decisionError} />
            <Text style={styles.heading}>
              {subjects(game).find((item) => item.id === subjectId)?.name}
            </Text>
            {scores.map((score) => {
              const original = game.scores.find((item) => item.id === score.replacesId);
              return (
                <Card key={score.id}>
                  {original && <CorrectedScoreCard original={original} current={score} />}
                  <Text style={styles.body}>
                    {score.value >= 0 ? '+' : ''}
                    {score.value}
                    {score.round ? ` · Round ${score.round}` : ''}
                  </Text>
                  <Text style={styles.muted}>
                    {game.trackers.find((item) => item.id === score.trackerId)?.name}
                  </Text>
                  <View style={styles.row}>
                    <Button
                      title="Approve"
                      disabled={busy}
                      onPress={() => decide(score.id, true)}
                    />
                    <Button
                      title="Deny"
                      secondary
                      disabled={busy}
                      onPress={() => decide(score.id, false)}
                    />
                  </View>
                </Card>
              );
            })}
          </ScrollView>
        </SafeAreaView>
      </View>
    </Modal>
  );
}

function CorrectedScoreCard({ original, current }: { original: Score; current: Score }) {
  return (
    <Card>
      <Text style={styles.label}>Corrected</Text>
      <Text style={styles.body}>
        Original {original.value >= 0 ? '+' : ''}
        {original.value} · Current {current.value >= 0 ? '+' : ''}
        {current.value}
      </Text>
    </Card>
  );
}

function ScoreDetailSheet({
  game,
  score,
  canEdit,
  canDelete,
  onClose,
  onEdit,
  onDelete,
}: {
  game: Game;
  score: Score;
  canEdit: boolean;
  canDelete: boolean;
  onClose: () => void;
  onEdit: () => void;
  onDelete: () => void;
}) {
  const original = game.scores.find((item) => item.id === score.replacesId);
  return (
    <Modal transparent animationType="slide" onRequestClose={onClose}>
      <View style={{ flex: 1, justifyContent: 'flex-end', backgroundColor: colors.overlay }}>
        <SafeAreaView
          style={[
            styles.page,
            { maxHeight: '78%', borderTopLeftRadius: 24, borderTopRightRadius: 24 },
          ]}
        >
          <SheetHandle onDismiss={onClose} />
          <ScrollView contentContainerStyle={styles.content}>
            <SheetHeader title="Score entry" onClose={onClose} onDone={onClose} />
            <Text style={styles.heading}>
              {subjects(game).find((item) => item.id === score.subjectId)?.name}
            </Text>
            {original && <CorrectedScoreCard original={original} current={score} />}
            <Text style={styles.body}>
              {score.value >= 0 ? '+' : ''}
              {score.value}
              {score.round ? ` · Round ${score.round}` : ''}
            </Text>
            <Text style={styles.muted}>
              {game.trackers.find((item) => item.id === score.trackerId)?.name} ·{' '}
              {new Date(score.at).toLocaleString()}
            </Text>
            {canEdit && <Button title="Correct score" secondary onPress={onEdit} />}
            {canDelete && <Button title="Delete score" danger onPress={onDelete} />}
          </ScrollView>
        </SafeAreaView>
      </View>
    </Modal>
  );
}

function HistoryGrid({
  game,
  host,
  identityId,
  onReviewScore,
  onInspect,
  onEdit,
}: {
  game: Game;
  host: boolean;
  identityId: string;
  onReviewScore: (score: Score) => void;
  onInspect: (score: Score) => void;
  onEdit: (subjectId: string, score?: Score, roundNumber?: number) => void;
}) {
  const headerScroll = useRef<ComponentRef<typeof ScrollView>>(null);
  const list = subjects(game);
  const primary = game.settings.primaryTrackerId;
  const tracker = game.trackers.find((item) => item.id === primary);
  const history = scoreHistory(game, primary);
  const rounds = game.rounds;
  const columnWidth = (subjectId: string) => {
    const subject = list.find((item) => item.id === subjectId)!;
    const total = history.totals[subjectId] ?? tracker?.startingValue ?? 0;
    const values = history.groups.flatMap((group) =>
      (group.columns[subjectId] ?? []).flatMap((entry) => [
        `${entry.change >= 0 ? '+' : ''}${entry.change}`,
        `=${entry.total}`,
      ]),
    );
    const widest = Math.max(
      subject.name.length,
      `=${total}`.length,
      ...values.map((value) => value.length),
    );
    return Math.max(64, widest * 10 + 28);
  };
  const cellStyle = (subjectId: string) => ({
    width: columnWidth(subjectId),
    padding: 10,
    paddingLeft: subjectId === list[0]?.id ? 16 : 10,
    borderLeftWidth: 1,
    borderColor: colors.line,
    backgroundColor: scoreCardBackground(list.find((item) => item.id === subjectId)?.color),
  });
  const valueFor = (subjectId: string, roundNumber: number) =>
    roundValue(game, subjectId, primary, roundNumber);
  const renderSequence = (group: (typeof history.groups)[number], key: string) =>
    Array.from({ length: group.rowCount }, (_, index) => (
      <View key={`${key}:${index}`} style={styles.row}>
        {list.map((subject) => {
          const entry = group.columns[subject.id]?.[index];
          if (!entry)
            return <View key={subject.id} style={[cellStyle(subject.id), { height: 58 }]} />;
          return (
            <Pressable
              key={subject.id}
              accessibilityRole="button"
              onPress={() => onInspect(entry.score)}
              style={cellStyle(subject.id)}
            >
              <Text style={styles.body}>
                {entry.change >= 0 ? '+' : ''}
                {entry.change}
              </Text>
              <Text style={styles.muted}>{`=${entry.total}`}</Text>
            </Pressable>
          );
        })}
      </View>
    ));
  return (
    <View
      style={{
        marginHorizontal: -22,
        paddingVertical: 12,
        borderTopWidth: 1,
        borderBottomWidth: 1,
        borderColor: colors.line,
        backgroundColor: colors.white,
      }}
    >
      <ScrollView
        ref={headerScroll}
        horizontal
        scrollEnabled={false}
        showsHorizontalScrollIndicator={false}
      >
        <View style={[styles.row, { backgroundColor: colors.white }]}>
          {list.map((subject) => (
            <Text
              key={subject.id}
              style={[
                styles.label,
                cellStyle(subject.id),
                { backgroundColor: scoreCardBackground(subject.color) },
              ]}
            >
              {subject.name}
            </Text>
          ))}
        </View>
      </ScrollView>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator
        scrollEventThrottle={16}
        onScroll={(event) =>
          headerScroll.current?.scrollTo({
            x: event.nativeEvent.contentOffset.x,
            animated: false,
          })
        }
      >
        <ScrollView style={{ maxHeight: 460 }} nestedScrollEnabled>
          <View>
            {rounds.length > 0
              ? rounds.map((round) => (
                  <View key={round.number}>
                    <Text style={[styles.label, { paddingVertical: 12, paddingLeft: 16 }]}>
                      Round {round.number}
                      {round.kind === 'tiebreak' ? ' · Tiebreak' : ''}
                    </Text>
                    {renderSequence(
                      history.groups.find((group) => group.round === round.number)!,
                      `round:${round.number}`,
                    )}
                  </View>
                ))
              : renderSequence(history.groups[0]!, 'all')}
            <View style={styles.row}>
              {list.map((subject) => {
                const total = history.totals[subject.id] ?? tracker?.startingValue ?? 0;
                return (
                  <View
                    key={subject.id}
                    style={[
                      cellStyle(subject.id),
                      { backgroundColor: scoreCardBackground(subject.color) },
                    ]}
                  >
                    <Text style={styles.heading}>{total}</Text>
                    {canAddScoreFor(game, identityId, subject.id) && (
                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel={`Add score for ${subject.name}`}
                        onPress={() => onEdit(subject.id)}
                        style={{
                          width: 36,
                          height: 36,
                          marginTop: 6,
                          borderRadius: 18,
                          alignItems: 'center',
                          justifyContent: 'center',
                          backgroundColor: colors.soft,
                        }}
                      >
                        <Text style={[styles.heading, { lineHeight: 28 }]}>+</Text>
                      </Pressable>
                    )}
                  </View>
                );
              })}
            </View>
          </View>
        </ScrollView>
      </ScrollView>
      {game.scores.some((score) => score.status === 'pending') && (
        <Text style={styles.label}>Pending proposals are excluded from running totals.</Text>
      )}
      {!history.groups.some((group) => group.rowCount) && (
        <Text style={styles.muted}>Score changes will appear here.</Text>
      )}
      {game.scores
        .filter((score) => score.status === 'pending')
        .map((score) => (
          <Pressable
            key={score.id}
            accessibilityRole="button"
            onPress={() => (host ? onReviewScore(score) : undefined)}
          >
            <Text style={styles.label}>
              {subjects(game).find((item) => item.id === score.subjectId)?.name}:{' '}
              {score.value >= 0 ? '+' : ''}
              {score.value} · Pending{host ? ' · tap to review' : ''}
            </Text>
          </Pressable>
        ))}
      {host &&
        rounds.some((round) => round.status === 'closed') &&
        list.map((subject) => {
          const firstUnfilled = rounds.find(
            (round) =>
              round.status === 'closed' &&
              valueFor(subject.id, round.number) === null &&
              round.number >= subject.joinedRound,
          );
          return firstUnfilled ? (
            <Button
              key={subject.id}
              title={`Add missing score · ${subject.name}`}
              small
              secondary
              onPress={() => onEdit(subject.id, undefined, firstUnfilled.number)}
            />
          ) : null;
        })}
    </View>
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

type ManagedSubject = { type: 'team' | 'player'; id: string };

function managedSubjectCommand(
  subject: ManagedSubject,
  patch: { name?: string; color?: ScoreCardColor | null },
): Command {
  return subject.type === 'team'
    ? { type: 'team', teamId: subject.id, ...patch }
    : { type: 'player', playerId: subject.id, ...patch };
}

function ScoreCard({
  game,
  subject,
  total,
  host,
  identityId,
  pending,
  canScore,
  onReview,
  onScore,
  onQuickScore,
  onDispatch,
}: {
  game: Game;
  subject: ReturnType<typeof subjects>[number];
  total: number;
  host: boolean;
  identityId: string;
  pending: Score[];
  canScore: boolean;
  onReview: () => void;
  onScore: () => void;
  onQuickScore: (value: -1 | 1) => Promise<void>;
  onDispatch: (command: Command) => Promise<void>;
}) {
  const [flipped, setFlipped] = useState(false);
  const [name, setName] = useState(subject.name);
  useEffect(() => setName(subject.name), [subject.name]);

  const isTeam = game.settings.gameType === 'team';
  const managedSubject = { type: isTeam ? 'team' : 'player', id: subject.id } as const;
  const player = isTeam ? undefined : game.players.find((item) => item.id === subject.id);
  const member = game.members.find((item) => item.identityId === identityId);
  const memberPlayer = member?.playerId
    ? game.players.find((item) => item.id === member.playerId)
    : undefined;
  const memberBelongsToTeam = memberPlayer?.teamId === subject.id;
  const mayRename =
    host ||
    (isTeam
      ? memberBelongsToTeam
      : Boolean(game.settings.allowSelfNaming && member?.playerId === subject.id));
  const mayChangeColor = host || (isTeam ? memberBelongsToTeam : member?.playerId === subject.id);
  const currentColor = isTeam
    ? (game.teams.find((item) => item.id === subject.id)?.color ?? null)
    : (player?.color ?? null);
  const flipLabel = flipped ? `Show score for ${subject.name}` : `Manage ${subject.name}`;

  return (
    <Card style={{ backgroundColor: scoreCardBackground(currentColor) }}>
      <View style={[styles.between, { minHeight: 48 }]}>
        <View style={[styles.row, { flex: 1 }]}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={flipLabel}
            onPress={() => setFlipped((value) => !value)}
          >
            <Text style={styles.heading}>{subject.name}</Text>
          </Pressable>
          {pending.length > 0 &&
            (host ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`Review ${pending.length} pending scores for ${subject.name}`}
                onPress={onReview}
                style={styles.pendingScorePill}
              >
                <Text style={[styles.body, styles.pendingScorePillText]}>
                  {pending.length} pending
                </Text>
              </Pressable>
            ) : (
              <Text style={[styles.muted, { color: colors.ink }]}>{pending.length} pending</Text>
            ))}
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={flipLabel}
          onPress={() => setFlipped((value) => !value)}
        >
          <Text style={{ fontSize: 38, fontWeight: '700', color: colors.ink }}>{total}</Text>
        </Pressable>
      </View>
      {flipped ? (
        <>
          {mayRename ? (
            <>
              <Field
                label={isTeam ? 'Team name' : 'Player name'}
                value={name}
                onChangeText={setName}
              />
              <Button
                title="Save name"
                secondary
                onPress={() => onDispatch(managedSubjectCommand(managedSubject, { name }))}
              />
            </>
          ) : (
            <Text style={styles.muted}>
              {isTeam
                ? 'Only a team member or the host can rename this team.'
                : game.settings.allowSelfNaming
                  ? 'Only you or the host can rename this player.'
                  : 'Ask the host to change this player’s name.'}
            </Text>
          )}
          {mayChangeColor ? (
            <View style={{ gap: 8 }}>
              <Text style={styles.label}>Card color</Text>
              <View style={styles.row}>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Use neutral card color"
                  accessibilityState={{ selected: currentColor === null }}
                  onPress={() => onDispatch(managedSubjectCommand(managedSubject, { color: null }))}
                  style={{
                    width: 38,
                    height: 38,
                    borderRadius: 19,
                    borderWidth: currentColor === null ? 3 : 1,
                    borderColor: currentColor === null ? colors.ink : colors.line,
                    backgroundColor: colors.white,
                  }}
                />
                {(Object.keys(scoreCardTints) as ScoreCardColor[]).map((color) => (
                  <Pressable
                    key={color}
                    accessibilityRole="button"
                    accessibilityLabel={`Set card color to ${color}`}
                    accessibilityState={{ selected: currentColor === color }}
                    onPress={() => onDispatch(managedSubjectCommand(managedSubject, { color }))}
                    style={{
                      width: 38,
                      height: 38,
                      borderRadius: 19,
                      borderWidth: currentColor === color ? 3 : 1,
                      borderColor: currentColor === color ? colors.ink : colors.line,
                      backgroundColor: scoreCardTints[color],
                    }}
                  />
                ))}
              </View>
            </View>
          ) : (
            <Text style={styles.muted}>
              {isTeam
                ? 'Only a team member or the host can change this team’s color.'
                : 'Only you or the host can change this player’s color.'}
            </Text>
          )}
          {host && player && player.status !== 'departed' && (
            <View style={{ gap: 8 }}>
              <Text style={styles.label}>Player status</Text>
              <View style={styles.row}>
                <Button
                  title="Active"
                  small
                  secondary={player.status !== 'active'}
                  disabled={player.status === 'active'}
                  onPress={() =>
                    onDispatch({ type: 'player', playerId: player.id, status: 'active' })
                  }
                />
                <Button
                  title="View-only"
                  small
                  secondary={player.status !== 'view_only'}
                  disabled={player.status === 'view_only'}
                  onPress={() =>
                    onDispatch({ type: 'player', playerId: player.id, status: 'view_only' })
                  }
                />
              </View>
            </View>
          )}
        </>
      ) : null}
      {canScore && (
        <View style={styles.row}>
          {([-1, 1] as const).map((change) => (
            <Pressable
              key={change}
              accessibilityRole="button"
              accessibilityLabel={`Record ${change > 0 ? 'plus' : 'minus'} one point for ${subject.name}`}
              onPress={() => void onQuickScore(change)}
              style={{
                minWidth: 52,
                height: 42,
                borderRadius: 12,
                alignItems: 'center',
                justifyContent: 'center',
                backgroundColor: colors.white,
                borderWidth: 1,
                borderColor: change < 0 ? colors.danger : colors.line,
              }}
            >
              <Text
                style={{
                  color: colors.ink,
                  fontWeight: '600',
                }}
              >
                {change > 0 ? '+1' : '−1'}
              </Text>
            </Pressable>
          ))}
          <Button title="+ Record score" secondary small onPress={onScore} />
        </View>
      )}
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
  const [trackerId] = useState(score?.trackerId ?? game.settings.primaryTrackerId);
  const [value, setValue] = useState(score ? String(score.value) : '');
  const [error, setError] = useState<string | null>(null);
  const close = () => {
    const changed = value !== (score ? String(score.value) : '');
    if (!changed) return onClose();
    Alert.alert('Discard score change?', 'Your unsaved score change will be lost.', [
      { text: 'Keep editing', style: 'cancel' },
      { text: 'Discard', style: 'destructive', onPress: onClose },
    ]);
  };
  const submit = async () => {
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
  };
  return (
    <Modal
      animationType="slide"
      presentationStyle="pageSheet"
      allowSwipeDismissal
      onRequestClose={close}
    >
      <KeyboardAvoidingSurface>
        <SafeAreaView style={styles.page}>
          <SheetHandle onDismiss={close} />
          <ScrollView
            contentContainerStyle={styles.content}
            keyboardShouldPersistTaps="handled"
            keyboardDismissMode="on-drag"
          >
            <SheetHeader
              title={score ? 'Correct score' : 'Record score'}
              onClose={close}
              onDone={submit}
            />
            <Text style={styles.heading}>
              {subjects(game).find((subject) => subject.id === subjectId)?.name}
            </Text>
            <Text style={styles.title}>
              {leaderboard(game).find((row) => row.subjectId === subjectId)?.total ?? 0}
            </Text>
            <Field
              label="Score change"
              value={value}
              onChangeText={setValue}
              keyboardType="number-pad"
              autoFocus
            />
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={
                value.startsWith('-') ? 'Negative sign selected' : 'Positive sign selected'
              }
              onPress={() =>
                setValue(value.startsWith('-') ? value.slice(1) : `-${value.replace(/^\+/, '')}`)
              }
              style={{
                width: 156,
                height: 48,
                borderRadius: 14,
                alignItems: 'center',
                justifyContent: 'center',
                backgroundColor: value.startsWith('-') ? colors.red : colors.accentSoft,
              }}
            >
              <Text style={[styles.body, { color: colors.ink }]}>
                {value.startsWith('-') ? '− Negative' : '+ Positive'}
              </Text>
            </Pressable>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              keyboardShouldPersistTaps="handled"
            >
              <View style={[styles.row, { flexWrap: 'nowrap' }]}>
                {[-10, -5, -1, 1, 5, 10].map((change) => (
                  <Pressable
                    key={change}
                    accessibilityRole="button"
                    accessibilityLabel={`Adjust score ${change > 0 ? 'plus ' : 'minus '}${Math.abs(
                      change,
                    )}`}
                    onPress={() => setValue(String((Number(value) || 0) + change))}
                    style={{
                      width: 52,
                      height: 42,
                      borderRadius: 12,
                      alignItems: 'center',
                      justifyContent: 'center',
                      backgroundColor: colors.white,
                      borderWidth: 1,
                      borderColor: change < 0 ? colors.danger : colors.line,
                    }}
                  >
                    <Text
                      style={{
                        color: colors.ink,
                        fontWeight: '600',
                      }}
                    >
                      {change > 0 ? `+${change}` : String(change)}
                    </Text>
                  </Pressable>
                ))}
              </View>
            </ScrollView>
            <ErrorText error={error} />
            <Button title={score ? 'Save correction' : 'Record score'} onPress={submit} />
          </ScrollView>
        </SafeAreaView>
      </KeyboardAvoidingSurface>
    </Modal>
  );
}

function FinishGame({
  game,
  onConfirm,
  onTiebreak,
}: {
  game: Game;
  onConfirm: (command: Command) => Promise<void>;
  onTiebreak?: (scope: 'tied_leaders' | 'all_active') => Promise<void>;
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
      {game.settings.rounds !== 'none' && result.winners.length > 1 && onTiebreak && (
        <>
          <Text style={styles.label}>Tiebreak</Text>
          <View style={styles.row}>
            <Button
              title="Tied leaders"
              secondary
              onPress={async () => {
                await onTiebreak('tied_leaders');
                setOpen(false);
              }}
            />
            <Button
              title="Everyone"
              secondary
              onPress={async () => {
                await onTiebreak('all_active');
                setOpen(false);
              }}
            />
          </View>
        </>
      )}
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
            <Pressable
              key={subject.id}
              accessibilityRole="button"
              onPress={() =>
                setWinners(
                  winners.includes(subject.id)
                    ? winners.filter((id) => id !== subject.id)
                    : [...winners, subject.id],
                )
              }
              style={[styles.row, { padding: 12, borderRadius: 12, backgroundColor: colors.white }]}
            >
              {winners.includes(subject.id) && (
                <SymbolView
                  name={{ ios: 'checkmark', android: 'check' }}
                  size={18}
                  tintColor={colors.ink}
                />
              )}
              <Text style={styles.body}>{subject.name}</Text>
            </Pressable>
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
