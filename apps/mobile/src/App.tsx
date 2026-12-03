import { useEffect, useState } from 'react';
import { ActivityIndicator, Alert, Pressable, ScrollView, Text, View } from 'react-native';
import NetInfo from '@react-native-community/netinfo';
import { StatusBar } from 'expo-status-bar';
import { SymbolView } from 'expo-symbols';
import { deriveLibraryView, type Preset, type SavedGame } from '@tallywise/client';
import type { ThemeMode } from '@tallywise/theme';
import type { Runtime } from './runtime';
import { useAppState, type AppTab } from './AppState';
import { Button, Card, colors, ErrorText, KeyboardAvoidingSurface, message, styles } from './ui';
import { SetupScreen } from './SetupScreen';
import { GameScreen } from './GameScreen';
import { GameCard } from './GameCard';
import { GamePreview } from './GamePreview';
import { JoinScreen } from './JoinScreen';
import { AccountScreen } from './AccountScreen';

export default function App({
  tab,
  navigate,
  mode,
}: {
  tab: AppTab;
  navigate: (tab: AppTab) => void;
  mode: ThemeMode;
}) {
  const {
    runtime,
    error,
    accountSyncFailed,
    accountSyncRecovered,
    canRetryAccountSync,
    retryAccountSync,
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
      <StatusBar style={mode === 'dark' ? 'light' : 'dark'} />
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
          {canRetryAccountSync && (
            <Button
              title="Retry sync"
              small
              secondary
              disabled={!online}
              onPress={retryAccountSync}
            />
          )}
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
            onSyncFailed={pendingShareGameId ? accountSyncFailed : undefined}
            onSyncRecovered={accountSyncRecovered}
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
      </KeyboardAvoidingSurface>
    </>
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
  const [previewGameId, setPreviewGameId] = useState<string | null>(null);
  const [selectedGameIds, setSelectedGameIds] = useState<string[] | null>(null);
  const [deletingGames, setDeletingGames] = useState(false);
  useEffect(() => {
    if (presetsOnly) setSelectedGameIds(null);
  }, [presetsOnly]);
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
      `${shared ? (online ? 'This shared game will be permanently removed for everyone. ' : 'This shared game will be removed for everyone after your deletion syncs. ') : ''}${(shared || record.cloud) && !online ? 'Your deletion will be saved on this device until you reconnect. ' : ''}This cannot be undone.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete game',
          style: 'destructive',
          onPress: () => {
            void runtime.sessions
              .deleteGame(record.game.id, { offline: !online })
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
  const canDeleteOngoing = gameFilter === 'home' || gameFilter === 'ongoing';
  const editingGames = selectedGameIds !== null;
  const canSelectGame = (record: SavedGame) =>
    record.game.hostId === runtime.sessions.actor.identityId;
  const selectedGames = visibleGames.filter(
    (record) => canSelectGame(record) && selectedGameIds?.includes(record.game.id),
  );
  const requiresInternet = selectedGames.some(({ game, cloud }) => game.shared || cloud);
  const selectGame = (id: string) => {
    setSelectedGameIds((ids) =>
      ids?.includes(id) ? ids.filter((item) => item !== id) : [...(ids ?? []), id],
    );
  };
  const showGames = (filter: typeof gameFilter) => {
    setSelectedGameIds(null);
    setGameFilter(filter);
  };
  const deleteSelectedGames = async () => {
    setDeletingGames(true);
    try {
      const network = requiresInternet ? await NetInfo.fetch() : null;
      const { deletedIds, failures } = await runtime.sessions.deleteGames(
        selectedGames.map(({ game }) => game.id),
        { online: network?.isInternetReachable === true },
      );
      setSelectedGameIds(failures.length ? failures.map(({ gameId }) => gameId) : null);
      if (failures.length) {
        const detail = failures
          .slice(0, 3)
          .map(({ gameName, message }) => `${gameName} — ${message}`);
        if (failures.length > detail.length) {
          detail.push(`And ${failures.length - detail.length} more.`);
        }
        Alert.alert(
          'Some games could not be deleted',
          [
            `Deleted ${deletedIds.length} of ${selectedGames.length} selected games.`,
            ...detail,
          ].join('\n\n'),
        );
      }
    } catch (error) {
      Alert.alert('Could not delete selected games', message(error));
    } finally {
      setDeletingGames(false);
    }
  };
  const confirmSelectedGames = () => {
    const count = selectedGames.length;
    const noun = count === 1 ? 'game' : 'games';
    Alert.alert(
      `Delete ${count} ${noun}?`,
      `${selectedGames.some(({ game }) => game.shared) ? 'Shared games will be permanently removed for everyone. ' : ''}This cannot be undone.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: `Delete ${count} ${noun}`,
          style: 'destructive',
          onPress: () => void deleteSelectedGames(),
        },
      ],
    );
  };
  const gamesHeader = (
    <>
      <View style={styles.between}>
        <Text style={styles.heading}>
          {gameFilter === 'home'
            ? 'My games'
            : gameFilter === 'past'
              ? 'Past games'
              : 'Ongoing games'}
        </Text>
        <Button
          title={editingGames ? 'Cancel' : 'Edit'}
          small
          secondary
          disabled={deletingGames || (!editingGames && !visibleGames.some(canSelectGame))}
          onPress={() => {
            setPreviewGameId(null);
            setSelectedGameIds(editingGames ? null : []);
          }}
        />
      </View>
      {editingGames && (
        <>
          <View style={styles.between}>
            <Text style={styles.muted}>{selectedGames.length} selected</Text>
            <Button
              title={deletingGames ? 'Deleting…' : 'Delete selected'}
              small
              danger
              disabled={deletingGames || !selectedGames.length || (requiresInternet && !online)}
              onPress={confirmSelectedGames}
            />
          </View>
          {requiresInternet && !online && (
            <Text style={styles.muted}>Connect to the internet to delete the selected games.</Text>
          )}
        </>
      )}
    </>
  );
  const gameCards = visibleGames.map((record) => (
    <GameCard
      key={record.game.id}
      record={record}
      onOpen={editingGames ? selectGame : onOpen}
      onPreview={editingGames ? undefined : setPreviewGameId}
      onDelete={
        !editingGames && canDeleteOngoing && canSelectGame(record)
          ? () => confirmDelete(record)
          : undefined
      }
      selection={
        editingGames
          ? {
              checked: Boolean(selectedGameIds.includes(record.game.id)),
              disabled: deletingGames || !canSelectGame(record),
              hostOnly: !canSelectGame(record),
            }
          : undefined
      }
    />
  ));
  const previewGame =
    !presetsOnly && !editingGames && games.find(({ game }) => game.id === previewGameId);
  const list = (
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
                backgroundColor: colors.soft,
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
                  backgroundColor: presetLayout === layout ? colors.primary : 'transparent',
                }}
              >
                <SymbolView
                  name={{
                    ios: layout === 'cards' ? 'square.grid.2x2' : 'list.bullet',
                    android: layout === 'cards' ? 'grid_view' : 'format_list_bulleted',
                  }}
                  size={21}
                  tintColor={presetLayout === layout ? colors.primaryText : colors.ink}
                />
              </Pressable>
            ))}
          </View>
          <Button title="Start a game" onPress={onStart} />
        </>
      ) : gameFilter === 'home' ? (
        <>
          {gamesHeader}
          {!editingGames && <Button title="Start a game" onPress={onStart} />}
          <Text style={styles.heading}>Ongoing</Text>
          {library.state === 'loading' ? (
            <View style={{ paddingVertical: 18 }}>
              <ActivityIndicator color={colors.ink} />
            </View>
          ) : library.state === 'empty' ? (
            <Text style={styles.muted}>No games are happening right now.</Text>
          ) : (
            gameCards
          )}
          {!editingGames && library.hasMoreOngoing && (
            <Button title="See all ongoing" small secondary onPress={() => showGames('ongoing')} />
          )}
          {!editingGames && library.past.length > 0 && (
            <Button title="Past games" small secondary onPress={() => showGames('past')} />
          )}
        </>
      ) : (
        <>
          <Button
            title="‹ My games"
            small
            secondary
            disabled={deletingGames}
            onPress={() => showGames('home')}
          />
          {gamesHeader}
          {gameCards}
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
  return (
    <>
      {list}
      {previewGame && (
        <GamePreview game={previewGame.game} onClose={() => setPreviewGameId(null)} />
      )}
    </>
  );
}
