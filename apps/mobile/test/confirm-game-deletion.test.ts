import { Alert, type AlertButton } from 'react-native';
import { expect, it, vi } from 'vitest';
import { confirmOngoingGameDeletion } from '../src/confirm-game-deletion';

vi.mock('react-native', () => ({ Alert: { alert: vi.fn() } }));

it('warns that a shared Ongoing game is removed for everyone once its offline deletion syncs', async () => {
  const onDelete = vi.fn(async () => {});
  confirmOngoingGameDeletion({ game: { shared: true } }, false, onDelete);

  const alert = vi.mocked(Alert.alert);
  expect(alert).toHaveBeenCalledExactlyOnceWith(
    'Delete this game?',
    'This shared game will be removed for everyone after your deletion syncs. Your deletion will be saved on this device until you reconnect. This cannot be undone.',
    expect.any(Array),
  );
  const buttons: AlertButton[] = alert.mock.calls[0]?.[2] ?? [];
  await buttons.find(({ style }) => style === 'cancel')?.onPress?.();
  expect(onDelete).not.toHaveBeenCalled();

  await buttons.find(({ style }) => style === 'destructive')?.onPress?.();
  expect(onDelete).toHaveBeenCalledOnce();
});
