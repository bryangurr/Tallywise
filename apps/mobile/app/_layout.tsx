import { useEffect } from 'react';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { NativeTabs } from 'expo-router/native-tabs';
import { useRouter } from 'expo-router';
import * as Linking from 'expo-linking';
import { AppStateProvider, useAppState } from '../src/AppState';
import { invitationCode } from '../src/JoinScreen';

const tabs = [
  {
    name: 'index',
    label: 'My games',
    ios: 'gamecontroller.fill',
    android: 'sports_esports',
  },
  { name: 'presets', label: 'Presets', ios: 'bookmark', android: 'bookmarks' },
  {
    name: 'join',
    label: 'Join',
    ios: 'qrcode.viewfinder',
    android: 'qr_code_scanner',
  },
  {
    name: 'account',
    label: 'Account',
    ios: 'person.crop.circle',
    android: 'account_circle',
  },
] as const satisfies ReadonlyArray<{
  name: string;
  label: string;
  ios: string;
  android: string;
}>;

function TabLayout() {
  const router = useRouter();
  const { gameId, setGameId, setInitialCode, setSetup, setup } = useAppState();

  useEffect(() => {
    const handle = (url: string | null) => {
      if (!url) return;
      const code = invitationCode(url);
      if (code) {
        setInitialCode(code);
        setGameId(null);
        setSetup(false);
        router.navigate('/join');
      }
    };
    void Linking.getInitialURL().then(handle);
    const listener = Linking.addEventListener('url', (event) => handle(event.url));
    return () => listener.remove();
  }, [router, setGameId, setInitialCode, setSetup]);

  return (
    <NativeTabs hidden={Boolean(gameId || setup)}>
      {tabs.map((tab) => (
        <NativeTabs.Trigger key={tab.name} name={tab.name} accessibilityLabel={tab.label}>
          <NativeTabs.Trigger.Label>{tab.label}</NativeTabs.Trigger.Label>
          <NativeTabs.Trigger.Icon sf={tab.ios} md={tab.android} />
        </NativeTabs.Trigger>
      ))}
    </NativeTabs>
  );
}

export default function RootLayout() {
  return (
    <SafeAreaProvider>
      <AppStateProvider>
        <TabLayout />
      </AppStateProvider>
    </SafeAreaProvider>
  );
}
