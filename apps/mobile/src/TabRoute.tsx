import { useCallback, useState } from 'react';
import { useFocusEffect, useRouter } from 'expo-router';
import { Platform } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { SafeAreaView as NativeScreenSafeAreaView } from 'react-native-screens/experimental';
import App from './App';
import { styles } from './ui';
import { useAppState, type AppTab } from './AppState';

export function TabRoute({ tab }: { tab: AppTab }) {
  const { mode } = useAppState();
  const [isFocused, setIsFocused] = useState(false);
  const router = useRouter();
  useFocusEffect(
    useCallback(() => {
      setIsFocused(true);
      return () => setIsFocused(false);
    }, []),
  );
  const content = isFocused && (
    <App
      tab={tab}
      mode={mode}
      navigate={(destination) => router.navigate(`/${destination === 'home' ? '' : destination}`)}
    />
  );

  // iOS reads UIKit's tab bar and system insets from the native screen itself.
  // Expo Router already applies the bottom inset on Android.
  if (Platform.OS === 'ios') {
    return (
      <NativeScreenSafeAreaView
        edges={{ top: true, bottom: true, left: true, right: true }}
        style={styles.page}
      >
        {content}
      </NativeScreenSafeAreaView>
    );
  }

  return (
    <SafeAreaView edges={['top', 'left', 'right']} style={styles.page}>
      {content}
    </SafeAreaView>
  );
}
