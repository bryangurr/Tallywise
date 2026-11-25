import { expect, it, vi } from 'vitest';
import { keepInputVisible } from '../keyboard.js';

it('scrolls the focused input into the visible area when the keyboard covers it', () => {
  const scrollIntoView = vi.fn();
  const input = {
    getBoundingClientRect: () => ({ top: 540, bottom: 586 }),
    scrollIntoView,
  };
  const viewport = { offsetTop: 0, height: 520 };

  keepInputVisible(input, viewport);

  expect(scrollIntoView).toHaveBeenCalledWith({ block: 'nearest', behavior: 'auto' });
});

it('leaves an input alone when it is already inside the visible area', () => {
  const scrollIntoView = vi.fn();
  const input = {
    getBoundingClientRect: () => ({ top: 200, bottom: 246 }),
    scrollIntoView,
  };

  keepInputVisible(input, { offsetTop: 20, height: 500 });

  expect(scrollIntoView).not.toHaveBeenCalled();
});
