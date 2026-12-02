import themes from '../../packages/theme/src/tokens.json';

type ThemeMode = keyof typeof themes;
type ThemeColors = (typeof themes)[ThemeMode];

export const cssVariables = {
  '--screen': 'screen',
  '--card': 'card',
  '--text': 'text',
  '--muted': 'secondaryText',
  '--line': 'border',
  '--soft': 'softFill',
  '--primary': 'primary',
  '--primary-text': 'primaryText',
  '--accent': 'accent',
  '--sunshine': 'sunshine',
  '--sunshine-text': 'sunshineText',
  '--danger': 'danger',
  '--danger-fill': 'dangerFill',
  '--success': 'success',
  '--success-fill': 'successFill',
  '--warning': 'warning',
  '--warning-fill': 'warningFill',
  '--overlay': 'overlay',
  '--shadow': 'shadow',
} as const satisfies Record<string, keyof ThemeColors>;

export function cssVariablesFor(mode: ThemeMode): string {
  const palette = themes[mode];
  return [
    ...Object.entries(cssVariables).map(([variable, token]) => `${variable}:${palette[token]}`),
    ...Object.entries(palette.scoreCards).map(([color, tint]) => `--tint-${color}:${tint}`),
  ].join(';');
}
