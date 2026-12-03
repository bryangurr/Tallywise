const edgeWidth = 24;
const touchSlop = 10;
const backDistance = 64;

type SwipeEvent = {
  nativeEvent: { pageX: number; pageY: number; touches: readonly unknown[] };
};

export function createBackSwipeHandlers(
  options: () => { left: number; onBack?: () => void; blocked?: boolean },
) {
  let start: { x: number; y: number } | undefined;

  return {
    onStartShouldSetResponderCapture({ nativeEvent }: SwipeEvent) {
      const { left, onBack, blocked } = options();
      const { pageX, pageY, touches } = nativeEvent;
      start =
        onBack && !blocked && touches.length === 1 && pageX <= left + edgeWidth
          ? { x: pageX, y: pageY }
          : undefined;
      return false;
    },
    onMoveShouldSetResponderCapture({ nativeEvent }: SwipeEvent) {
      if (!start) return false;
      const { onBack, blocked } = options();
      if (!onBack || blocked || nativeEvent.touches.length !== 1) {
        start = undefined;
        return false;
      }

      const dx = nativeEvent.pageX - start.x;
      const dy = Math.abs(nativeEvent.pageY - start.y);
      if (Math.max(Math.abs(dx), dy) < touchSlop) return false;
      if (dx >= touchSlop && dx > dy * 1.25) return true;

      start = undefined;
      return false;
    },
    onResponderStart({ nativeEvent }: SwipeEvent) {
      if (nativeEvent.touches.length > 1) start = undefined;
    },
    onResponderRelease({ nativeEvent }: SwipeEvent) {
      const origin = start;
      start = undefined;
      const { onBack, blocked } = options();
      if (!origin || blocked || !onBack) return;

      const dx = nativeEvent.pageX - origin.x;
      const dy = Math.abs(nativeEvent.pageY - origin.y);
      if (dx >= backDistance && dx > dy * 1.25) onBack();
    },
    onResponderTerminate() {
      start = undefined;
    },
  };
}
