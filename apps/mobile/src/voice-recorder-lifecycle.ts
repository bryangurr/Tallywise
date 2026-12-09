type VoiceRecorderLifecycleOptions = {
  stopRecognition: () => void;
  onTranscript?: (transcript: string) => void;
  onNoSpeech?: () => void;
  onError?: (message: string) => void;
  onStopping?: () => void;
};

const QUIET_PERIOD_MS = 2000;
const NO_SPEECH_PERIOD_MS = 10_000;
const FINAL_TRANSCRIPT_GRACE_MS = 5000;

/** Owns capture timing and ensures one terminal outcome per recording. */
export class VoiceRecorderLifecycle {
  private timer: ReturnType<typeof setTimeout> | null = null;
  private latestTranscript = '';
  private active = false;
  private stopping = false;
  private finished = true;
  private cancelled = false;
  private noSpeechTimedOut = false;

  constructor(private readonly options: VoiceRecorderLifecycleOptions) {}

  begin() {
    this.clearTimer();
    this.latestTranscript = '';
    this.active = false;
    this.stopping = false;
    this.finished = false;
    this.cancelled = false;
    this.noSpeechTimedOut = false;
  }

  microphoneActive() {
    if (this.finished || this.cancelled || this.stopping) return;
    this.active = true;
    if (this.latestTranscript) this.armQuietTimer();
    else this.armTimer(NO_SPEECH_PERIOD_MS, () => this.stopRecognition(true));
  }

  speech(transcript: string) {
    if (this.finished || this.cancelled) return;
    const recognized = transcript.trim();
    if (!recognized) return;
    this.latestTranscript = recognized;
    if (this.active && !this.stopping) this.armQuietTimer();
  }

  stopManually() {
    this.stopRecognition();
  }

  ended() {
    this.finish();
  }

  failed(message: string) {
    if (this.finished || this.cancelled) return;
    if (this.latestTranscript) this.finish();
    else if (this.noSpeechTimedOut) this.finish();
    else this.fail(message);
  }

  cancel() {
    if (this.finished) return;
    this.cancelled = true;
    this.finished = true;
    this.clearTimer();
  }

  private stopRecognition(noSpeechTimeout = false) {
    if (this.finished || this.cancelled || this.stopping) return;
    this.stopping = true;
    this.noSpeechTimedOut = noSpeechTimeout;
    this.clearTimer();
    this.options.onStopping?.();
    try {
      this.options.stopRecognition();
    } catch {
      // The terminal timer still provides a safe fallback if the native call fails.
    } finally {
      // Native recognizers normally emit `end`; this fallback protects against a lost event.
      this.armTimer(FINAL_TRANSCRIPT_GRACE_MS, () => this.finish());
    }
  }

  private finish() {
    if (this.finished || this.cancelled) return;
    this.finished = true;
    this.clearTimer();
    if (this.latestTranscript) this.options.onTranscript?.(this.latestTranscript);
    else this.options.onNoSpeech?.();
  }

  private fail(message: string) {
    if (this.finished || this.cancelled) return;
    this.finished = true;
    this.clearTimer();
    this.options.onError?.(message);
  }

  private armQuietTimer() {
    this.armTimer(QUIET_PERIOD_MS, () => this.stopRecognition());
  }

  private armTimer(delay: number, callback: () => void) {
    this.clearTimer();
    this.timer = setTimeout(() => {
      this.timer = null;
      callback();
    }, delay);
  }

  private clearTimer() {
    if (this.timer) clearTimeout(this.timer);
    this.timer = null;
  }
}
