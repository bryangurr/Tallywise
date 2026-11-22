import { createContext, useContext, useEffect, useState, type PropsWithChildren } from 'react';
import { AppState } from 'react-native';
import NetInfo from '@react-native-community/netinfo';
import type { Game } from '@tallywise/domain';
import type { Preset } from '@tallywise/client';
import { openRuntime, type Runtime } from './runtime';
import { message } from './ui';

export type AppTab = 'home' | 'presets' | 'join' | 'account';

type AppStateValue = {
  runtime: Runtime | null;
  error: string | null;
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
  const [error, setError] = useState<string | null>(null);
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

  return (
    <AppStateContext.Provider
      value={{
        runtime,
        error,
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
