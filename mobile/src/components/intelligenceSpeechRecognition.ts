import {requireOptionalNativeModule} from 'expo';
import {Platform} from 'react-native';
import {browserSpeechSession, browserSpeechSupported} from './intelligenceSpeechRecording';

export type SpeechCallbacks = {
  started: () => void;
  result: (transcript: string) => void;
  error: (code: string) => void;
  ended: () => void;
};

export type SpeechSession = {
  automaticStop?: boolean;
  finishTimeoutMs?: number;
  start: () => void;
  stop: () => void;
  dispose: () => void;
};

type NativeSpeechEvents = {
  start: null;
  result: {isFinal: boolean; results: {transcript: string}[]};
  error: {error: string};
  end: null;
};

type NativeSpeechModule = {
  isRecognitionAvailable: () => boolean;
  requestPermissionsAsync: () => Promise<{granted: boolean}>;
  start: (options: {lang: string; interimResults: boolean; continuous: boolean;
    recordingOptions: {persist: boolean}}) => void;
  stop: () => void;
  abort: () => void;
  addListener: <Event extends keyof NativeSpeechEvents>(
    event: Event,
    listener: (payload: NativeSpeechEvents[Event]) => void,
  ) => {remove: () => void};
};

function nativeRecognizer() {
  if (Platform.OS !== 'android' && Platform.OS !== 'ios') return null;
  return requireOptionalNativeModule<NativeSpeechModule>('ExpoSpeechRecognition');
}

export function supportsIntelligenceDictation() {
  if (Platform.OS === 'web') return browserSpeechSupported();
  return !!nativeRecognizer()?.isRecognitionAvailable();
}

export function createIntelligenceSpeechSession(
  language: string,
  callbacks: SpeechCallbacks,
): SpeechSession | null {
  if (Platform.OS === 'web') return browserSpeechSession(callbacks);

  const recognition = nativeRecognizer();
  if (!recognition?.isRecognitionAvailable()) return null;
  let disposed = false;
  let starting = false;
  const subscriptions = [
    recognition.addListener('start', callbacks.started),
    recognition.addListener('result', ({isFinal, results}) => {
      const transcript = results[0]?.transcript.trim();
      if (isFinal && transcript) callbacks.result(transcript);
    }),
    recognition.addListener('error', ({error}) => callbacks.error(error)),
    recognition.addListener('end', callbacks.ended),
  ];

  return {
    start: () => {
      void recognition.requestPermissionsAsync().then(({granted}) => {
        if (disposed) return;
        if (!granted) {
          callbacks.error('not-allowed');
          return;
        }
        starting = true;
        recognition.start({
          lang: language,
          continuous: false,
          interimResults: false,
          recordingOptions: {persist: false},
        });
      }).catch(() => {
        if (!disposed) callbacks.error('unavailable');
      });
    },
    stop: () => recognition.stop(),
    dispose: () => {
      disposed = true;
      subscriptions.forEach(subscription => subscription.remove());
      if (starting) recognition.abort();
    },
  };
}
