import {MechanicApiError, mechanicApi} from './mechanic-api';
import type {SpeechCallbacks, SpeechSession} from './intelligenceSpeechRecognition';

export function browserSpeechSupported() {
  return typeof window !== 'undefined' && !!window.isSecureContext &&
    typeof MediaRecorder !== 'undefined' && !!navigator.mediaDevices?.getUserMedia;
}

export function browserSpeechSession(callbacks: SpeechCallbacks): SpeechSession | null {
  if (!browserSpeechSupported()) return null;
  let stream: MediaStream | undefined;
  let recorder: MediaRecorder | undefined;
  const chunks: Blob[] = [];
  const controller = new AbortController();
  const release = () => stream?.getTracks().forEach(track => track.stop());

  async function transcribe() {
    release();
    if (controller.signal.aborted) return;
    try {
      const blob = new Blob(chunks, {type: recorder?.mimeType});
      if (!blob.size) {
        callbacks.ended();
        return;
      }
      const audio = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onerror = () => reject(reader.error);
        reader.onload = () => resolve(String(reader.result).split(',')[1]);
        reader.readAsDataURL(blob);
      });
      if (controller.signal.aborted) return;
      const {transcript} = await mechanicApi<{transcript: string}>('/api/intelligence/speech/transcribe', 'POST',
        {audio}, false, 53_000, undefined, controller.signal);
      if (controller.signal.aborted) return;
      if (transcript) callbacks.result(transcript);
      callbacks.ended();
    } catch (error) {
      if (controller.signal.aborted) return;
      callbacks.error(error instanceof MechanicApiError && error.code === 'INVALID_SPEECH_RECORDING'
        ? 'no-speech' : 'speech-server-unavailable');
    }
  }

  return {
    automaticStop: true,
    finishTimeoutMs: 55_000,
    start: () => {
      void navigator.mediaDevices.getUserMedia({audio: true}).then(input => {
        stream = input;
        if (controller.signal.aborted) {
          release();
          return;
        }
        const mimeType = ['audio/webm;codecs=opus', 'audio/mp4', 'audio/ogg;codecs=opus']
          .find(type => MediaRecorder.isTypeSupported(type));
        recorder = new MediaRecorder(stream, mimeType ? {mimeType, audioBitsPerSecond: 64_000} : undefined);
        recorder.ondataavailable = event => {if (event.data.size) chunks.push(event.data);};
        recorder.onstop = () => void transcribe();
        recorder.onerror = () => callbacks.error('audio-capture');
        recorder.start();
        callbacks.started();
      }).catch((error: unknown) => {
        release();
        if (!controller.signal.aborted) callbacks.error(error instanceof DOMException && error.name === 'NotAllowedError'
          ? 'not-allowed' : 'audio-capture');
      });
    },
    stop: () => {
      if (recorder?.state === 'recording') recorder.stop();
      else callbacks.error('speech-timeout');
    },
    dispose: () => {
      controller.abort();
      if (recorder) {
        recorder.ondataavailable = recorder.onstop = recorder.onerror = null;
        if (recorder.state === 'recording') recorder.stop();
      }
      release();
    },
  };
}
