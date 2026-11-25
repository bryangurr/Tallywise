import { expect, it } from 'vitest';
import { scoreCardBackground } from '../src/score-card-colors';

it('uses the neutral card background by default and the shared preset tint when selected', () => {
  expect(scoreCardBackground(null)).toBe('#FFFEFA');
  expect(scoreCardBackground('mint')).toBe('#DCEBDD');
});
