import {useEffect, useRef, useState, useSyncExternalStore} from 'react';
import {AppState, Platform} from 'react-native';
import {
  createIntelligenceSpeechSession,
  supportsIntelligenceDictation,
} from './intelligenceSpeechRecognition';

const subscribeToAvailability = () => () => {};
const unavailableOnServer = () => false;

type Phase = 'idle' | 'starting' | 'listening' | 'finishing';

export function appendIntelligenceTranscript(draft: string, spoken: string, limit = 1200) {
  const transcript = spoken.trim();
  if (!transcript) return draft;
  const remaining = limit - draft.length;
  const separator = draft && !/\s$/.test(draft) ? ' ' : '';
  if (remaining <= separator.length) return draft;
  return draft + separator + transcript.slice(0, remaining - separator.length);
}

export function useIntelligenceDictation(
  language: string,
  context: string,
  blocked: boolean,
  onTranscript: (transcript: string) => void,
) {
  const available = useSyncExternalStore(subscribeToAvailability, supportsIntelligenceDictation, unavailableOnServer);
  const [phase, setPhase] = useState<Phase>('idle');
  const [error, setError] = useState('');
  const session = useRef<ReturnType<typeof createIntelligenceSpeechSession>>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const transcript = useRef('');
  const capturedContext = useRef('');
  const currentContext = useRef(context);

  function dispose() {
    clearTimeout(timer.current);
    const active = session.current;
    session.current = null;
    transcript.current = '';
    if (active) {
      try {
        active.dispose();
      } catch {
        // The recognizer may already have shut down.
      }
    }
  }

  useEffect(() => {
    currentContext.current = context;
    let activeContext = true;
    queueMicrotask(() => {
      if (!activeContext || session.current) return;
      setPhase('idle');
      setError('');
    });
    const isWeb = Platform.OS === 'web' && typeof document !== 'undefined';
    const cancel = () => {
      if (!session.current) return;
      dispose();
      setPhase('idle');
    };
    const onVisibility = () => {
      if (document.hidden) cancel();
    };

    if (isWeb) {
      document.addEventListener('visibilitychange', onVisibility);
      window.addEventListener('pagehide', cancel);
    }
    const subscription = isWeb ? undefined : AppState.addEventListener('change', state => {
      if (state === 'background') cancel();
    });

    return () => {
      activeContext = false;
      dispose();
      if (isWeb) {
        document.removeEventListener('visibilitychange', onVisibility);
        window.removeEventListener('pagehide', cancel);
      }
      subscription?.remove();
    };
  }, [context, language, blocked]);

  function finish(code = '', text = '') {
    dispose();
    setPhase('idle');
    setError(code);
    if (text) onTranscript(text);
  }

  function start() {
    if (blocked || session.current) return;
    setError('');
    let active: ReturnType<typeof createIntelligenceSpeechSession> = null;
    const isCurrent = () => !!active && session.current === active &&
      currentContext.current === capturedContext.current;

    try {
      active = createIntelligenceSpeechSession(language, {
        started: () => {
          if (!isCurrent()) return;
          setPhase('listening');
        },
        result: text => {
          if (isCurrent()) transcript.current = text;
        },
        error: code => {
          if (isCurrent()) finish(code === 'aborted' ? '' : code);
        },
        ended: () => {
          if (!isCurrent()) return;
          const recognized = transcript.current;
          finish(recognized ? '' : 'no-speech', recognized);
        },
      });
      if (!active) {
        setError('unavailable');
        return;
      }
      capturedContext.current = context;
      session.current = active;
      setPhase('starting');
      timer.current = setTimeout(() => {
        if (!isCurrent()) return;
        if (active?.automaticStop && active === session.current) completeCapture(active);
        else if (transcript.current) finish('', transcript.current);
        else finish('speech-timeout');
      }, 45_000);
      active.start();
    } catch {
      finish('unavailable');
    }
  }

  function stop() {
    const active = session.current;
    if (!active) return;
    if (phase === 'starting') {
      finish();
      return;
    }
    completeCapture(active);
  }

  function completeCapture(active: NonNullable<typeof session.current>) {
    setPhase('finishing');
    clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      if (session.current !== active) return;
      const recognized = transcript.current;
      finish(recognized ? '' : 'no-speech', recognized);
    }, active.finishTimeoutMs ?? 6_000);
    try {
      active.stop();
    } catch {
      finish('unavailable');
    }
  }

  return {available, phase, error, start, stop, cancel: () => finish()};
}

