import { CloudFog, Headphones, HeartPulse, Keyboard, Layers, Mic, Shuffle, TextCursorInput, Zap, type LucideIcon } from 'lucide-react';
import type { AnswerEvent, TrainingMode, WordItem } from '../../types';
import type { ModeState } from '../../hooks/useSavedSessions';

import { t } from '../../i18n';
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
    get title() { return t('Умные карточки (SRS)'); },
    get description() { return t('Слово → ассоциация → перевод. Оценки «Не помню / Трудно / Легко» двигают интервал повторения.'); },
    icon: Layers,
  },
  writing: {
    get title() { return t('Письменный перевод'); },
    get description() { return t('EN → RU и RU → EN с клавиатуры. Опечатка в 1 букву засчитывается, есть подсказка.'); },
    icon: Keyboard,
  },
  gapfill: {
    get title() { return t('Контекст с пропуском'); },
    get description() { return t('Ваше же предложение с пропуском на месте слова: впишите его или выберите из 4 вариантов.'); },
    icon: TextCursorInput,
  },
  anagram: {
    get title() { return t('Сборщик из букв'); },
    get description() { return t('Соберите слово из перемешанных букв по переводу — мышью или с клавиатуры.'); },
    icon: Shuffle,
  },
  blitz: {
    get title() { return t('Блиц-спринт 60 с'); },
    get description() { return t('Таймер, 3 жизни и комбо ×2/×3. Выберите верный перевод как можно быстрее.'); },
    icon: Zap,
    endless: true,
  },
  survival: {
    get title() { return t('Выживание'); },
    get description() { return t('Без таймера, но любая ошибка обнуляет серию. Побейте личный рекорд.'); },
    icon: HeartPulse,
    endless: true,
  },
  fog: {
    get title() { return t('Туман войны'); },
    get description() { return t('Слово скрыто маской. Каждая подсказка-буква снижает итоговый балл.'); },
    icon: CloudFog,
  },
  listening: {
    get title() { return t('Диктант на слух'); },
    get description() { return t('Слово звучит — напишите его по-английски. Можно переслушать медленно.'); },
    icon: Headphones,
  },
  pronunciation: {
    get title() { return t('Произношение'); },
    get description() { return t('Послушайте слово и скажите его в микрофон — браузер проверит, понятно ли вы произносите.'); },
    icon: Mic,
  },
};

export const MODE_ORDER: readonly TrainingMode[] = ['flashcards', 'writing', 'gapfill', 'anagram', 'blitz', 'survival', 'fog', 'listening', 'pronunciation'];
