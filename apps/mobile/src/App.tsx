import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, Text, View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { SymbolView } from 'expo-symbols';
import { deriveLibraryView, type Preset, type SavedGame } from '@tallywise/client';
import type { Runtime } from './runtime';
import { useAppState, type AppTab } from './AppState';
import { Button, Card, colors, ErrorText, KeyboardAvoidingSurface, message, styles } from './ui';
import { SetupScreen } from './SetupScreen';
import { GameScreen } from './GameScreen';
import { JoinScreen } from './JoinScreen';
import { AccountScreen } from './AccountScreen';

export default function App({ tab, navigate }: { tab: AppTab; navigate: (tab: AppTab) => void }) {
  const {
    runtime,
    error,
    gameId,
    setGameId,
    pendingShareGameId,
    setPendingShareGameId,
    setup,
    setSetup,
    editingPreset,
    setEditingPreset,
    setupInitial,
    setSetupInitial,
    setupStartAt,
    setSetupStartAt,
    initialCode,
    online,
    created,
  } = useAppState();
  return (
    <>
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
      <KeyboardAvoidingSurface>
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
              navigate('account');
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
      </KeyboardAvoidingSurface>
    </>
  );
}

function Library({
  runtime,
  presetsOnly,
  onStart,
  onStartPreset,
  onOpen,
  onEdit,
}: {
  runtime: Runtime;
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
  const visibleGames =
    gameFilter === 'past'
      ? library.past
      : gameFilter === 'ongoing'
        ? library.ongoing
        : library.homeOngoing;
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
              <GameCard key={record.game.id} record={record} onOpen={onOpen} />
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
            <GameCard key={record.game.id} record={record} onOpen={onOpen} />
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

function GameCard({ record, onOpen }: { record: SavedGame; onOpen: (id: string) => void }) {
  const { game } = record;
  const count = game.settings.gameType === 'team' ? game.teams.length : game.players.length;
  const noun = game.settings.gameType === 'team' ? 'team' : 'player';
  return (
    <Pressable accessibilityRole="button" onPress={() => onOpen(game.id)}>
      <Card>
        <Text style={styles.heading}>{game.name}</Text>
        <Text style={styles.muted}>
          {count} {noun}
          {count === 1 ? '' : 's'}
        </Text>
      </Card>
    </Pressable>
  );
}
