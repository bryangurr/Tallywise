import { themes } from '@tallywise/theme';

const appearance = window.matchMedia('(prefers-color-scheme: dark)');
const themeColor = document.querySelector('meta[name="theme-color"]');
function applyAppearance() {
  const mode = appearance.matches ? 'dark' : 'light';
  const palette = themes[mode];
  document.documentElement.dataset.theme = mode;
  themeColor?.setAttribute('content', palette.screen);
}

applyAppearance();
appearance.addEventListener('change', applyAppearance);
