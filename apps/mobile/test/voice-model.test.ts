import { expect, it, vi } from 'vitest';
import {
  downloadLocalVoiceModel,
  hasLocalVoiceModel,
  removeLocalVoiceModel,
} from '../src/voice-model';

const { files, fetchNetwork } = vi.hoisted(() => ({
  files: new Map<string, number>(),
  fetchNetwork: vi.fn(async () => ({ type: 'wifi', isConnected: true })),
}));

vi.mock('@react-native-community/netinfo', () => ({
  default: { fetch: fetchNetwork },
}));

vi.mock('expo-file-system/legacy', () => ({
  documentDirectory: 'file:///documents/',
  FileSystemSessionType: { FOREGROUND: 1 },
  getInfoAsync: async (path: string) =>
    files.has(path) ? { exists: true, size: files.get(path) } : { exists: false },
  makeDirectoryAsync: async () => {},
  createDownloadResumable: (_url: string, path: string) => ({
    async downloadAsync() {
      files.set(path, 397_000_000);
      return { status: 200, uri: path };
    },
  }),
  async moveAsync({ from, to }: { from: string; to: string }) {
    files.set(to, files.get(from)!);
    files.delete(from);
  },
  async deleteAsync(path: string) {
    files.delete(path);
  },
}));

it('removes the downloaded local model and allows voice scoring to download it again', async () => {
  expect(await hasLocalVoiceModel()).toBe(false);

  const path = await downloadLocalVoiceModel(() => {});
  expect(await hasLocalVoiceModel()).toBe(true);

  await removeLocalVoiceModel();
  expect(await hasLocalVoiceModel()).toBe(false);
  expect(files.size).toBe(0);

  expect(await downloadLocalVoiceModel(() => {})).toBe(path);
  expect(await hasLocalVoiceModel()).toBe(true);
  await removeLocalVoiceModel();
});

it('prevents a download that is starting from putting back a removed model', async () => {
  const network = Promise.withResolvers<{ type: string; isConnected: boolean }>();
  fetchNetwork.mockReturnValueOnce(network.promise);

  const download = downloadLocalVoiceModel(() => {});
  const outcome = Promise.allSettled([download]);
  const removal = removeLocalVoiceModel();
  network.resolve({ type: 'wifi', isConnected: true });

  await removal;
  expect(await outcome).toEqual([{ status: 'rejected', reason: expect.any(Error) }]);
  expect(await hasLocalVoiceModel()).toBe(false);
  expect(files.size).toBe(0);
});
