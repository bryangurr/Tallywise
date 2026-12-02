import themeTokens from './tokens.json';

export type ThemeMode = 'light' | 'dark';

export const themes = themeTokens;
export type ThemeColors = (typeof themes)[ThemeMode];

export function themeFor(mode: ThemeMode): ThemeColors {
  return themes[mode];
}

export function scoreCardTint(
  color: keyof ThemeColors['scoreCards'] | null | undefined,
  mode: ThemeMode,
): string {
  return color ? themes[mode].scoreCards[color] : themes[mode].card;
}
