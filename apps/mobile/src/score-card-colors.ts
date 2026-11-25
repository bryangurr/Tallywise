import { type ScoreCardColor } from '@tallywise/domain';

const neutralCardBackground = '#FFFEFA';

export const scoreCardTints: Record<ScoreCardColor, string> = {
  coral: '#F8DDD6',
  orange: '#F8E4CE',
  gold: '#F5EBC7',
  mint: '#DCEBDD',
  teal: '#D6ECE8',
  sky: '#DDEBF4',
  blue: '#DFE4F6',
  lavender: '#EAE2F2',
  plum: '#EEDDED',
  rose: '#F4DFE3',
};

export const scoreCardBackground = (color: ScoreCardColor | null | undefined) =>
  color ? scoreCardTints[color] : neutralCardBackground;
