import { createContext, useContext, useEffect, useState, type PropsWithChildren } from 'react';
import { Alert, AppState } from 'react-native';
import NetInfo from '@react-native-community/netinfo';
import type { Game } from '@tallywise/domain';
import type { Preset } from '@tallywise/client';
import { openRuntime, type Runtime } from './runtime';
import { message } from './ui';
import { latestAppError, updateAppErrors } from './app-errors';

export type AppTab = 'home' | 'presets' | 'join' | 'account';

type AppStateValue = {
  runtime: Runtime | null;
  error: string | null;
  accountSyncRecovered: () => void;
  setError: (error: string | null) => void;
  gameId: string | null;
  setGameId: (id: string | null) => void;
  pendingShareGameId: string | null;
  setPendingShareGameId: (id: string | null) => void;
  setup: boolean;
  setSetup: (setup: boolean) => void;
  editingPreset: Preset | undefined;
  setEditingPreset: (preset: Preset | undefined) => void;
  setupInitial: Preset | undefined;
  setSetupInitial: (preset: Preset | undefined) => void;
  setupStartAt: 'name' | 'rules';
  setSetupStartAt: (screen: 'name' | 'rules') => void;
  initialCode: string;
  setInitialCode: (code: string) => void;
  online: boolean;
  created: (game: Game) => void;
};

const AppStateContext = createContext<AppStateValue | null>(null);

export function AppStateProvider({ children }: PropsWithChildren) {
  const [runtime, setRuntime] = useState<Runtime | null>(null);
  const [appErrors, setAppErrors] = useState<{ operation: string; message: string }[]>([]);
  const error = latestAppError(appErrors);
  const setError = (next: string | null, operation = 'app') =>
    setAppErrors((errors) => updateAppErrors(errors, operation, next));
  const accountSyncRecovered = () => setError(null, 'account-restore');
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
      .then((opened) => {
        setRuntime(opened);
        setError(null, 'runtime');
      })
      .catch((error) => setError(message(error), 'runtime'));
    return NetInfo.addEventListener((state) =>
      setOnline(Boolean(state.isConnected && state.isInternetReachable !== false)),
    );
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
    let cancelled = false;
    let authorized = false;
    let retrying = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let retryCount = 0;
    const retry = async () => {
      if (cancelled || !authorized || retrying) return;
      retrying = true;
      try {
        const rejected = await runtime.sessions.syncPendingDeletions();
        setError(null, 'pending-deletions');
        for (const deletion of rejected)
          Alert.alert(
            'Could not delete game',
            `${deletion.gameName} remains in your Ongoing games. ${deletion.message}`,
          );
        if (await runtime.sessions.hasPendingDeletions()) {
          const delays = [2_000, 5_000, 15_000];
          const delay = delays[Math.min(retryCount, delays.length - 1)]!;
          retryCount += 1;
          timer = setTimeout(() => {
            timer = undefined;
            void retry();
          }, delay);
        } else {
          retryCount = 0;
          timer = undefined;
        }
      } catch (error) {
        setError(message(error), 'pending-deletions');
      } finally {
        retrying = false;
      }
    };
    const unsubscribe = runtime.sessions.subscribe(() => {
      if (authorized && !timer) {
        retryCount = 0;
        void retry();
      }
    });
    const lifecycle = AppState.addEventListener('change', (state) => {
      if (state === 'active' && authorized && !timer) {
        retryCount = 0;
        void retry();
      }
    });
    void runtime.client.auth
      .getSession()
      .then(async ({ data }) => {
        if (!data.session) {
          setError(null, 'account-restore');
          return;
        }
        if (data.session.user.is_anonymous) await runtime.restoreCloud();
        else await runtime.finishAccountMerge();
        setError(null, 'account-restore');
        authorized = true;
        await retry();
      })
      .catch((error) => setError(message(error), 'account-restore'));
    return () => {
      cancelled = true;
      if (timer) clearTimeout(timer);
      unsubscribe();
      lifecycle.remove();
    };
  }, [runtime, online]);

  const created = (game: Game) => {
    setSetup(false);
    setEditingPreset(undefined);
    setSetupInitial(undefined);
    setGameId(game.id);
  };

  return (
    <AppStateContext.Provider
      value={{
        runtime,
        error,
        accountSyncRecovered,
        setError,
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
        setInitialCode,
        online,
        created,
      }}
    >
      {children}
    </AppStateContext.Provider>
  );
}

export function useAppState() {
  const value = useContext(AppStateContext);
  if (!value) throw new Error('App state is not available outside AppStateProvider.');
  return value;
}
