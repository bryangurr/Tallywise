import {
  createContext,
  useContext,
  useEffect,
  useRef,
  useState,
  type Dispatch,
  type PropsWithChildren,
  type SetStateAction,
} from 'react';
import { Alert, AppState, useColorScheme } from 'react-native';
import NetInfo from '@react-native-community/netinfo';
import { canReachInternet } from './network';
import type { Game } from '@tallywise/domain';
import type { Preset } from '@tallywise/client';
import type { ThemeMode } from '@tallywise/theme';
import { openRuntime, type Runtime } from './runtime';
import { message } from './ui';
import { latestAppError, updateAppErrors } from './app-errors';
import { createAccountRestore } from './account-restore';
import {
  loadAppearancePreference,
  saveAppearancePreference,
  type AppearancePreference,
} from './appearance-preference';
import { setThemeMode } from './theme';

export type AppTab = 'home' | 'presets' | 'players' | 'join' | 'account';

type AppStateValue = {
  runtime: Runtime | null;
  appearance: AppearancePreference;
  mode: ThemeMode;
  setAppearance: (preference: AppearancePreference) => Promise<void>;
  error: string | null;
  accountSyncFailed: (detail: string) => void;
  accountSyncRecovered: () => void;
  canRetryAccountSync: boolean;
  retryAccountSync: () => void;
  setError: (error: string | null) => void;
  gameId: string | null;
  setGameId: Dispatch<SetStateAction<string | null>>;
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
  const [appearance, setAppearancePreference] = useState<AppearancePreference>('auto');
  const systemAppearance = useColorScheme();
  const mode = appearance === 'auto' ? (systemAppearance ?? 'light') : appearance;
  setThemeMode(mode);

  async function setAppearance(preference: AppearancePreference) {
    if (!runtime) return;
    await saveAppearancePreference(runtime.store, preference);
    setAppearancePreference(preference);
    setError(null, 'appearance');
  }
  const [appErrors, setAppErrors] = useState<{ operation: string; message: string }[]>([]);
  const error = latestAppError(appErrors);
  const setError = (next: string | null, operation = 'app') =>
    setAppErrors((errors) => updateAppErrors(errors, operation, next));
  const accountSyncFailed = (detail: string) => setError(detail, 'account-restore');
  const accountSyncRecovered = () => setError(null, 'account-restore');
  const accountRestore = useRef<ReturnType<typeof createAccountRestore> | null>(null);
  const canRetryAccountSync = appErrors.some((error) => error.operation === 'account-restore');
  const retryAccountSync = () => {
    void accountRestore.current?.run();
  };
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
      .then(async (opened) => {
        try {
          setAppearancePreference(await loadAppearancePreference(opened.store));
        } catch {
          setError('Could not load appearance settings.', 'appearance');
        }
        setRuntime(opened);
        setError(null, 'runtime');
      })
      .catch((error) => setError(message(error), 'runtime'));
    return NetInfo.addEventListener((state) => setOnline(canReachInternet(state)));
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
      if (cancelled || retrying) return;
      retrying = true;
      try {
        if (!(await runtime.sessions.hasPendingDeletions())) {
          retryCount = 0;
          return;
        }
        const { data, error } = await runtime.client!.auth.getSession();
        if (error) throw error;
        if (data.session?.user.id !== runtime.sessions.actor.identityId) return;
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
      if (!timer) {
        retryCount = 0;
        void retry();
      }
    });
    const restore = createAccountRestore(
      async () => {
        authorized = false;
        const { data, error } = await runtime.client!.auth.getSession();
        if (error) throw error;
        if (!data.session) return;
        if (data.session.user.is_anonymous) await runtime.restoreCloud();
        else await runtime.finishAccountMerge();
        authorized = true;
      },
      () => {
        setError(null, 'account-restore');
        void retry();
      },
      (error) => setError(message(error), 'account-restore'),
    );
    accountRestore.current = restore;
    const lifecycle = AppState.addEventListener('change', (state) => {
      if (state !== 'active') return;
      if (!authorized) void restore.run();
      else if (!timer) {
        retryCount = 0;
        void retry();
      }
    });
    void restore.run();
    return () => {
      cancelled = true;
      restore.stop();
      accountRestore.current = null;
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
        appearance,
        mode,
        setAppearance,
        error,
        accountSyncFailed,
        accountSyncRecovered,
        canRetryAccountSync,
        retryAccountSync,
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
