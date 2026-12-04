export type ProfileId = 'igor' | 'sonya';

export interface Profile {
  id: ProfileId;
  name: string;
  emoji: string;
  /** Родительный падеж: «слова Игоря». */
  nameGenitive: string;
}

export const PROFILES: ReadonlyArray<Profile> = [
  { id: 'igor', name: 'Игорь', nameGenitive: 'Игоря', emoji: '🦊' },
  { id: 'sonya', name: 'Соня', nameGenitive: 'Сони', emoji: '🐰' },
];

export const DEFAULT_PROFILE: ProfileId = 'igor';

export const isProfileId = (value: unknown): value is ProfileId =>
  PROFILES.some((p) => p.id === value);

export const parseProfile = (value: unknown): ProfileId | null => (isProfileId(value) ? value : null);

/**
 * Ключ localStorage для данных профиля.
 * Игорь использует старые ключи без префикса — так существующие данные сохраняются без миграции.
 */
export const profileKey = (profile: ProfileId, base: string): string =>
  profile === 'igor' ? `lexiflow.${base}` : `lexiflow.${profile}.${base}`;

/** Профиль из адреса: …/#sonya или …/#igor */
export const profileFromHash = (): ProfileId | null => {
  if (typeof window === 'undefined') return null;
  const raw = decodeURIComponent(window.location.hash.replace(/^#\/?/, '')).toLowerCase();
  return parseProfile(raw);
};
