import { useCallback } from 'react';

/** Обычная и замедленная скорость озвучки. */
export const SPEECH_RATE = { normal: 0.92, slow: 0.55 } as const;

const synthSupported = (): boolean => typeof window !== 'undefined' && 'speechSynthesis' in window;
const audioSupported = (): boolean => typeof window !== 'undefined' && typeof Audio !== 'undefined';

/* ---------- 1. Голос Google Переводчика ---------- */

/** Неофициальный эндпоинт озвучки Google Translate (до ~200 символов). */
const googleTtsUrl = (text: string, lang: string, slow: boolean): string =>
  `https://translate.google.com/translate_tts?ie=UTF-8&client=tw-ob&tl=${encodeURIComponent(lang)}` +
  `${slow ? '&ttsspeed=0.3' : ''}&q=${encodeURIComponent(text)}`;

let currentAudio: HTMLAudioElement | null = null;
/** Если Google однажды не ответил — до перезагрузки страницы используем голос браузера. */
let googleFailed = false;

/* ---------- 2. Запасной вариант: лучший голос браузера ---------- */

/** Самые естественные голоса в разных системах — в порядке предпочтения. */
const PREFERRED_VOICES = [
  /google us english/i,
  /natural/i, // Microsoft Aria/Jenny/Guy Online (Natural) в Edge
  /(aria|jenny|guy).*online/i,
  /samantha|ava|allison|evan|nathan|zoe/i, // iOS / macOS
  /google uk english female/i,
  /english.*(united states)/i,
];

function pickVoice(lang: string): SpeechSynthesisVoice | undefined {
  const prefix = lang.slice(0, 2);
  const voices = window.speechSynthesis.getVoices().filter((v) => v.lang.replace('_', '-').startsWith(prefix));
  for (const pattern of PREFERRED_VOICES) {
    const found = voices.find((v) => pattern.test(v.name) && v.lang.replace('_', '-') === lang);
    if (found) return found;
  }
  for (const pattern of PREFERRED_VOICES) {
    const found = voices.find((v) => pattern.test(v.name));
    if (found) return found;
  }
  return voices.find((v) => v.lang.replace('_', '-') === lang && !v.localService) ?? voices.find((v) => v.lang === lang) ?? voices[0];
}

function speakWithBrowser(text: string, lang: string, rate: number): void {
  if (!synthSupported()) return;
  const synth = window.speechSynthesis;
  synth.cancel();
  const utterance = new SpeechSynthesisUtterance(text);
  utterance.lang = lang;
  utterance.rate = rate;
  const voice = pickVoice(lang);
  if (voice) utterance.voice = voice;
  synth.speak(utterance);
}

// Голоса в Chrome подгружаются асинхронно — «прогреваем» список.
if (synthSupported()) window.speechSynthesis.getVoices();

/* ---------- Общая функция ---------- */

export function speakText(text: string, lang = 'en-US', rate: number = SPEECH_RATE.normal): void {
  const clean = text.trim();
  if (!clean) return;
  const slow = rate < SPEECH_RATE.normal;

  currentAudio?.pause();
  if (synthSupported()) window.speechSynthesis.cancel();

  if (googleFailed || !audioSupported() || clean.length > 200) {
    speakWithBrowser(clean, lang, rate);
    return;
  }

  const audio = new Audio(googleTtsUrl(clean, lang, slow));
  currentAudio = audio;
  const fallback = (): void => {
    googleFailed = true;
    if (currentAudio === audio) speakWithBrowser(clean, lang, rate);
  };
  audio.addEventListener('error', fallback, { once: true });
  audio.play().catch((err: unknown) => {
    // NotAllowedError — автозапуск заблокирован браузером (это не поломка Google).
    if (err instanceof DOMException && err.name === 'NotAllowedError') return;
    if (err instanceof DOMException && err.name === 'AbortError') return;
    fallback();
  });
}

/** Озвучка: голос Google Переводчика, при недоступности — лучший голос браузера. */
export function useSpeech(): { speak: (text: string, lang?: string, rate?: number) => void; supported: boolean } {
  const supported = audioSupported() || synthSupported();
  const speak = useCallback((text: string, lang?: string, rate?: number) => speakText(text, lang, rate), []);
  return { speak, supported };
}
