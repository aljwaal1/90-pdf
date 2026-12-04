'use client';

import { useEffect, useState } from 'react';
import { useTranslations } from 'next-intl';
import { Sun, Moon } from 'lucide-react';

export type ThemePreference = 'system' | 'light' | 'dark';
const themeEvent = 'pdfcraft-theme-change';

function getThemePreference(): ThemePreference {
  try {
    const value = window.localStorage.getItem('theme');
    if (value === 'light' || value === 'dark') return value;
  } catch { /* use appearance defaults */ }
  return 'system';
}

export function useAppearance() {
  const [preference, setPreference] = useState<ThemePreference | null>(null);
  const [dark, setDark] = useState(false);
  useEffect(() => {
    const appearance = typeof window.matchMedia === 'function' ? window.matchMedia('(prefers-color-scheme: dark)') : undefined;
    function apply(value: ThemePreference) {
      const current = value === 'dark' || (value === 'system' && Boolean(appearance?.matches));
      document.documentElement.classList.toggle('dark', current);
      setPreference(value);
      setDark(current);
    }
    const refresh = () => apply(getThemePreference());
    const changed = (event: Event) => apply((event as CustomEvent<ThemePreference>).detail);
    const osChanged = () => apply(getThemePreference());
    refresh();
    window.addEventListener(themeEvent, changed);
    window.addEventListener('storage', refresh);
    appearance?.addEventListener?.('change', osChanged);
    return () => {
      window.removeEventListener(themeEvent, changed);
      window.removeEventListener('storage', refresh);
      appearance?.removeEventListener?.('change', osChanged);
    };
  }, []);
  const setAppearance = (value: ThemePreference) => {
    try {
      if (value === 'system') window.localStorage.removeItem('theme');
      else window.localStorage.setItem('theme', value);
    } catch { /* apply in the current window */ }
    window.dispatchEvent(new CustomEvent(themeEvent, { detail: value }));
  };
  return { preference, dark, setAppearance };
}

export function ThemeToggle() {
  const t = useTranslations('workspace');
  const { preference, dark, setAppearance } = useAppearance();
  if (!preference) return <div className="size-11" aria-hidden="true" />;
  const label = dark ? t('switchLight') : t('switchDark');
  return (
    <button type="button" onClick={() => setAppearance(dark ? 'light' : 'dark')}
      className="grid size-11 place-items-center rounded-lg text-[hsl(var(--color-muted-foreground))] hover:bg-[hsl(var(--color-muted))] hover:text-[hsl(var(--color-foreground))]"
      aria-label={label} title={label}>
      {dark ? <Sun size={20} aria-hidden="true" /> : <Moon size={20} aria-hidden="true" />}
    </button>
  );
}
