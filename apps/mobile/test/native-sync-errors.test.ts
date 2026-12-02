import { expect, it, vi } from 'vitest';
import { createClient, SupabaseTransport } from '@tallywise/client';
import { FetchResponse } from 'expo/src/winter/fetch/FetchResponse';

// Keep Expo's actual response and Supabase's actual invoke path; only the
// device's native networking boundary is replaced.
vi.mock('expo/src/winter/fetch/ExpoFetchModule', () => ({
  ExpoFetchModule: {
    NativeResponse: class {
      get status() {
        return 409;
      }
      get _rawHeaders() {
        return [['content-type', 'application/json']];
      }
      get bodyUsed() {
        return false;
      }
      addListener() {}
      async text() {
        return JSON.stringify({
          code: 'editor_changed',
          error:
            'Another device is editing. This device’s queued changes remain available for review.',
        });
      }
    },
  },
}));

it('shows the server sync rejection on Expo instead of a misleading connection error', async () => {
  const response = new FetchResponse(() => {});
  expect(response).not.toBeInstanceOf(Response);
  const client = createClient('https://example.supabase.co', 'test-key', {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { fetch: async () => response },
  });
  const transport = new SupabaseTransport(client);

  await expect(transport.request({ action: 'sync' })).rejects.toMatchObject({
    code: 'editor_changed',
    message: 'Another device is editing. This device’s queued changes remain available for review.',
  });
});
