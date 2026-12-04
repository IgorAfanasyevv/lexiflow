import { useCallback, useEffect, useRef, useState, type Dispatch, type SetStateAction } from 'react';

type Initial<T> = T | (() => T);

/**
 * Состояние, синхронизированное с localStorage.
 * - читает значение при первом рендере (с валидацией через deserialize);
 * - сохраняет при каждом изменении;
 * - синхронизируется между вкладками браузера через событие `storage`.
 */
export function useLocalStorage<T>(
  key: string,
  initialValue: Initial<T>,
  deserialize?: (raw: unknown) => T | null,
): [T, Dispatch<SetStateAction<T>>, () => void] {
  const initialRef = useRef(initialValue);
  const deserializeRef = useRef(deserialize);

  const getInitial = useCallback((): T => {
    const init = initialRef.current;
    return typeof init === 'function' ? (init as () => T)() : init;
  }, []);

  const readValue = useCallback((): T => {
    if (typeof window === 'undefined') return getInitial();
    try {
      const raw = window.localStorage.getItem(key);
      if (raw === null) return getInitial();
      const parsed: unknown = JSON.parse(raw);
      const parse = deserializeRef.current;
      if (parse) return parse(parsed) ?? getInitial();
      return parsed as T;
    } catch {
      return getInitial();
    }
  }, [key, getInitial]);

  const [value, setValue] = useState<T>(readValue);

  useEffect(() => {
    try {
      window.localStorage.setItem(key, JSON.stringify(value));
    } catch {
      /* квота превышена или хранилище недоступно — работаем в памяти */
    }
  }, [key, value]);

  useEffect(() => {
    const onStorage = (event: StorageEvent): void => {
      if (event.key === key) setValue(readValue());
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, [key, readValue]);

  const reset = useCallback(() => setValue(getInitial()), [getInitial]);

  return [value, setValue, reset];
}
