import { useEffect, useState } from 'react';

export function loadStored<T>(key: string, fallback: T, validate?: (value: unknown) => value is T): T {
  try {
    const value = localStorage.getItem(key);
    if (!value) return fallback;
    const parsed: unknown = JSON.parse(value);
    return validate ? (validate(parsed) ? parsed : fallback) : parsed as T;
  } catch {
    return fallback;
  }
}

export function usePersistentState<T>(key: string, fallback: T, validate?: (value: unknown) => value is T) {
  const [value, setValue] = useState<T>(() => loadStored(key, fallback, validate));
  useEffect(() => {
    try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* Storage can be unavailable in private contexts. */ }
  }, [key, value]);
  return [value, setValue] as const;
}

export const makeId = () => typeof crypto !== 'undefined' && 'randomUUID' in crypto
  ? crypto.randomUUID()
  : `${Date.now()}-${Math.random().toString(36).slice(2)}`;
