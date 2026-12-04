'use client';
import { useEffect } from 'react';

/** The static localized wrapper supplies SSR attributes. Also mirror them
 * onto the document for native WebView chrome, focus and portal content. */
export function DocumentLocale({ locale, direction }: { locale: string; direction: 'rtl' | 'ltr' }) {
  useEffect(() => {
    document.documentElement.lang = locale;
    document.documentElement.dir = direction;
  }, [locale, direction]);
  return null;
}
