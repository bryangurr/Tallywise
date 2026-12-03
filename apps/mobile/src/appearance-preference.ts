import { Appearance } from 'react-native';
import type { Store } from '@tallywise/client';

export type AppearancePreference = 'light' | 'dark' | 'auto';
const KEY = 'preference:appearance';

export async function loadAppearancePreference(
  store: Pick<Store, 'get'>,
): Promise<AppearancePreference> {
  const stored = await store.get<unknown>(KEY);
  const preference = stored === 'light' || stored === 'dark' ? stored : 'auto';
  Appearance.setColorScheme(preference);
  return preference;
}

export async function saveAppearancePreference(
  store: Pick<Store, 'set'>,
  preference: AppearancePreference,
) {
  await store.set([{ key: KEY, value: preference }]);
  Appearance.setColorScheme(preference);
}
