import { expect, it, vi } from 'vitest';
import {
  downloadLocalVoiceModel,
  hasLocalVoiceModel,
  interpretWithLocalModel,
  removeLocalVoiceModel,
} from '../src/voice-model';

const { files, fetchNetwork, complete } = vi.hoisted(() => ({
  files: new Map<string, number>(),
  complete: vi.fn(),
  fetchNetwork: vi.fn(async () => ({ type: 'wifi', isConnected: true })),
}));

vi.mock('llama.rn', () => ({
  initLlama: async () => ({
    completion: complete,
    clearCache: async () => {},
    release: async () => {},
  }),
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

it('turns a local recording into review rows when the default chat format has no usable content', async () => {
  // Captured from the cached Qwen model with six synthetic spoken scores.
  const defaultOutput = `<|im_start|>assistant
{
  "entries": [
    {
      "spokenName": "Alex",
      "value": 1
    },
    {
      "spokenName": "Sam",
      "value": -2
    },
    {
      "spokenName": "Morgan",
      "value": 3
    },
    {
      "spokenName": "Riley",
      "value": -4
    },
    {
      "spokenName": "Casey",
      "value": 5
    },
    {
      "spokenName": "Jordan",
      "value": -6
    }
  ]
}`;
  const plainOutput =
    '{"entries":[{"spokenName":"Alex","value":1},{"spokenName":"Sam","value":-2},{"spokenName":"Morgan","value":3},{"spokenName":"Riley","value":-4},{"spokenName":"Casey","value":5},{"spokenName":"Jordan","value":-6}]}';
  complete.mockImplementationOnce(async ({ force_pure_content }) =>
    force_pure_content ? { text: plainOutput, content: plainOutput } : { text: defaultOutput },
  );
  await downloadLocalVoiceModel(() => {});
  try {
    const subjects = 'Alex Sam Morgan Riley Casey Jordan'.split(' ').map((name) => ({
      id: name.toLowerCase(),
      name,
    }));
    const rows = await interpretWithLocalModel(
      'Alex got 1. Sam lost 2. Morgan got 3. Riley lost 4. Casey got 5. Jordan lost 6.',
      subjects,
    );
    expect(rows.map(({ subjectId, value, issue }) => [subjectId, value, issue])).toEqual([
      ['alex', 1, null],
      ['sam', -2, null],
      ['morgan', 3, null],
      ['riley', -4, null],
      ['casey', 5, null],
      ['jordan', -6, null],
    ]);
  } finally {
    await removeLocalVoiceModel();
  }
});

it('treats went down by as a loss in the local model prompt', async () => {
  complete.mockImplementationOnce(async ({ messages }) => {
    const transcript = messages.find(({ role }: { role: string }) => role === 'user').content;
    // The model returned positive six for “went down by 6” and negative six for “lost 6”.
    const value = transcript.endsWith('Derek lost 6') ? -6 : 6;
    return { text: JSON.stringify({ entries: [{ spokenName: 'Derek', value }] }) };
  });
  await downloadLocalVoiceModel(() => {});
  try {
    const [row] = await interpretWithLocalModel('Derek went down by 6', [
      { id: 'derek', name: 'Derek' },
    ]);
    expect(row).toMatchObject({ subjectId: 'derek', value: -6, issue: null });
  } finally {
    await removeLocalVoiceModel();
  }
});
