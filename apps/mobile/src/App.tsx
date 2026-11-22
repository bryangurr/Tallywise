import { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  AppState,
  PanResponder,
  Pressable,
  ScrollView,
  Text,
  View,
} from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import NetInfo from '@react-native-community/netinfo';
import * as Linking from 'expo-linking';
import { StatusBar } from 'expo-status-bar';
import { GlassView } from 'expo-glass-effect';
import { SymbolView } from 'expo-symbols';
import type { Game } from '@tallywise/domain';
import { deriveLibraryView, type Preset, type SavedGame } from '@tallywise/client';
import { openRuntime, type Runtime } from './runtime';
import { Button, Card, colors, ErrorText, message, styles } from './ui';
import { SetupScreen } from './SetupScreen';
import { GameScreen } from './GameScreen';
import { JoinScreen, invitationCode } from './JoinScreen';
import { AccountScreen } from './AccountScreen';

export default function App() {
  const [runtime, setRuntime] = useState<Runtime | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [tab, setTab] = useState('home');
  const [gameId, setGameId] = useState<string | null>(null);
  const [pendingShareGameId, setPendingShareGameId] = useState<string | null>(null);
  const [setup, setSetup] = useState(false);
  const [editingPreset, setEditingPreset] = useState<Preset | undefined>();
  const [setupInitial, setSetupInitial] = useState<Preset | undefined>();
  const [setupStartAt, setSetupStartAt] = useState<'name' | 'rules'>('name');
  const [initialCode, setInitialCode] = useState('');
  const [online, setOnline] = useState(true);
  useEffect(() => {
    void openRuntime()
      .then(setRuntime)
      .catch((error) => setError(message(error)));
    return NetInfo.addEventListener((state) =>
      setOnline(Boolean(state.isConnected && state.isInternetReachable !== false)),
    );
  }, []);
  useEffect(() => {
    const handle = (url: string | null) => {
      if (!url) return;
      const code = invitationCode(url);
      if (code) {
        setInitialCode(code);
        setGameId(null);
        setSetup(false);
        setTab('join');
      }
    };
    void Linking.getInitialURL().then(handle);
    const listener = Linking.addEventListener('url', (event) => handle(event.url));
    return () => listener.remove();
  }, []);
  useEffect(() => {
    if (!runtime?.client) return;
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') runtime.client!.auth.startAutoRefresh();
      else runtime.client!.auth.stopAutoRefresh();
    });
    runtime.client.auth.startAutoRefresh();
    return () => {
      subscription.remove();
      runtime.client!.auth.stopAutoRefresh();
    };
  }, [runtime]);
  useEffect(() => {
    if (!runtime?.client || !online) return;
    void runtime.client.auth
      .getSession()
      .then(async ({ data }) => {
        if (!data.session) return;
        if (data.session.user.is_anonymous) await runtime.restoreCloud();
        else await runtime.finishAccountMerge();
      })
      .catch((error) => setError(message(error)));
  }, [runtime, online]);
  const created = (game: Game) => {
    setSetup(false);
    setEditingPreset(undefined);
    setSetupInitial(undefined);
    setGameId(game.id);
  };
  const main = !gameId && !setup;
  return (
    <SafeAreaProvider>
      <SafeAreaView style={styles.page}>
        <StatusBar style="dark" />
        {!setup && !gameId && tab !== 'account' && (
          <View
            style={{
              paddingHorizontal: 22,
              paddingVertical: 14,
              borderBottomWidth: 1,
              borderColor: colors.line,
            }}
          >
            <View style={styles.between}>
              <Text
                style={{ fontSize: 22, fontWeight: '800', letterSpacing: -0.8, color: colors.ink }}
              >
                tallywise
              </Text>
            </View>
          </View>
        )}
        {runtime && error && (
          <View style={{ paddingHorizontal: 22 }}>
            <ErrorText error={error} />
          </View>
        )}
        {!runtime ? (
          <View style={styles.content}>
            <ActivityIndicator color={colors.ink} />
            <ErrorText error={error} />
          </View>
        ) : gameId ? (
          <GameScreen
            runtime={runtime}
            gameId={gameId}
            online={online}
            onBack={() => setGameId(null)}
            onRequestSignIn={() => {
              setPendingShareGameId(gameId);
              setGameId(null);
              setTab('account');
            }}
            resumeShare={pendingShareGameId === gameId}
            onShareResumed={() => setPendingShareGameId(null)}
          />
        ) : setup ? (
          <SetupScreen
            runtime={runtime}
            initial={editingPreset?.setup ?? setupInitial?.setup}
            presetId={editingPreset?.id}
            presetName={editingPreset?.name ?? setupInitial?.name}
            startAt={setupStartAt}
            onCreated={created}
            onBack={() => {
              setSetup(false);
              setEditingPreset(undefined);
              setSetupInitial(undefined);
            }}
          />
        ) : tab === 'join' ? (
          <JoinScreen
            key={initialCode}
            runtime={runtime}
            initialCode={initialCode}
            onJoined={setGameId}
          />
        ) : tab === 'account' ? (
          <AccountScreen
            runtime={runtime}
            onSignedIn={() => {
              if (pendingShareGameId) setGameId(pendingShareGameId);
            }}
          />
        ) : (
          <Library
            runtime={runtime}
            online={online}
            presetsOnly={tab === 'presets'}
            onStart={() => {
              setEditingPreset(undefined);
              setSetupInitial(undefined);
              setSetupStartAt('name');
              setSetup(true);
            }}
            onStartPreset={(preset) => {
              setEditingPreset(undefined);
              setSetupInitial(preset);
              setSetupStartAt('rules');
              setSetup(true);
            }}
            onOpen={setGameId}
            onEdit={(preset) => {
              setEditingPreset(preset);
              setSetupInitial(undefined);
              setSetupStartAt('rules');
              setSetup(true);
            }}
          />
        )}
        {main && runtime && (
          <GlassView
            glassEffectStyle="regular"
            tintColor={colors.paper}
            style={{
              flexDirection: 'row',
              borderTopWidth: 1,
              borderColor: colors.line,
              paddingVertical: 8,
            }}
          >
            {(
              [
                {
                  id: 'home',
                  label: 'My games',
                  icon: { ios: 'gamecontroller.fill', android: 'sports_esports' },
                },
                {
                  id: 'presets',
                  label: 'Presets',
                  icon: { ios: 'bookmark', android: 'bookmarks' },
                },
                {
                  id: 'join',
                  label: 'Join',
                  icon: { ios: 'qrcode.viewfinder', android: 'qr_code_scanner' },
                },
                {
                  id: 'account',
                  label: 'Account',
                  icon: { ios: 'person.crop.circle', android: 'account_circle' },
                },
              ] as const
            ).map((item) => (
              <Pressable
                accessibilityRole="tab"
                accessibilityState={{ selected: tab === item.id }}
                key={item.id}
                onPress={() => setTab(item.id)}
                style={{ flex: 1, alignItems: 'center', paddingVertical: 8, gap: 3 }}
              >
                <SymbolView
                  name={item.icon}
                  size={22}
                  tintColor={tab === item.id ? colors.ink : colors.muted}
                />
                <Text
                  style={{
                    fontSize: 11,
                    color: tab === item.id ? colors.ink : colors.muted,
                    fontWeight: tab === item.id ? '700' : '400',
                  }}
                >
                  {item.label}
                </Text>
              </Pressable>
            ))}
          </GlassView>
        )}
      </SafeAreaView>
    </SafeAreaProvider>
  );
}

