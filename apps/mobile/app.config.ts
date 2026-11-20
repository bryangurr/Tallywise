import type { ConfigContext, ExpoConfig } from 'expo/config';

export default ({ config }: ConfigContext): ExpoConfig => {
  const joinUrl = process.env.EXPO_PUBLIC_JOIN_URL;
  const host = joinUrl?.startsWith('https://') ? new URL(joinUrl).hostname : null;
  return {
    ...config,
    name: 'Tallywise',
    slug: 'tallywise',
    plugins: [
      ...(config.plugins ?? []),
      ['expo-build-properties', { ios: { enableSceneSupport: true } }],
    ],
    android: {
      ...config.android,
      intentFilters: [
        ...(config.android?.intentFilters ?? []),
        ...(host
          ? [
              {
                action: 'VIEW',
                autoVerify: true,
                category: ['BROWSABLE', 'DEFAULT'],
                data: [{ scheme: 'https', host }],
              },
            ]
          : []),
      ],
    },
  };
};
