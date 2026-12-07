import { EN } from './i18n.en';

/* Простая локализация интерфейса: ключ — исходная русская строка, перевод — из словаря EN.
 * Подстановки: t('Добавлено слов: {0}', [n]). Данные пользователя (слова, переводы) не переводятся. */

export type Lang = 'ru' | 'en';

let current: Lang = 'ru';

export function setLang(lang: Lang): void {
  current = lang;
  if (typeof document !== 'undefined') document.documentElement.lang = lang;
}

export const getLang = (): Lang => current;

export const parseLang = (value: unknown): Lang | null => (value === 'ru' || value === 'en' ? value : null);

export function t(ru: string, args?: ReadonlyArray<string | number | null | undefined>): string {
  const text = current === 'en' ? (EN[ru] ?? ru) : ru;
  if (!args) return text;
  return text.replace(/\{(\d+)\}/g, (_m: string, i: string) => {
    const v = args[Number(i)];
    return v === undefined || v === null ? '' : String(v);
  });
}
