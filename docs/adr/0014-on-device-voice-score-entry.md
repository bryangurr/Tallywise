# Keep voice score entry on device

Voice score entry records audio, transcribes speech, and interprets names and values on the Host's phone. Audio and transcripts are not sent to a service or retained after review. The Host may opt in to downloading model files over Wi-Fi; after download, dictation works offline. The native inference runtime ships in the app build, while Expo Go uses a clearly labeled sample preview with no score writes. This keeps game speech private and avoids a network dependency during play; it requires a custom native build for real dictation and makes voice entry unavailable on devices below the runtime's supported OS minimums. Cloud transcription and cloud model inference were rejected.

## Implementation selection

The native app uses `expo-speech-recognition` with on-device recognition required, and `llama.rn` for local interpretation. The opted-in language model is Qwen2.5-0.5B-Instruct Q4_K_M (about 398 MB, Apache-2.0), fetched from a pinned Hugging Face revision and stored in the app's document directory. Downloads require Wi-Fi; incomplete downloads can be retried. Android's offline English speech model is managed by Android and requires Android 13 or later. Voice entry therefore reports unavailable below iOS 17 or Android 13 while manual scoring remains available. Expo Go uses the sample review and does not load either native runtime.
