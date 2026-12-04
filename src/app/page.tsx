'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { getLanguagePreference } from '@/components/layout/LanguageSelector';
import { locales, defaultLocale } from '@/lib/i18n/config';

// Root page handles client-side redirection based on browser language
export default function RootPage() {
  const router = useRouter();

  useEffect(() => {
    try {
      const saved = getLanguagePreference();
      if (saved) { router.replace('/' + saved); return; }

      // Get browser language
      const browserLang = navigator.language;
      const primaryLang = browserLang.split('-')[0];

      // Check if the language is supported
      if ((locales as readonly string[]).includes(primaryLang)) {
        router.replace(`/${primaryLang}`);
      } else {
        router.replace(`/${defaultLocale}`);
      }
    } catch (error) {
      // Fallback to default locale if anything goes wrong
      router.replace(`/${defaultLocale}`);
    }
  }, [router]);

  return (
    <main className="grid min-h-[100dvh] place-content-center gap-2 px-4 text-center">
      <h1 className="text-xl font-bold">90 PDF</h1>
      <p className="text-sm text-[hsl(var(--color-muted-foreground))]" role="status">Loading… <span lang="ar">جارٍ التحميل…</span></p>
      <noscript><a href="/en/">English</a> · <a href="/ar/" lang="ar">العربية</a></noscript>
    </main>
  );
}
