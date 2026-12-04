import { useCallback } from 'react';

const isSupported = (): boolean => typeof window !== 'undefined' && 'speechSynthesis' in window;

/** Озвучка через встроенный Web Speech API. */
export function useSpeech(): { speak: (text: string, lang?: string) => void; supported: boolean } {
  const supported = isSupported();

  const speak = useCallback(
    (text: string, lang = 'en-US') => {
      if (!supported || !text.trim()) return;
      const synth = window.speechSynthesis;
      synth.cancel();
      const utterance = new SpeechSynthesisUtterance(text);
      utterance.lang = lang;
      utterance.rate = 0.92;
      const prefix = lang.slice(0, 2);
      const voices = synth.getVoices().filter((v) => v.lang.startsWith(prefix));
      const voice = voices.find((v) => v.lang === lang) ?? voices[0];
      if (voice) utterance.voice = voice;
      synth.speak(utterance);
    },
    [supported],
  );

  return { speak, supported };
}
