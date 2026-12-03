import { createClient } from '@tallywise/client';
import { expect, it, vi } from 'vitest';
import { createPresetDeletion } from '../src/preset-deletion';

function setup() {
  const fetch = vi.fn<typeof globalThis.fetch>();
  const client = createClient('https://tallywise.example', 'test-key', {
    auth: { autoRefreshToken: false, persistSession: false },
    global: { fetch },
  });
  vi.spyOn(client.auth, 'getSession').mockResolvedValue({
    data: {
      session: {
        access_token: 'token',
        refresh_token: 'refresh-token',
        expires_in: 3600,
        token_type: 'bearer',
        user: { id: 'account', app_metadata: {}, user_metadata: {}, aud: '', created_at: '' },
      },
    },
    error: null,
  });
  const presets = [
    { id: 'fresh', cloud: false },
    { id: 'edited', cloud: false },
  ];
  const deleteLocalPresets = vi.fn(async (ids: readonly string[]) => {
    for (const id of ids) {
      const index = presets.findIndex((preset) => preset.id === id);
      if (index !== -1) presets.splice(index, 1);
    }
  });
  return { fetch, presets, ...createPresetDeletion(client, deleteLocalPresets) };
}

it('deletes selected account copies even when local edits marked them unsynced', async () => {
  const { fetch, presets, deletePresets } = setup();
  fetch.mockImplementation(async () => {
    expect(presets.map(({ id }) => id)).toEqual(['fresh', 'edited']);
    return new Response(null, { status: 204 });
  });

  await deletePresets([{ id: 'edited', cloud: false }]);

  const [url, request] = fetch.mock.calls[0]!;
  expect(new URL(String(url)).searchParams.get('id')).toBe('in.(edited)');
  expect(new URL(String(url)).searchParams.get('owner_id')).toBe('eq.account');
  expect(request?.method).toBe('DELETE');
  expect(presets.map(({ id }) => id)).toEqual(['fresh']);
});

it('keeps all selected device copies when the server rejects a batch', async () => {
  const { fetch, presets, deletePresets } = setup();
  fetch.mockResolvedValue(Response.json({ message: 'Server unavailable' }, { status: 503 }));

  await expect(deletePresets([...presets])).rejects.toMatchObject({
    message: 'Server unavailable',
  });
  expect(presets.map(({ id }) => id)).toEqual(['fresh', 'edited']);
});

it('deletes all account copies without removing device copies for Clear Data', async () => {
  const { fetch, presets, deleteCloudPresets } = setup();
  fetch.mockResolvedValue(new Response(null, { status: 204 }));

  await deleteCloudPresets();

  const [url, request] = fetch.mock.calls[0]!;
  expect(new URL(String(url)).searchParams.get('owner_id')).toBe('eq.account');
  expect(new URL(String(url)).searchParams.has('id')).toBe(false);
  expect(request?.method).toBe('DELETE');
  expect(presets.map(({ id }) => id)).toEqual(['fresh', 'edited']);
});

it('can delete local-only presets without an account but preserves cloud-linked edits', async () => {
  const deleteLocalPresets = vi.fn(async () => {});
  const { deletePresets } = createPresetDeletion(null, deleteLocalPresets);

  await expect(
    deletePresets([{ id: 'edited', cloud: false, cloudOwnerId: 'account' }], { online: false }),
  ).rejects.toThrow('Sign in');
  expect(deleteLocalPresets).not.toHaveBeenCalled();

  await deletePresets([{ id: 'fresh', cloud: false }], { online: false });
  expect(deleteLocalPresets).toHaveBeenCalledWith(['fresh']);
});
