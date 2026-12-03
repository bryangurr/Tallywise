import { Appearance } from 'react-native';
import { expect, it, vi } from 'vitest';
import { loadAppearancePreference, saveAppearancePreference } from '../src/appearance-preference';
import type { Store } from '@tallywise/client';

vi.mock('react-native', () => ({ Appearance: { setColorScheme: vi.fn() } }));

it('follows the system by default and restores each saved appearance on startup', async () => {
  const deviceRecords = new Map<string, unknown>();
  const store: Pick<Store, 'get' | 'set'> = {
    async get<T>(key: string) {
      return (deviceRecords.get(key) as T | undefined) ?? null;
    },
    async set(entries) {
      for (const { key, value } of entries) deviceRecords.set(key, value);
    },
  };

  expect(await loadAppearancePreference(store)).toBe('auto');
  expect(Appearance.setColorScheme).toHaveBeenLastCalledWith('auto');

  for (const preference of ['light', 'dark', 'auto'] as const) {
    vi.mocked(Appearance.setColorScheme).mockClear();
    await saveAppearancePreference(store, preference);
    expect(Appearance.setColorScheme).toHaveBeenLastCalledWith(preference);

    vi.mocked(Appearance.setColorScheme).mockClear();
    expect(await loadAppearancePreference(store)).toBe(preference);
    expect(Appearance.setColorScheme).toHaveBeenLastCalledWith(preference);
  }
});
