import { useCallback, useState } from 'react';
import { useFocusEffect, useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import App from './App';
import { styles, useSystemAppearance } from './ui';
import type { AppTab } from './AppState';

export function TabRoute({ tab }: { tab: AppTab }) {
  const { mode } = useSystemAppearance();
  const [isFocused, setIsFocused] = useState(false);
  const router = useRouter();
  useFocusEffect(
    useCallback(() => {
      setIsFocused(true);
      return () => setIsFocused(false);
    }, []),
  );
  return (
    <SafeAreaView edges={['top', 'left', 'right']} style={styles.page}>
      {isFocused && (
        <App
          tab={tab}
          mode={mode}
          navigate={(destination) =>
            router.navigate(`/${destination === 'home' ? '' : destination}`)
          }
        />
      )}
    </SafeAreaView>
  );
}
