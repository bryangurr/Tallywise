import { useEffect, useState } from 'react';
import { ActivityIndicator, AppState, Pressable, ScrollView, Text, View } from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import NetInfo from '@react-native-community/netinfo';
import * as Linking from 'expo-linking';
import { StatusBar } from 'expo-status-bar';
import type { Game } from '@tallywise/domain';
import type { Preset, SavedGame } from '@tallywise/client';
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
  const [setup, setSetup] = useState(false);
  const [editingPreset, setEditingPreset] = useState<Preset | undefined>();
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
        if (data.session && !data.session.user.is_anonymous) await runtime.finishAccountMerge();
      })
      .catch((error) => setError(message(error)));
  }, [runtime, online]);
  const created = (game: Game) => {
    setSetup(false);
    setEditingPreset(undefined);
    setGameId(game.id);
  };
  const main = !gameId && !setup;
  return (
    <SafeAreaProvider>
      <SafeAreaView style={styles.page}>
        <StatusBar style="dark" />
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
              tallywise<Text style={{ color: '#C17C4C' }}> ✳</Text>
            </Text>
            <Text style={styles.label}>
              {online ? 'Made for game night' : 'Offline · saved locally'}
            </Text>
          </View>
        </View>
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
          />
        ) : setup ? (
          <SetupScreen
            runtime={runtime}
            initial={editingPreset?.setup}
            presetId={editingPreset?.id}
            onCreated={created}
            onBack={() => {
              setSetup(false);
              setEditingPreset(undefined);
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
          <AccountScreen runtime={runtime} />
        ) : (
          <Library
            runtime={runtime}
            presetsOnly={tab === 'presets'}
            onStart={() => setSetup(true)}
            onOpen={setGameId}
            onEdit={(preset) => {
              setEditingPreset(preset);
              setSetup(true);
            }}
            onCreated={created}
          />
        )}
        {main && runtime && (
          <View
            style={{
              flexDirection: 'row',
              borderTopWidth: 1,
              borderColor: colors.line,
              paddingVertical: 8,
            }}
          >
            {[
              { id: 'home', label: 'My games', icon: '◫' },
              { id: 'presets', label: 'Presets', icon: '▤' },
              { id: 'join', label: 'Join', icon: '⊞' },
              { id: 'account', label: 'Account', icon: '◉' },
            ].map((item) => (
              <Pressable
                accessibilityRole="tab"
                accessibilityState={{ selected: tab === item.id }}
                key={item.id}
                onPress={() => setTab(item.id)}
                style={{ flex: 1, alignItems: 'center', paddingVertical: 8, gap: 3 }}
              >
                <Text style={{ fontSize: 22, color: tab === item.id ? colors.ink : colors.muted }}>
                  {item.icon}
                </Text>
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
          </View>
        )}
      </SafeAreaView>
    </SafeAreaProvider>
  );
}

function Library({
  runtime,
  presetsOnly,
  onStart,
  onOpen,
  onEdit,
  onCreated,
}: {
  runtime: Runtime;
  presetsOnly: boolean;
  onStart: () => void;
  onOpen: (id: string) => void;
  onEdit: (preset: Preset) => void;
  onCreated: (game: Game) => void;
}) {
  const [games, setGames] = useState<SavedGame[]>([]);
  const [presets, setPresets] = useState<Preset[]>([]);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    const refresh = async () => {
      try {
        setGames((await runtime.sessions.list()).reverse());
        setPresets(await runtime.sessions.presets());
      } catch (error) {
        setError(message(error));
      }
    };
    void refresh();
    return runtime.sessions.subscribe(() => {
      void refresh();
    });
  }, [runtime]);
  return (
    <ScrollView contentContainerStyle={styles.content}>
      <Text style={styles.label}>
        {presetsOnly ? 'Your tried-and-true setups' : 'Less counting. More playing.'}
      </Text>
      <Text style={styles.title}>
        {presetsOnly ? 'Ready for a rematch.' : 'Good company.\nGreat games.'}
      </Text>
      <Text style={styles.muted}>
        {presetsOnly
          ? 'Private presets make your next game quick. Each new game gets its own copy.'
          : 'A little friendly competition, with every point in its place.'}
      </Text>
      <ErrorText error={error} />
      <Card style={{ backgroundColor: colors.ink, borderColor: colors.ink, padding: 24 }}>
        <Text style={[styles.label, { color: '#BACBBC' }]}>Your next game night</Text>
        <Text style={[styles.heading, { color: colors.white, fontSize: 27 }]}>
          Pull up a chair.
        </Text>
        <Text style={[styles.muted, { color: '#D1D9CF' }]}>
          Start with two players and a score, or make it your own.
        </Text>
        <Button title="+ Start a game" secondary onPress={onStart} />
      </Card>
      {!presetsOnly && (
        <>
          <View style={styles.between}>
            <Text style={styles.heading}>Your table</Text>
            <Text style={styles.muted}>{games.length} saved</Text>
          </View>
          {!games.length && (
            <Card>
              <Text style={styles.heading}>A clean scoresheet.</Text>
              <Text style={styles.muted}>
                Your games save automatically. Start one above and pick it up here anytime.
              </Text>
            </Card>
          )}
          {games.map(({ game }) => (
            <Pressable key={game.id} accessibilityRole="button" onPress={() => onOpen(game.id)}>
              <Card>
                <View style={styles.between}>
                  <Text style={[styles.heading, { flex: 1 }]}>{game.name}</Text>
                  <Text style={styles.body}>↗</Text>
                </View>
                <Text style={styles.muted}>
                  {game.settings.gameType === 'team'
                    ? game.teams.length + ' teams'
                    : game.players.length + ' players'}{' '}
                  ·{' '}
                  {game.lifecycle === 'confirmed' ? 'Finished' : game.paused ? 'Paused' : 'In play'}{' '}
                  · {game.shared ? 'Shared' : 'Local'}
                </Text>
              </Card>
            </Pressable>
          ))}
        </>
      )}
      <Text style={styles.heading}>Private presets</Text>
      {!presets.length && (
        <Text style={styles.muted}>
          Save a setup before or during play to make the next game easier.
        </Text>
      )}
      {presets.map((preset) => (
        <Card key={preset.id}>
          <Text style={styles.heading}>{preset.name}</Text>
          <Text style={styles.muted}>
            {preset.setup.players?.length ?? 2} players · {preset.setup.trackers?.length ?? 1}{' '}
            trackers
          </Text>
          <View style={styles.row}>
            <Button
              title="Play again →"
              small
              onPress={async () => {
                try {
                  onCreated(await runtime.sessions.create(preset.setup));
                } catch (error) {
                  setError(message(error));
                }
              }}
            />
            <Button title="Edit preset" small secondary onPress={() => onEdit(preset)} />
          </View>
        </Card>
      ))}
    </ScrollView>
  );
}
