import * as FileSystem from 'expo-file-system/legacy';
import NetInfo from '@react-native-community/netinfo';
import { decodeVoiceModelRows, type VoiceDraftRow, type VoiceSubject } from './voice-score-entry';

const modelName = 'Qwen2.5-0.5B-Instruct-Q4_K_M.gguf';
const modelUrl =
  'https://huggingface.co/bartowski/Qwen2.5-0.5B-Instruct-GGUF/resolve/a5f758267d6599f03006d1e909676f2e2671fb0f/Qwen2.5-0.5B-Instruct-Q4_K_M.gguf';
const modelDirectory = `${FileSystem.documentDirectory}voice-model/`;
const modelPath = `${modelDirectory}${modelName}`;
let activeDownload: FileSystem.DownloadResumable | null = null;

export type ModelDownloadProgress = { written: number; total: number; percent: number };

export async function hasLocalVoiceModel() {
  const info = await FileSystem.getInfoAsync(modelPath);
  return info.exists && 'size' in info && info.size >= 380_000_000;
}

async function discardLocalVoiceModel() {
  await FileSystem.deleteAsync(modelPath, { idempotent: true });
}

export async function downloadLocalVoiceModel(
  onProgress: (progress: ModelDownloadProgress) => void,
) {
  const network = await NetInfo.fetch();
  if (network.type !== 'wifi' || network.isConnected !== true)
    throw new Error('Connect to Wi-Fi to download the on-device language model.');
  if (await hasLocalVoiceModel()) return modelPath;
  await FileSystem.makeDirectoryAsync(modelDirectory, { intermediates: true });
  activeDownload = FileSystem.createDownloadResumable(
    modelUrl,
    modelPath,
    { sessionType: FileSystem.FileSystemSessionType.FOREGROUND },
    ({ totalBytesWritten, totalBytesExpectedToWrite }) => {
      const total = Math.max(0, totalBytesExpectedToWrite);
      onProgress({
        written: totalBytesWritten,
        total,
        percent: total ? Math.min(100, Math.round((totalBytesWritten / total) * 100)) : 0,
      });
    },
  );
  try {
    const result = await activeDownload.downloadAsync();
    if (!result) throw new Error('The language model download was cancelled.');
    const info = await FileSystem.getInfoAsync(modelPath);
    if (!info.exists || !('size' in info) || info.size < 380_000_000) {
      await FileSystem.deleteAsync(modelPath, { idempotent: true });
      throw new Error('The language model download was incomplete. Try again over Wi-Fi.');
    }
    return modelPath;
  } finally {
    activeDownload = null;
  }
}

export async function cancelLocalVoiceModelDownload() {
  await activeDownload?.cancelAsync();
  activeDownload = null;
}

export async function interpretWithLocalModel(
  transcript: string,
  subjects: VoiceSubject[],
  nicknames: Record<string, string> = {},
): Promise<VoiceDraftRow[]> {
  const path = await getReadyModelPath();
  const { initLlama } = await import('llama.rn');
  let context: Awaited<ReturnType<typeof initLlama>>;
  try {
    context = await initLlama({
      model: path,
      n_ctx: 2048,
      n_batch: 128,
      n_threads: 4,
      n_gpu_layers: 99,
    });
  } catch {
    await discardLocalVoiceModel();
    throw new Error(
      'The on-device language model could not be opened. Download it again over Wi-Fi.',
    );
  }
  try {
    const response = await context.completion({
      messages: [
        {
          role: 'system',
          content:
            'Extract spoken game score changes. Return only compact JSON without indentation or line breaks. Each entry has spokenName exactly as heard and an integer value. Plain values and got/gained are positive. lost, went down, negative, and minus are negative. Names may come before or after the value. If a speaker clearly corrects a value with actually/make that, return the corrected value once. Never invent or normalize names. Ignore speech that does not describe a score change.',
        },
        {
          role: 'user',
          content: `Current Players or Teams: ${subjects.map((subject) => subject.name).join(', ')}\nRemembered names: ${Object.keys(nicknames).join(', ') || 'none'}\nRecording transcript: ${transcript}`,
        },
      ],
      response_format: {
        type: 'json_schema',
        json_schema: {
          strict: true,
          schema: {
            type: 'object',
            properties: {
              entries: {
                type: 'array',
                maxItems: 30,
                items: {
                  type: 'object',
                  properties: {
                    spokenName: { type: 'string', minLength: 1, maxLength: 80 },
                    value: { type: 'integer' },
                  },
                  required: ['spokenName', 'value'],
                  additionalProperties: false,
                },
              },
            },
            required: ['entries'],
            additionalProperties: false,
          },
        },
      },
      n_predict: 768,
      temperature: 0,
    });
    return decodeVoiceModelRows(response, subjects, nicknames);
  } finally {
    await context.clearCache(true).catch(() => {});
    await context.release();
  }
}

async function getReadyModelPath() {
  if (!(await hasLocalVoiceModel()))
    throw new Error('Download the on-device language model over Wi-Fi before dictating scores.');
  return modelPath;
}
