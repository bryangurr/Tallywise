import { Alert } from 'react-native';
import type { SavedGame } from '@tallywise/client';
import { message } from './app-errors';

export function confirmOngoingGameDeletion(
  record: { game: Pick<SavedGame['game'], 'shared'>; cloud?: boolean },
  online: boolean,
  onDelete: () => Promise<void>,
) {
  const { shared } = record.game;
  const sharedNotice = shared
    ? online
      ? 'This shared game will be permanently removed for everyone. '
      : 'This shared game will be removed for everyone after your deletion syncs. '
    : '';
  const offlineNotice =
    (shared || record.cloud) && !online
      ? 'Your deletion will be saved on this device until you reconnect. '
      : '';

  Alert.alert('Delete this game?', `${sharedNotice}${offlineNotice}This cannot be undone.`, [
    { text: 'Cancel', style: 'cancel' },
    {
      text: 'Delete game',
      style: 'destructive',
      onPress: async () => {
        try {
          await onDelete();
        } catch (error) {
          Alert.alert('Could not delete game', message(error));
        }
      },
    },
  ]);
}
