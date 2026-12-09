import { useEffect, useRef, useState } from 'react';
import { Platform, ScrollView, Text } from 'react-native';
import NetInfo from '@react-native-community/netinfo';
import { SafeAreaView } from 'react-native-safe-area-context';
import { selectVoiceTranscript, type VoiceSubject } from './voice-score-entry';
import { VoiceRecorderLifecycle, type VoiceRecorderCapture } from './voice-recorder-lifecycle';
import { Button, Card, ErrorText, SheetHandle, SheetHeader, styles } from './ui';
import {
  cancelLocalVoiceModelDownload,
  downloadLocalVoiceModel,
  hasLocalVoiceModel,
} from './voice-model';

type SpeechModule = typeof import('expo-speech-recognition');
type NativeSubscription = { remove: () => void };

export function VoiceCaptureSheet({
  subjects,
  onClose,
  onTranscript,
}: {
  subjects: VoiceSubject[];
  onClose: () => void;
  onTranscript: (transcript: string) => void;
}) {
  const speech = useRef<SpeechModule | null>(null);
  const subscriptions = useRef<NativeSubscription[]>([]);
  const onTranscriptRef = useRef(onTranscript);
  onTranscriptRef.current = onTranscript;
  const cancelled = useRef(false);
  const lifecycle = useRef<VoiceRecorderLifecycle | null>(null);
  const activeCapture = useRef<VoiceRecorderCapture | null>(null);
  const stoppingCapture = useRef(false);
  const finishTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [recording, setRecording] = useState(false);
  const [stopping, setStopping] = useState(false);
  const [starting, setStarting] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [status, setStatus] = useState('Voice recording stays on this device.');
  const [needsAndroidModel, setNeedsAndroidModel] = useState(false);
  const [modelDownload, setModelDownload] = useState(false);
  const [wifi, setWifi] = useState(false);
  const [transcript, setTranscript] = useState('');
  const [needsInterpreterModel, setNeedsInterpreterModel] = useState(true);
  const [interpreterDownloadPercent, setInterpreterDownloadPercent] = useState(0);
  const [interpreterDownloading, setInterpreterDownloading] = useState(false);

  if (!lifecycle.current) {
    lifecycle.current = new VoiceRecorderLifecycle({
      stopRecognition: () => speech.current?.ExpoSpeechRecognitionModule.stop(),
      onStopping: () => {
        stoppingCapture.current = true;
        setRecording(false);
        setStopping(true);
        setStatus('Finishing transcription…');
      },
      onTranscript: (recognized) => {
        finishCaptureUi();
        onTranscriptRef.current(recognized);
      },
      onNoSpeech: () => {
        finishCaptureUi();
        setError('No words were recognized. Try again or close voice entry.');
      },
      onError: (message) => {
        finishCaptureUi();
        setError(message || 'Recording stopped. Try again or score manually.');
      },
    });
  }

  useEffect(() => {
    let active = true;
    void hasLocalVoiceModel()
      .then((ready) => {
        if (!active) return;
        setNeedsInterpreterModel(!ready);
        if (ready) void startRecording();
      })
      .catch(() => {
        if (active) setError('The on-device language model status could not be checked.');
      });
    const unsubscribe = NetInfo.addEventListener((state) =>
      setWifi(state.type === 'wifi' && state.isConnected === true),
    );
    return () => {
      active = false;
      cancelled.current = true;
      unsubscribe();
    };
  }, []);

  useEffect(
    () => () => {
      cancelled.current = true;
      activeCapture.current?.cancel();
      activeCapture.current = null;
      if (finishTimer.current) clearTimeout(finishTimer.current);
      try {
        speech.current?.ExpoSpeechRecognitionModule.stop();
      } catch {
        /* Native runtime may be absent during teardown. */
      }
      void cancelLocalVoiceModelDownload().catch(() => {});
      subscriptions.current.forEach((subscription) => subscription.remove());
    },
    [],
  );

  function clearSubscriptions() {
    subscriptions.current.forEach((subscription) => subscription.remove());
    subscriptions.current = [];
  }

  function finishCaptureUi() {
    activeCapture.current = null;
    stoppingCapture.current = false;
    setRecording(false);
    setStarting(false);
    setStopping(false);
    setStatus('Recording stopped.');
    clearSubscriptions();
  }

  async function loadSpeechModule() {
    if (speech.current) return speech.current;
    setLoading(true);
    setError('');
    try {
      // Deliberately lazy: Expo Go only uses the sample preview and never loads this native module.
      speech.current = await import('expo-speech-recognition');
      return speech.current;
    } catch {
      setError(
        'Voice dictation needs the installed Tallywise app. Expo Go uses the sample preview.',
      );
      return null;
    } finally {
      setLoading(false);
    }
  }

  async function checkDevice() {
    const module = await loadSpeechModule();
    if (!module) return false;
    const recognizer = module.ExpoSpeechRecognitionModule;
    if (!recognizer.supportsOnDeviceRecognition()) {
      setStatus(
        'On-device English speech recognition is not available on this device. Manual scoring still works.',
      );
      return false;
    }
    if (Platform.OS === 'ios' && Number.parseFloat(String(Platform.Version)) < 17) {
      setStatus(
        'On-device voice entry requires iOS 17 or later on this device. Manual scoring still works.',
      );
      return false;
    }
    if (Platform.OS === 'android') {
      if (Number(Platform.Version) < 33) {
        setStatus(
          'On-device voice entry requires Android 13 or later on this device. Manual scoring still works.',
        );
        return false;
      }
      const locales = await recognizer.getSupportedLocales({
        androidRecognitionServicePackage: 'com.google.android.as',
      });
      if (!locales.installedLocales.some((locale) => locale.toLowerCase().startsWith('en'))) {
        setNeedsAndroidModel(true);
        setStatus('Download the offline English speech model over Wi-Fi to enable dictation.');
        return false;
      }
    }
    return true;
  }

  async function downloadAndroidModel() {
    const module = await loadSpeechModule();
    if (!module || !wifi) return;
    setModelDownload(true);
    setError('');
    try {
      const result = await module.ExpoSpeechRecognitionModule.androidTriggerOfflineModelDownload({
        locale: 'en-US',
      });
      if (result.status === 'download_success') {
        setNeedsAndroidModel(false);
        setStatus('Offline English speech model is ready.');
      } else if (result.status === 'download_scheduled' || result.status === 'opened_dialog') {
        setStatus(
          'Android is preparing the offline English model. You can cancel in the system dialog.',
        );
        const started = Date.now();
        const poll = async () => {
          try {
            const locales = await module.ExpoSpeechRecognitionModule.getSupportedLocales({
              androidRecognitionServicePackage: 'com.google.android.as',
            });
            const installed = locales.installedLocales.some((locale) =>
              locale.toLowerCase().startsWith('en'),
            );
            if (installed) {
              setNeedsAndroidModel(false);
              setStatus('Offline English speech model is ready.');
            } else if (Date.now() - started < 180_000) {
              finishTimer.current = setTimeout(() => void poll(), 2000);
            } else {
              setStatus('The download did not finish. Check Wi-Fi and try again.');
            }
          } catch {
            setError('Could not check for the offline English model. Try again later.');
          }
        };
        void poll();
      }
    } catch {
      setError('The offline speech model could not be downloaded. Check Wi-Fi and try again.');
    } finally {
      setModelDownload(false);
    }
  }

  async function downloadInterpreterModel() {
    setInterpreterDownloading(true);
    setError('');
    setInterpreterDownloadPercent(0);
    try {
      await downloadLocalVoiceModel(({ percent }) => setInterpreterDownloadPercent(percent));
      setNeedsInterpreterModel(false);
      setStatus('On-device language model is ready. Audio and transcript remain on this phone.');
    } catch (downloadError) {
      setError(
        downloadError instanceof Error
          ? downloadError.message
          : 'The language model download failed. Check Wi-Fi and try again.',
      );
    } finally {
      setInterpreterDownloading(false);
    }
  }

  async function cancelInterpreterDownload() {
    await cancelLocalVoiceModelDownload();
    setInterpreterDownloading(false);
    setError('Language model download cancelled. You can retry over Wi-Fi.');
  }

  async function startRecording() {
    if (stoppingCapture.current) return;
    let capture: VoiceRecorderCapture | null = null;
    try {
      const module = await loadSpeechModule();
      if (cancelled.current) return;
      if (!module) return;
      if (!(await checkDevice()) || cancelled.current) return;
      const recognizer = module.ExpoSpeechRecognitionModule;
      const permission = await recognizer.requestMicrophonePermissionsAsync();
      if (cancelled.current) return;
      if (!permission.granted) {
        setError('Microphone permission is needed for voice entry. You can keep scoring manually.');
        return;
      }
      if (!recognizer.isRecognitionAvailable()) {
        setError(
          'On-device speech recognition is unavailable. Check the device language settings or score manually.',
        );
        return;
      }
      capture = lifecycle.current?.begin() ?? null;
      if (!capture) return;
      activeCapture.current = capture;
      setTranscript('');
      setError('');
      subscriptions.current = [
        recognizer.addListener('result', (event) => {
          if (activeCapture.current !== capture) return;
          const recognized = selectVoiceTranscript(event.results);
          if (!recognized) return;
          capture?.speech(recognized);
          setTranscript(recognized);
        }),
        recognizer.addListener('error', (event) => {
          if (activeCapture.current !== capture) return;
          capture?.failed(event.message || 'Recording stopped. Try again or score manually.');
        }),
        recognizer.addListener('start', () => {
          if (activeCapture.current !== capture) return;
          setStatus('Speech recognition started. Starting microphone…');
        }),
        recognizer.addListener('audiostart', () => {
          if (activeCapture.current !== capture) return;
          setStarting(false);
          setRecording(true);
          setStatus(
            'Microphone active. Capture stops after a short pause; you can also stop anytime.',
          );
          capture?.microphoneActive();
        }),
        recognizer.addListener('end', () => capture?.ended()),
      ];
      setStarting(true);
      setStatus('Starting microphone…');
      recognizer.start({
        lang: 'en-US',
        maxAlternatives: 1,
        continuous: true,
        interimResults: true,
        addsPunctuation: true,
        requiresOnDeviceRecognition: true,
        ...(Platform.OS === 'android'
          ? { androidRecognitionServicePackage: 'com.google.android.as' }
          : {}),
        contextualStrings: subjects.map((subject) => subject.name),
      });
    } catch (error) {
      if (cancelled.current) return;
      capture?.cancel();
      if (activeCapture.current === capture) {
        activeCapture.current = null;
        stoppingCapture.current = false;
      }
      clearSubscriptions();
      setStarting(false);
      setStopping(false);
      setError(
        error instanceof Error
          ? error.message
          : 'Recording could not start. Check microphone access and try again.',
      );
    }
  }

  function stopRecording() {
    activeCapture.current?.stopManually();
  }

  function cancelCapture() {
    cancelled.current = true;
    activeCapture.current?.cancel();
    activeCapture.current = null;
    stoppingCapture.current = false;
    setStarting(false);
    setStopping(false);
    if (finishTimer.current) clearTimeout(finishTimer.current);
    finishTimer.current = null;
    clearSubscriptions();
    try {
      speech.current?.ExpoSpeechRecognitionModule.stop();
    } catch {
      /* Cancel still discards the transcript already received. */
    }
    setTranscript('');
    void cancelLocalVoiceModelDownload().catch(() => {});
    onClose();
  }

  return (
    <SafeAreaView style={styles.page}>
      <SheetHandle onDismiss={cancelCapture} />
      <SheetHeader title="Voice score entry" onClose={cancelCapture} onDone={cancelCapture} />
      <ScrollView contentContainerStyle={styles.content}>
        <Card>
          <Text style={styles.body}>{status}</Text>
          <Text style={styles.muted}>
            English only. Audio and transcript stay on this phone and are cleared when review
            closes.
          </Text>
          {needsInterpreterModel && (
            <>
              <Text style={styles.muted}>
                The on-device language model is about 398 MB. Downloading it uses Wi-Fi only and is
                optional until you choose voice entry.
              </Text>
              <Button
                title={
                  interpreterDownloading
                    ? `Downloading model · ${interpreterDownloadPercent}%`
                    : 'Download ~398 MB language model over Wi-Fi'
                }
                onPress={() => void downloadInterpreterModel()}
                disabled={interpreterDownloading || !wifi}
              />
              {interpreterDownloading && (
                <Button
                  title="Cancel model download"
                  secondary
                  onPress={() => void cancelInterpreterDownload()}
                />
              )}
              {!wifi && (
                <Text style={styles.muted}>
                  Connect to Wi-Fi to download the on-device language model.
                </Text>
              )}
            </>
          )}
          {needsAndroidModel && (
            <Button
              title={
                modelDownload ? 'Preparing offline model…' : 'Download English model over Wi-Fi'
              }
              onPress={() => void downloadAndroidModel()}
              disabled={!wifi || modelDownload}
            />
          )}
          {needsAndroidModel && !wifi && (
            <Text style={styles.muted}>Connect to Wi-Fi before downloading the offline model.</Text>
          )}
          <ErrorText error={error || null} />
          <Button
            title={
              starting
                ? 'Starting microphone…'
                : stopping
                  ? 'Finishing transcription…'
                  : recording
                    ? 'Stop recording'
                    : 'Start recording'
            }
            onPress={() => (recording ? stopRecording() : void startRecording())}
            disabled={
              starting ||
              stopping ||
              loading ||
              modelDownload ||
              needsAndroidModel ||
              needsInterpreterModel ||
              interpreterDownloading
            }
          />
          {recording && (
            <Text accessibilityLiveRegion="polite" style={styles.label}>
              Recording
            </Text>
          )}
          <Button title="Cancel" secondary onPress={cancelCapture} />
        </Card>
        {transcript ? (
          <Text selectable style={styles.muted}>
            {transcript}
          </Text>
        ) : null}
      </ScrollView>
    </SafeAreaView>
  );
}
