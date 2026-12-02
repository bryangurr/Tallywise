import { fileURLToPath } from 'node:url';
import { defineConfig, loadEnv } from 'vite';
import { cssVariablesFor } from './theme-variables';

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, fileURLToPath(new URL('.', import.meta.url)), 'VITE_');
  return {
    build: {
      rollupOptions: {
        input: {
          home: fileURLToPath(new URL('index.html', import.meta.url)),
          join: fileURLToPath(new URL('join/index.html', import.meta.url)),
        },
      },
    },
    plugins: [
      {
        name: 'tallywise-app-associations',
        transformIndexHtml() {
          return [
            {
              tag: 'style',
              attrs: { id: 'tallywise-theme-tokens' },
              children: `:root{${cssVariablesFor('light')}}@media(prefers-color-scheme:dark){:root{${cssVariablesFor('dark')}}}`,
              injectTo: 'head',
            },
          ];
        },
        generateBundle() {
          if (env.VITE_IOS_TEAM_ID) {
            if (!/^[A-Z0-9]{10}$/.test(env.VITE_IOS_TEAM_ID))
              throw new Error('VITE_IOS_TEAM_ID must be the real 10-character Apple team ID.');
            this.emitFile({
              type: 'asset',
              fileName: '.well-known/apple-app-site-association',
              source: JSON.stringify({
                applinks: {
                  details: [
                    {
                      appIDs: [`${env.VITE_IOS_TEAM_ID}.app.tallywise.mobile`],
                      components: [
                        { '/': '/join', '?': { code: '*' } },
                        { '/': '/join/', '?': { code: '*' } },
                        { '/': '/', '?': { code: '*' } },
                      ],
                    },
                  ],
                },
              }),
            });
          }
          if (env.VITE_ANDROID_SHA256_CERT_FINGERPRINT) {
            const fingerprint = env.VITE_ANDROID_SHA256_CERT_FINGERPRINT.toUpperCase();
            if (!/^([A-F0-9]{2}:){31}[A-F0-9]{2}$/.test(fingerprint))
              throw new Error(
                'VITE_ANDROID_SHA256_CERT_FINGERPRINT must be the real SHA-256 signing fingerprint.',
              );
            this.emitFile({
              type: 'asset',
              fileName: '.well-known/assetlinks.json',
              source: JSON.stringify([
                {
                  relation: ['delegate_permission/common.handle_all_urls'],
                  target: {
                    namespace: 'android_app',
                    package_name: 'app.tallywise.mobile',
                    sha256_cert_fingerprints: [fingerprint],
                  },
                },
              ]),
            });
          }
        },
      },
    ],
  };
});
