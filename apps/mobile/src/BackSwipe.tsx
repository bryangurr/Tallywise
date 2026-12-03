import { useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { ScrollView, View, type ScrollViewProps } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { createBackSwipeHandlers } from './back-swipe';

export function BackSwipe({
  children,
  onBack,
  blocked,
}: {
  children: ReactNode;
  onBack?: () => void;
  blocked?: boolean;
}) {
  const { left } = useSafeAreaInsets();
  const options = useRef({ left, onBack, blocked });
  const [handlers] = useState(() => createBackSwipeHandlers(() => options.current));
  useLayoutEffect(() => {
    options.current = { left, onBack, blocked };
  }, [left, onBack, blocked]);

  return (
    <View style={{ flex: 1 }} {...handlers}>
      {children}
    </View>
  );
}

export function BackSwipeScrollView({
  onBack,
  blocked,
  ...props
}: ScrollViewProps & { onBack?: () => void; blocked?: boolean }) {
  return (
    <BackSwipe onBack={onBack} blocked={blocked}>
      <ScrollView {...props} />
    </BackSwipe>
  );
}
