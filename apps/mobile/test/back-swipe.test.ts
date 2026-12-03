import { expect, it, vi } from 'vitest';
import { createBackSwipeHandlers } from '../src/back-swipe';

function touch(pageX: number, pageY: number, count = 1) {
  return { nativeEvent: { pageX, pageY, touches: Array.from({ length: count }) } };
}

it('runs the visible Back action once when a rightward edge swipe ends', () => {
  const onBack = vi.fn();
  const swipe = createBackSwipeHandlers(() => ({ left: 10, onBack }));

  expect(swipe.onStartShouldSetResponderCapture(touch(17, 100))).toBe(false);
  expect(swipe.onMoveShouldSetResponderCapture(touch(42, 104))).toBe(true);
  expect(onBack).not.toHaveBeenCalled();
  swipe.onResponderRelease(touch(97, 106, 0));
  expect(onBack).toHaveBeenCalledOnce();
  swipe.onResponderRelease(touch(102, 106, 0));
  expect(onBack).toHaveBeenCalledOnce();
});

it('ignores the edge while an overlay is open or the screen has no Back action', () => {
  const onBack = vi.fn();
  const options: { left: number; blocked: boolean; onBack?: () => void } = {
    left: 0,
    blocked: true,
    onBack,
  };
  const swipe = createBackSwipeHandlers(() => options);

  swipe.onStartShouldSetResponderCapture(touch(10, 100));
  expect(swipe.onMoveShouldSetResponderCapture(touch(34, 103))).toBe(false);

  options.blocked = false;
  swipe.onStartShouldSetResponderCapture(touch(10, 100));
  expect(swipe.onMoveShouldSetResponderCapture(touch(34, 103))).toBe(true);
  options.blocked = true;
  swipe.onResponderRelease(touch(96, 103, 0));

  options.blocked = false;
  swipe.onStartShouldSetResponderCapture(touch(10, 100));
  options.onBack = undefined;
  expect(swipe.onMoveShouldSetResponderCapture(touch(34, 103))).toBe(false);
  expect(onBack).not.toHaveBeenCalled();
});

it('leaves vertical scrolling, non-edge gestures, and interrupted swipes alone', () => {
  const onBack = vi.fn();
  const swipe = createBackSwipeHandlers(() => ({ left: 0, onBack }));

  swipe.onStartShouldSetResponderCapture(touch(45, 100));
  expect(swipe.onMoveShouldSetResponderCapture(touch(90, 100))).toBe(false);

  swipe.onStartShouldSetResponderCapture(touch(10, 100));
  expect(swipe.onMoveShouldSetResponderCapture(touch(18, 120))).toBe(false);
  expect(swipe.onMoveShouldSetResponderCapture(touch(80, 121))).toBe(false);

  swipe.onStartShouldSetResponderCapture(touch(15, 100));
  expect(swipe.onMoveShouldSetResponderCapture(touch(2, 103))).toBe(false);

  swipe.onStartShouldSetResponderCapture(touch(10, 100));
  expect(swipe.onMoveShouldSetResponderCapture(touch(34, 102))).toBe(true);
  swipe.onResponderRelease(touch(50, 102, 0));

  swipe.onStartShouldSetResponderCapture(touch(10, 100));
  expect(swipe.onMoveShouldSetResponderCapture(touch(34, 102))).toBe(true);
  swipe.onResponderStart(touch(35, 102, 2));
  swipe.onResponderRelease(touch(96, 102, 0));
  expect(onBack).not.toHaveBeenCalled();
});
