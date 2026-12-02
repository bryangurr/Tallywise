import { expect, it } from 'vitest';
import { scoreCardTint, themeFor } from '../src';

function contrastRatio(foreground: string, background: string) {
  const luminance = (color: string) => {
    const [red, green, blue] = color
      .slice(1)
      .match(/.{2}/g)!
      .map((part) => parseInt(part, 16) / 255)
      .map((channel) =>
        channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4,
      );
    return 0.2126 * red! + 0.7152 * green! + 0.0722 * blue!;
  };
  const first = luminance(foreground);
  const second = luminance(background);
  return (Math.max(first, second) + 0.05) / (Math.min(first, second) + 0.05);
}

it('provides the accepted shared Confetti Garden roles for both appearances', () => {
  expect(themeFor('light')).toMatchObject({
    screen: '#F6FFF7',
    card: '#FFFFFF',
    text: '#203B35',
    secondaryText: '#59736B',
    border: '#D8E9DC',
    softFill: '#D9F5EB',
    primary: '#16806B',
    primaryText: '#FFFFFF',
  });
  expect(themeFor('dark')).toMatchObject({
    screen: '#15221D',
    card: '#21312A',
    text: '#F1FFF6',
    secondaryText: '#B4C8BC',
    border: '#40574A',
    softFill: '#294236',
    primary: '#47D7AD',
    primaryText: '#143329',
  });
});

it('keeps score-card identities while adapting tints and neutral cards to appearance', () => {
  expect(scoreCardTint('mint', 'light')).toBe('#DCEBDD');
  expect(scoreCardTint('mint', 'dark')).toBe('#2E4938');
  expect(scoreCardTint(null, 'light')).toBe('#FFFFFF');
  expect(scoreCardTint(null, 'dark')).toBe('#21312A');
  expect(Object.keys(themeFor('light').scoreCards)).toEqual(
    Object.keys(themeFor('dark').scoreCards),
  );
});

it('keeps normal text and status labels readable on their semantic fills', () => {
  for (const mode of ['light', 'dark'] as const) {
    const palette = themeFor(mode);
    for (const surface of [palette.screen, palette.card, ...Object.values(palette.scoreCards)]) {
      expect(
        contrastRatio(palette.text, surface),
        `${mode} text on ${surface}`,
      ).toBeGreaterThanOrEqual(4.5);
    }
    expect(contrastRatio(palette.secondaryText, palette.screen)).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(palette.secondaryText, palette.card)).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(palette.primaryText, palette.primary)).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(palette.primary, palette.screen)).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(palette.primary, palette.card)).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(palette.sunshineText, palette.sunshine)).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(palette.danger, palette.dangerFill)).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(palette.success, palette.successFill)).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(palette.warning, palette.warningFill)).toBeGreaterThanOrEqual(4.5);
  }
});
