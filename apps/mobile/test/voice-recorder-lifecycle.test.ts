import { afterEach, describe, expect, it, vi } from 'vitest';
import { VoiceRecorderLifecycle } from '../src/voice-recorder-lifecycle';

describe('voice recorder lifecycle', () => {
  afterEach(() => vi.useRealTimers());

  it('stops after two quiet seconds, resets the timer when speech resumes, and waits for end', () => {
    vi.useFakeTimers();
    const stopRecognition = vi.fn();
    const onTranscript = vi.fn();
    const lifecycle = new VoiceRecorderLifecycle({ stopRecognition, onTranscript });
    lifecycle.begin();
    lifecycle.microphoneActive();
    lifecycle.speech('Bryan got five');

    vi.advanceTimersByTime(1900);
    lifecycle.speech('Bryan got five points');
    vi.advanceTimersByTime(1900);
    expect(stopRecognition).not.toHaveBeenCalled();
    vi.advanceTimersByTime(100);
    expect(stopRecognition).toHaveBeenCalledTimes(1);
    expect(onTranscript).not.toHaveBeenCalled();

    lifecycle.speech('Bryan got five points');
    lifecycle.ended();
    lifecycle.ended();
    expect(onTranscript).toHaveBeenCalledTimes(1);
    expect(onTranscript).toHaveBeenCalledWith('Bryan got five points');
  });

  it('stops after ten seconds with no speech and reports no recognized words after end', () => {
    vi.useFakeTimers();
    const stopRecognition = vi.fn();
    const onNoSpeech = vi.fn();
    const lifecycle = new VoiceRecorderLifecycle({ stopRecognition, onNoSpeech });
    lifecycle.begin();
    lifecycle.microphoneActive();
    vi.advanceTimersByTime(9999);
    expect(stopRecognition).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(stopRecognition).toHaveBeenCalledTimes(1);
    expect(onNoSpeech).not.toHaveBeenCalled();
    lifecycle.ended();
    expect(onNoSpeech).toHaveBeenCalledTimes(1);
  });

  it('keeps the no-words message when recognition reports an error after the timeout', () => {
    vi.useFakeTimers();
    const stopRecognition = vi.fn();
    const onNoSpeech = vi.fn();
    const onError = vi.fn();
    const lifecycle = new VoiceRecorderLifecycle({ stopRecognition, onNoSpeech, onError });
    lifecycle.begin();
    lifecycle.microphoneActive();
    vi.advanceTimersByTime(10_000);
    lifecycle.failed('No speech detected');

    expect(onNoSpeech).toHaveBeenCalledTimes(1);
    expect(onError).not.toHaveBeenCalled();
  });

  it('ignores an old capture end event after a newer capture begins', () => {
    vi.useFakeTimers();
    const onTranscript = vi.fn();
    const onNoSpeech = vi.fn();
    const lifecycle = new VoiceRecorderLifecycle({
      stopRecognition: vi.fn(),
      onTranscript,
      onNoSpeech,
    });
    const oldCapture = lifecycle.begin();
    oldCapture.microphoneActive();
    oldCapture.speech('old words');
    oldCapture.stopManually();

    const newCapture = lifecycle.begin();
    newCapture.microphoneActive();
    newCapture.speech('new words');
    oldCapture.ended();

    expect(onTranscript).not.toHaveBeenCalled();
    newCapture.ended();
    expect(onTranscript).toHaveBeenCalledTimes(1);
    expect(onTranscript).toHaveBeenCalledWith('new words');
    expect(onNoSpeech).not.toHaveBeenCalled();
  });

  it('keeps manual stop, cancellation, and duplicate native events safe', () => {
    vi.useFakeTimers();
    const stopRecognition = vi.fn();
    const onTranscript = vi.fn();
    const onNoSpeech = vi.fn();
    const lifecycle = new VoiceRecorderLifecycle({ stopRecognition, onTranscript, onNoSpeech });
    lifecycle.begin();
    lifecycle.microphoneActive();
    lifecycle.speech('Emily lost four');
    lifecycle.stopManually();
    lifecycle.stopManually();
    expect(stopRecognition).toHaveBeenCalledTimes(1);
    lifecycle.ended();
    lifecycle.ended();
    expect(onTranscript).toHaveBeenCalledTimes(1);

    lifecycle.begin();
    lifecycle.microphoneActive();
    lifecycle.speech('discard this');
    lifecycle.cancel();
    vi.advanceTimersByTime(20_000);
    lifecycle.ended();
    expect(stopRecognition).toHaveBeenCalledTimes(1);
    expect(onTranscript).toHaveBeenCalledTimes(1);
    expect(onNoSpeech).not.toHaveBeenCalled();
  });
});
