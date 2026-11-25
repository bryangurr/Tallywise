import { expect, it } from 'vitest';
import { gameHeaderLayout } from '../src/game-header-layout';

it('keeps the back action and game actions on the same full-width header line', () => {
  expect(gameHeaderLayout.container).toMatchObject({
    width: '100%',
    height: 40,
    position: 'relative',
  });
  expect(gameHeaderLayout.back).toMatchObject({
    position: 'absolute',
    top: 0,
    left: 0,
    height: 40,
  });
  expect(gameHeaderLayout.actions).toMatchObject({
    position: 'absolute',
    top: 0,
    right: 0,
    flexDirection: 'row',
    flexWrap: 'nowrap',
    alignItems: 'center',
  });
});