function Library({
  runtime,
  online,
  presetsOnly,
  onStart,
  onStartPreset,
  onOpen,
  onEdit,
}: {
  runtime: Runtime;
  online: boolean;
  presetsOnly: boolean;
  onStart: () => void;
  onStartPreset: (preset: Preset) => void;
  onOpen: (id: string) => void;
  onEdit: (preset: Preset) => void;
}) {
  const [games, setGames] = useState<SavedGame[]>([]);
  const [presets, setPresets] = useState<Preset[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [gameFilter, setGameFilter] = useState<'home' | 'ongoing' | 'past'>('home');
  const [presetLayout, setPresetLayout] = useState<'cards' | 'list'>('cards');
  useEffect(() => {
    const refresh = async () => {
      try {
        setGames(await runtime.sessions.list());
        setPresets(await runtime.sessions.presets());
        setPresetLayout(await runtime.sessions.preference('preset-layout', 'cards'));
      } catch (error) {
        setError(message(error));
      } finally {
        setLoaded(true);
      }
    };
    void refresh();
    return runtime.sessions.subscribe(() => {
      void refresh();
    });
  }, [runtime]);
  const library = deriveLibraryView(games, !loaded);
  const confirmDelete = (record: SavedGame) => {
    const shared = record.game.shared;
    Alert.alert(
      'Delete this game?',
      `${shared ? 'This shared game will be permanently removed for everyone. ' : ''}This cannot be undone.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete game',
          style: 'destructive',
          onPress: () => {
            void runtime.sessions
              .deleteGame(record.game.id)
              .catch((error) => Alert.alert('Could not delete game', message(error)));
          },
        },
      ],
    );
  };
  const visibleGames =
    gameFilter === 'past'
      ? library.past
      : gameFilter === 'ongoing'
        ? library.ongoing
        : library.homeOngoing;
  const canDeleteOngoing = (gameFilter === 'home' || gameFilter === 'ongoing') && online;
  return (
    <ScrollView contentContainerStyle={styles.content}>
      <ErrorText error={error} />
      {presetsOnly ? (
        <>
          <Text style={styles.heading}>Rule presets</Text>
          <Text style={styles.muted}>Start a game with saved rules or edit a preset.</Text>
          <View
            style={[
              styles.row,
              {
                alignSelf: 'flex-start',
                backgroundColor: colors.green,
                borderRadius: 100,
                padding: 4,
              },
            ]}
          >
            {(['cards', 'list'] as const).map((layout) => (
              <Pressable
                key={layout}
                accessibilityRole="button"
                accessibilityState={{ selected: presetLayout === layout }}
                onPress={() => {
                  setPresetLayout(layout);
                  void runtime.sessions.setPreference('preset-layout', layout);
                }}
                style={{
                  borderRadius: 100,
                  padding: 10,
                  backgroundColor: presetLayout === layout ? colors.ink : 'transparent',
                }}
              >
                <SymbolView
                  name={{
                    ios: layout === 'cards' ? 'square.grid.2x2' : 'list.bullet',
                    android: layout === 'cards' ? 'grid_view' : 'format_list_bulleted',
                  }}
                  size={21}
                  tintColor={presetLayout === layout ? colors.white : colors.ink}
                />
              </Pressable>
            ))}
          </View>
          <Button title="Start a game" onPress={onStart} />
        </>
      ) : gameFilter === 'home' ? (
        <>
          <Text style={styles.heading}>My games</Text>
          <Button title="Start a game" onPress={onStart} />
          <Text style={styles.heading}>Ongoing</Text>
          {library.state === 'loading' ? (
            <View style={{ paddingVertical: 18 }}>
              <ActivityIndicator color={colors.ink} />
            </View>
          ) : library.state === 'empty' ? (
            <Text style={styles.muted}>No games are happening right now.</Text>
          ) : (
            visibleGames.map((record) => (
              <GameCard
                key={record.game.id}
                record={record}
                onOpen={onOpen}
                onDelete={
                  canDeleteOngoing && record.game.hostId === runtime.sessions.actor.identityId
                    ? () => confirmDelete(record)
                    : undefined
                }
              />
            ))
          )}
          {library.hasMoreOngoing && (
            <Button
              title="See all ongoing"
              small
              secondary
              onPress={() => setGameFilter('ongoing')}
            />
          )}
          {library.past.length > 0 && (
            <Button title="Past games" small secondary onPress={() => setGameFilter('past')} />
          )}
        </>
      ) : (
        <>
          <Button title="‹ My games" small secondary onPress={() => setGameFilter('home')} />
          <Text style={styles.heading}>
            {gameFilter === 'past' ? 'Past games' : 'Ongoing games'}
          </Text>
          {visibleGames.map((record) => (
            <GameCard
              key={record.game.id}
              record={record}
              onOpen={onOpen}
              onDelete={
                canDeleteOngoing && record.game.hostId === runtime.sessions.actor.identityId
                  ? () => confirmDelete(record)
                  : undefined
              }
            />
          ))}
        </>
      )}
      {presetsOnly && <Text style={styles.heading}>Rule presets</Text>}
      {presetsOnly && !presets.length && (
        <Text style={styles.muted}>Save rules as a preset to reuse them in a future game.</Text>
      )}
      {presetsOnly &&
        presets.map((preset) => (
          <Card
            key={preset.id}
            style={
              presetLayout === 'list' ? { paddingVertical: 12, paddingHorizontal: 14 } : undefined
            }
          >
            <View
              style={presetLayout === 'list' ? [styles.row, { flexWrap: 'nowrap' }] : { gap: 12 }}
            >
              <View style={{ flex: 1, gap: 4 }}>
                <Text style={styles.heading}>{preset.name}</Text>
                <Text style={styles.muted}>
                  {preset.setup.settings?.scoringFormat === 'life' ? 'Life' : 'Score'} ·{' '}
                  {preset.setup.settings?.rounds === 'fixed'
                    ? `${preset.setup.settings.plannedRounds ?? 5} rounds`
                    : preset.setup.settings?.rounds === 'open_ended'
                      ? 'Open-ended rounds'
                      : 'No rounds'}
                </Text>
              </View>
              <Button title="Start" small onPress={() => onStartPreset(preset)} />
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`Edit ${preset.name}`}
                onPress={() => onEdit(preset)}
                hitSlop={10}
              >
                <SymbolView
                  name={{ ios: 'pencil', android: 'edit' }}
                  size={21}
                  tintColor={colors.ink}
                />
              </Pressable>
            </View>
          </Card>
        ))}
    </ScrollView>
  );
}

function GameCard({
  record,
  onOpen,
  onDelete,
}: {
  record: SavedGame;
  onOpen: (id: string) => void;
  onDelete?: () => void;
}) {
  const { game } = record;
  const [revealed, setRevealed] = useState(false);
  const swipe = useMemo(
    () =>
      PanResponder.create({
        onMoveShouldSetPanResponder: (_, gesture) =>
          Boolean(onDelete) &&
          Math.abs(gesture.dx) > 10 &&
          Math.abs(gesture.dx) > Math.abs(gesture.dy),
        onPanResponderRelease: (_, gesture) => {
          if (gesture.dx < -48) setRevealed(true);
          else if (gesture.dx > 36) setRevealed(false);
        },
      }),
    [onDelete],
  );
  const count = game.settings.gameType === 'team' ? game.teams.length : game.players.length;
  const noun = game.settings.gameType === 'team' ? 'team' : 'player';
  return (
    <View {...swipe.panHandlers} style={{ position: 'relative' }}>
      {onDelete && revealed && (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Delete game"
          onPress={onDelete}
          style={{
            position: 'absolute',
            right: 0,
            top: 0,
            bottom: 0,
            width: 82,
            alignItems: 'center',
            justifyContent: 'center',
            backgroundColor: '#A64035',
            borderRadius: 20,
          }}
        >
          <SymbolView
            name={{ ios: 'trash', android: 'delete' }}
            size={22}
            tintColor={colors.white}
          />
          <Text style={{ color: colors.white, fontSize: 12, fontWeight: '700' }}>Delete</Text>
        </Pressable>
      )}
      <Pressable
        accessibilityRole="button"
        onPress={() => {
          if (revealed) setRevealed(false);
          else onOpen(game.id);
        }}
        style={{ transform: [{ translateX: revealed ? -82 : 0 }] }}
      >
        <Card>
          <Text style={styles.heading}>{game.name}</Text>
          <Text style={styles.muted}>
            {count} {noun}
            {count === 1 ? '' : 's'}
          </Text>
        </Card>
      </Pressable>
    </View>
  );
}
