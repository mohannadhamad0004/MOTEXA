import {execFile} from 'node:child_process';
import {existsSync} from 'node:fs';
import {delimiter, resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {DiagnosticError} from './diagnostic-engine.js';

const maxBytes = 5 * 1024 * 1024;
const worker = fileURLToPath(new URL('../../scripts/transcribe-speech.py', import.meta.url));
const defaultModel = fileURLToPath(new URL('../../.private/whisper-base/', import.meta.url));
const localDependencies = fileURLToPath(new URL('../../.private/speech-deps/', import.meta.url));
let active = 0;

export async function transcribeSpeech(rawAudio: unknown, signal: AbortSignal) {
  if (typeof rawAudio !== 'string' || !rawAudio || rawAudio.length > Math.ceil(maxBytes / 3) * 4 ||
      !/^[A-Za-z0-9+/]+={0,2}$/.test(rawAudio)) {
    throw new DiagnosticError(400, 'INVALID_SPEECH_RECORDING');
  }
  const audio = Buffer.from(rawAudio, 'base64');
  if (!audio.length || audio.length > maxBytes) throw new DiagnosticError(400, 'INVALID_SPEECH_RECORDING');
  const model = process.env.MOTEXA_WHISPER_MODEL_DIR || defaultModel;
  if (!existsSync(resolve(model, 'model.bin'))) throw new DiagnosticError(503, 'SPEECH_TRANSCRIPTION_UNAVAILABLE');
  if (active >= 2) throw new DiagnosticError(429, 'SPEECH_TRANSCRIPTION_BUSY');

  active++;
  try {
    const transcript = await new Promise<string>((accept, reject) => {
      const env = {...process.env, PYTHONPATH: [localDependencies, process.env.PYTHONPATH].filter(Boolean).join(delimiter)};
      const child = execFile(process.env.MOTEXA_WHISPER_PYTHON || 'python', [worker, resolve(model)], {
        encoding: 'utf8', timeout: 50_000, maxBuffer: 64 * 1024, windowsHide: true, signal,
        env,
      }, (error, stdout) => {
        if (error) reject(new DiagnosticError(error.code === 2 ? 422 : 503,
          error.code === 2 ? 'INVALID_SPEECH_RECORDING' : 'SPEECH_TRANSCRIPTION_UNAVAILABLE'));
        else accept(stdout.trim().slice(0, 1200));
      });
      child.stdin?.on('error', () => {});
      child.stdin?.end(audio);
    });
    return transcript;
  } finally {
    active--;
  }
}
