import { useEffect } from 'react';
import { Platform, useColorScheme } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { NativeTabs } from 'expo-router/native-tabs';
import { useRouter } from 'expo-router';
import * as Linking from 'expo-linking';
import { themeFor } from '@tallywise/theme';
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
  { name: 'players', label: 'Players', ios: 'person.2', android: 'group' },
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
  const palette = themeFor(useColorScheme() === 'dark' ? 'dark' : 'light');
  const androidColors =
    Platform.OS === 'android'
      ? {
          backgroundColor: palette.card,
          indicatorColor: palette.softFill,
          iconColor: { default: palette.secondaryText, selected: palette.text },
          labelStyle: {
            default: { color: palette.secondaryText },
            selected: { color: palette.text },
          },
        }
      : undefined;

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
    <NativeTabs hidden={Boolean(gameId || setup)} {...androidColors}>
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
