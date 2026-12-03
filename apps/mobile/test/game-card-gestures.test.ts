import { expect, it } from 'vitest';
import { GameCardGestures } from '../src/game-card-gestures';

it('tracks a left swipe and opens the trash action only after a sufficient swipe', () => {
  const card = new GameCardGestures();

  card.startTouch(100, 100);
  expect(card.shouldSwipe(80, 102, true)).toBe(true);
  expect(card.translationAt(80)).toBe(-20);
  expect(card.settleSwipe(80)).toBe(0);
  expect(card.revealed).toBe(false);
  expect(card.canPress()).toBe(false);

  card.startTouch(100, 100);
  expect(card.shouldSwipe(45, 102, true)).toBe(true);
  expect(card.translationAt(45)).toBe(-55);
  expect(card.translationAt(0)).toBe(-82);
  expect(card.settleSwipe(45)).toBe(-82);
  expect(card.revealed).toBe(true);

  card.startTouch(100, 100);
  expect(card.shouldSwipe(150, 102, true)).toBe(true);
  expect(card.translationAt(150)).toBe(-32);
  expect(card.settleSwipe(150)).toBe(0);
  expect(card.revealed).toBe(false);
});

it('keeps a long press, swipe, and next tap separate', () => {
  const card = new GameCardGestures();

  card.startTouch(100, 100);
  expect(card.canPress()).toBe(true);

  card.startTouch(100, 100);
  expect(card.shouldSwipe(96, 101, true)).toBe(false);
  expect(card.beginPreview()).toBe(true);
  expect(card.canPress()).toBe(false);
  expect(card.shouldSwipe(40, 101, true)).toBe(false);

  card.startTouch(100, 100);
  expect(card.shouldSwipe(60, 102, true)).toBe(true);
  expect(card.beginPreview()).toBe(false);
  expect(card.canPress()).toBe(false);

  card.startTouch(100, 100);
  expect(card.canPress()).toBe(true);
});

it('leaves scrolling alone and ignores swipes on cards without a trash action', () => {
  const card = new GameCardGestures();

  card.startTouch(100, 100);
  expect(card.shouldSwipe(80, 160, true)).toBe(false);
  expect(card.beginPreview()).toBe(false);

  card.startTouch(100, 100);
  expect(card.shouldSwipe(40, 101, false)).toBe(false);
  expect(card.canPress()).toBe(false);
  expect(card.revealed).toBe(false);
});
