import { type ScoreCardColor } from '@tallywise/domain';
import { scoreCardTint, themes } from '@tallywise/theme';
import { getThemeMode } from './theme';

const scoreCardColors = Object.keys(themes.light.scoreCards) as ScoreCardColor[];

export const scoreCardTints = new Proxy({} as Record<ScoreCardColor, string>, {
  get: (_target, color: ScoreCardColor) => scoreCardTint(color, getThemeMode()),
  ownKeys: () => scoreCardColors,
  getOwnPropertyDescriptor: () => ({ enumerable: true, configurable: true }),
});

export const scoreCardBackground = (color: ScoreCardColor | null | undefined) =>
  scoreCardTint(color, getThemeMode());
