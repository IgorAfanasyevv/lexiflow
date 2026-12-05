import { CloudFog, Headphones, HeartPulse, Keyboard, Layers, Mic, Shuffle, TextCursorInput, Zap, type LucideIcon } from 'lucide-react';
import type { AnswerEvent, TrainingMode, WordItem } from '../../types';
import type { ModeState } from '../../hooks/useSavedSessions';

/** Общие пропсы всех режимов тренировки. */
export interface ModeProps {
  /** Слова сессии (снимок на момент старта). */
  words: WordItem[];
  /** Весь словарь — источник дистракторов. */
  pool: WordItem[];
  onAnswer: (event: AnswerEvent) => void;
  onFinish: () => void;
  /** Сохранённое внутреннее состояние режима (блиц, выживание) — продолжить с того же места. */
  resumeState?: ModeState;
  /** Режим сообщает своё внутреннее состояние, чтобы его можно было сохранить. */
  onStateChange?: (state: ModeState) => void;
}

export interface ModeInfo {
  title: string;
  description: string;
  icon: LucideIcon;
  /** Бесконечный режим — размер сессии не важен. */
  endless?: boolean;
}

export const MODE_INFO: Readonly<Record<TrainingMode, ModeInfo>> = {
  flashcards: {
    title: 'Умные карточки (SRS)',
    description: 'Слово → ассоциация → перевод. Оценки «Не помню / Трудно / Легко» двигают интервал повторения.',
    icon: Layers,
  },
  writing: {
    title: 'Письменный перевод',
    description: 'EN → RU и RU → EN с клавиатуры. Опечатка в 1 букву засчитывается, есть подсказка.',
    icon: Keyboard,
  },
  gapfill: {
    title: 'Контекст с пропуском',
    description: 'Ваше же предложение с пропуском на месте слова: впишите его или выберите из 4 вариантов.',
    icon: TextCursorInput,
  },
  anagram: {
    title: 'Сборщик из букв',
    description: 'Соберите слово из перемешанных букв по переводу — мышью или с клавиатуры.',
    icon: Shuffle,
  },
  blitz: {
    title: 'Блиц-спринт 60 с',
    description: 'Таймер, 3 жизни и комбо ×2/×3. Выберите верный перевод как можно быстрее.',
    icon: Zap,
    endless: true,
  },
  survival: {
    title: 'Выживание',
    description: 'Без таймера, но любая ошибка обнуляет серию. Побейте личный рекорд.',
    icon: HeartPulse,
    endless: true,
  },
  fog: {
    title: 'Туман войны',
    description: 'Слово скрыто маской. Каждая подсказка-буква снижает итоговый балл.',
    icon: CloudFog,
  },
  listening: {
    title: 'Диктант на слух',
    description: 'Слово звучит — напишите его по-английски. Можно переслушать медленно.',
    icon: Headphones,
  },
  pronunciation: {
    title: 'Произношение',
    description: 'Послушайте слово и скажите его в микрофон — браузер проверит, понятно ли вы произносите.',
    icon: Mic,
  },
};

export const MODE_ORDER: readonly TrainingMode[] = ['flashcards', 'writing', 'gapfill', 'anagram', 'blitz', 'survival', 'fog', 'listening', 'pronunciation'];
