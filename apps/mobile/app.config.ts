import type { ConfigContext, ExpoConfig } from 'expo/config';

export default ({ config }: ConfigContext): ExpoConfig => {
  const joinUrl = process.env.EXPO_PUBLIC_JOIN_URL;
  const host = joinUrl?.startsWith('https://') ? new URL(joinUrl).hostname : null;
  const enableIosUniversalLinks = process.env.EXPO_IOS_ASSOCIATED_DOMAINS !== '0';
  return {
    ...config,
    name: 'Tallywise',
    slug: 'tallywise',
    ios: {
      ...config.ios,
      ...(host && enableIosUniversalLinks ? { associatedDomains: [`applinks:${host}`] } : {}),
    },
    plugins: config.plugins ?? [],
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
                data: [
                  { scheme: 'https', host, path: '/join' },
                  { scheme: 'https', host, path: '/join/' },
                ],
              },
            ]
          : []),
      ],
    },
  };
};
