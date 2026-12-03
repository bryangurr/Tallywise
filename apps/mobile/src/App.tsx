import { useEffect, useState } from 'react';
import { ActivityIndicator, Alert, ScrollView, Text, View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { deriveLibraryView, type SavedGame } from '@tallywise/client';
import type { ThemeMode } from '@tallywise/theme';
import type { Runtime } from './runtime';
import { useAppState, type AppTab } from './AppState';
import { Button, colors, ErrorText, KeyboardAvoidingSurface, message, styles } from './ui';
import { SetupScreen } from './SetupScreen';
import { GameScreen } from './GameScreen';
import { GameCard } from './GameCard';
import { GamePreview } from './GamePreview';
import { JoinScreen } from './JoinScreen';
import { AccountScreen } from './AccountScreen';
import { PresetLibrary } from './PresetLibrary';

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
  const startGame = () => {
    setEditingPreset(undefined);
    setSetupInitial(undefined);
    setSetupStartAt('name');
    setSetup(true);
  };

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
            online={online}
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
        ) : tab === 'presets' ? (
          <PresetLibrary
            runtime={runtime}
            online={online}
            onNew={startGame}
            onStart={(preset) => {
              setEditingPreset(undefined);
              setSetupInitial(preset);
              setSetupStartAt('rules');
              setSetup(true);
            }}
            onEdit={(preset) => {
              setEditingPreset(preset);
              setSetupInitial(undefined);
              setSetupStartAt('rules');
              setSetup(true);
            }}
          />
        ) : (
          <Library runtime={runtime} online={online} onStart={startGame} onOpen={setGameId} />
        )}
      </KeyboardAvoidingSurface>
    </>
  );
}

function Library({
  runtime,
  online,
  onStart,
  onOpen,
}: {
  runtime: Runtime;
  online: boolean;
  onStart: () => void;
  onOpen: (id: string) => void;
}) {
  const [games, setGames] = useState<SavedGame[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [gameFilter, setGameFilter] = useState<'home' | 'ongoing' | 'past'>('home');
  const [previewGameId, setPreviewGameId] = useState<string | null>(null);
  useEffect(() => {
    const refresh = async () => {
      try {
        setGames(await runtime.sessions.list());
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
  const previewGame = games.find(({ game }) => game.id === previewGameId);
  const list = (
    <ScrollView contentContainerStyle={styles.content}>
      <ErrorText error={error} />
      {gameFilter === 'home' ? (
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
                onPreview={setPreviewGameId}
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
              onPreview={setPreviewGameId}
              onDelete={
                canDeleteOngoing && record.game.hostId === runtime.sessions.actor.identityId
                  ? () => confirmDelete(record)
                  : undefined
              }
            />
          ))}
        </>
      )}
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
