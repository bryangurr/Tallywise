import { expect, it } from 'vitest';
import { scoreCardBackground } from '../src/score-card-colors';
import { setThemeMode } from '../src/theme';

it('uses the neutral and saved score-card colors for each appearance', () => {
  setThemeMode('light');
  expect(scoreCardBackground(null)).toBe('#FFFFFF');
  expect(scoreCardBackground('mint')).toBe('#DCEBDD');

  setThemeMode('dark');
  expect(scoreCardBackground(null)).toBe('#21312A');
  expect(scoreCardBackground('mint')).toBe('#2E4938');

  setThemeMode('light');
});
