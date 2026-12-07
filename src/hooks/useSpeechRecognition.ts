import { useCallback, useEffect, useRef, useState } from 'react';

import { t } from '../i18n';
/* Минимальные типы Web Speech Recognition API (в lib.dom их нет). */
interface RecognitionAlternative {
  transcript: string;
  confidence: number;
}
interface RecognitionEvent {
  results: ArrayLike<ArrayLike<RecognitionAlternative>>;
}
interface RecognitionErrorEvent {
  error: string;
}
interface Recognition {
  lang: string;
  interimResults: boolean;
  maxAlternatives: number;
  continuous: boolean;
  onresult: ((e: RecognitionEvent) => void) | null;
  onerror: ((e: RecognitionErrorEvent) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  abort: () => void;
}
type RecognitionCtor = new () => Recognition;

const getCtor = (): RecognitionCtor | null => {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as { SpeechRecognition?: RecognitionCtor; webkitSpeechRecognition?: RecognitionCtor };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
};

export type RecognitionStatus = 'idle' | 'listening' | 'error';

/** Распознавание речи: возвращает варианты того, что услышал браузер. */
export function useSpeechRecognition(lang = 'en-US') {
  const supported = getCtor() !== null;
  const [status, setStatus] = useState<RecognitionStatus>('idle');
  const [error, setError] = useState<string | null>(null);
  const recRef = useRef<Recognition | null>(null);

  useEffect(() => () => recRef.current?.abort(), []);

  const listen = useCallback(
    (onResult: (alternatives: string[]) => void) => {
      const Ctor = getCtor();
      if (!Ctor) return;
      recRef.current?.abort();
      const rec = new Ctor();
      rec.lang = lang;
      rec.interimResults = false;
      rec.maxAlternatives = 5;
      rec.continuous = false;
      let gotResult = false;
      rec.onresult = (e) => {
        gotResult = true;
        const first = e.results[0];
        const alts: string[] = [];
        if (first) for (let i = 0; i < first.length; i++) alts.push(first[i].transcript);
        onResult(alts);
      };
      rec.onerror = (e) => {
        setStatus('error');
        setError(
          e.error === 'not-allowed' || e.error === 'service-not-allowed'
            ? t('Нет доступа к микрофону — разрешите его в настройках браузера.')
            : e.error === 'no-speech'
              ? t('Ничего не услышал. Попробуйте ещё раз, чуть громче.')
              : t('Не получилось распознать. Попробуйте ещё раз.'),
        );
      };
      rec.onend = () => {
        setStatus((s) => (s === 'listening' ? 'idle' : s));
        if (!gotResult) setError((prev) => prev ?? t('Ничего не услышал. Попробуйте ещё раз.'));
      };
      recRef.current = rec;
      setError(null);
      setStatus('listening');
      try {
        rec.start();
      } catch {
        setStatus('error');
        setError(t('Микрофон занят. Попробуйте ещё раз.'));
      }
    },
    [lang],
  );

  const stop = useCallback(() => {
    recRef.current?.abort();
    setStatus('idle');
  }, []);

  return { supported, status, error, listen, stop };
}
