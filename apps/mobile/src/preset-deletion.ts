import type { SupabaseClient } from '@supabase/supabase-js';
import type { Preset } from '@tallywise/client';

type DeletionOptions = { online?: boolean; expectedAccountId?: string };
type PresetCopy = Pick<Preset, 'id' | 'cloud' | 'cloudOwnerId'>;

export function createPresetDeletion(
  client: SupabaseClient | null,
  deleteLocalPresets: (ids: readonly string[]) => Promise<void>,
) {
  async function accountId() {
    if (!client) return undefined;
    const { data, error } = await client.auth.getSession();
    if (error) throw error;
    if (data.session && !data.session.user.is_anonymous) return data.session.user.id;
  }

  async function removeCloudPresets(ownerId: string, ids?: readonly string[]) {
    if (ids?.length === 0) return;
    const deletion = client!.from('presets').delete().eq('owner_id', ownerId);
    const { error } = await (ids ? deletion.in('id', ids) : deletion);
    if (error) throw new Error(error.message);
  }

  async function deleteCloudPresets(
    ids?: readonly string[],
    { online = true, expectedAccountId }: DeletionOptions = {},
  ) {
    if (!online) throw new Error('Connect to the internet to delete cloud presets.');
    const ownerId = await accountId();
    if (!ownerId) throw new Error('Sign in to delete cloud presets.');
    if (expectedAccountId && ownerId !== expectedAccountId)
      throw new Error('The signed-in account changed. Try again.');
    await removeCloudPresets(ownerId, ids);
  }

  async function deletePresets(
    presets: readonly PresetCopy[],
    { online = true }: DeletionOptions = {},
  ) {
    if (presets.length === 0) return;
    const ownerId = await accountId();
    if (
      presets.some(
        (preset) => typeof preset.cloudOwnerId === 'string' && preset.cloudOwnerId !== ownerId,
      )
    )
      throw new Error(
        'Sign in to the account that saved these presets to delete their cloud copies.',
      );
    if (!ownerId && presets.some((preset) => preset.cloud || preset.cloudOwnerId))
      throw new Error('Sign in to delete cloud presets.');

    const ids = presets.map(({ id }) => id);
    if (ownerId) {
      if (!online) throw new Error('Connect to the internet to check for cloud presets.');
      await removeCloudPresets(ownerId, ids);
    }
    try {
      await deleteLocalPresets(ids);
    } catch (error) {
      if (!ownerId) throw error;
      throw new Error('Cloud copies were cleared. Could not delete the presets from this device.', {
        cause: error,
      });
    }
  }

  return { deleteCloudPresets, deletePresets };
}
