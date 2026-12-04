'use client';

import { useCallback, useEffect, useState, useSyncExternalStore } from 'react';

const key = 'pdfcraft-favorite-tools';
const empty: string[] = [];
let previousRaw: string | null = null;
let snapshot = empty;
let volatileStorage = false;
const subscribers = new Set<() => void>();

function getSnapshot() {
  try {
    const raw = window.localStorage.getItem(key);
    if (!volatileStorage && raw !== previousRaw) {
      previousRaw = raw;
      let parsed: unknown;
      try { parsed = JSON.parse(raw ?? 'null'); } catch { parsed = null; }
      snapshot = Array.isArray(parsed)
        ? [...new Set(parsed.filter((value): value is string => typeof value === 'string'))]
        : empty;
    }
  } catch {
    // The in-memory state still works when storage is restricted.
  }
  return snapshot;
}

function notify() {
  subscribers.forEach(callback => callback());
}

function subscribe(callback: () => void) {
  subscribers.add(callback);
  const onStorage = (event: StorageEvent) => {
    if (event.key === key || event.key === null) {
      volatileStorage = false;
      notify();
    }
  };
  window.addEventListener('storage', onStorage);
  return () => {
    subscribers.delete(callback);
    window.removeEventListener('storage', onStorage);
  };
}

function update(transform: (favorites: string[]) => string[]) {
  const before = getSnapshot();
  const after = transform(before);
  if (before === after) return;
  snapshot = after;
  try {
    previousRaw = JSON.stringify(after);
    window.localStorage.setItem(key, previousRaw);
    volatileStorage = false;
  } catch {
    volatileStorage = true;
  }
  notify();
}

/** One store, shared by every favorite button and the favorites list. */
export function useFavorites() {
  const favorites = useSyncExternalStore(subscribe, getSnapshot, () => empty);
  const [isLoaded, setIsLoaded] = useState(false);
  useEffect(() => setIsLoaded(true), []);

  const isFavorite = useCallback((toolId: string) => favorites.includes(toolId), [favorites]);
  const toggleFavorite = useCallback((toolId: string) => update(current => current.includes(toolId)
    ? current.filter(id => id !== toolId)
    : [...current, toolId]), []);
  const addFavorite = useCallback((toolId: string) => update(current => current.includes(toolId) ? current : [...current, toolId]), []);
  const removeFavorite = useCallback((toolId: string) => update(current => current.filter(id => id !== toolId)), []);
  const clearFavorites = useCallback(() => update(() => empty), []);
  return { favorites, isLoaded, isFavorite, toggleFavorite, addFavorite, removeFavorite, clearFavorites, favoritesCount: favorites.length };
}

export default useFavorites;
