import { themes, type ThemeMode } from '@tallywise/theme';

let activeMode: ThemeMode = 'light';

export function setThemeMode(mode: ThemeMode) {
  activeMode = mode;
}

export function getThemeMode(): ThemeMode {
  return activeMode;
}

export function getTheme() {
  return themes[activeMode];
}
