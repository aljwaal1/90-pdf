import type { Viewport } from 'next';
import { NextIntlClientProvider } from 'next-intl';
import { getMessages, getTranslations, setRequestLocale } from 'next-intl/server';
import { notFound } from 'next/navigation';
import { localeConfig, type Locale, locales } from '@/lib/i18n/config';
import { fontVariables } from '@/lib/fonts';
import { DocumentLocale } from '@/components/common/DocumentLocale';
import { SkipLink } from '@/components/common/SkipLink';
import { WorkspaceNavigation } from '@/components/layout/WorkspaceNavigation';
import '@/app/globals.css';

export function generateStaticParams() {
  return locales.map((locale) => ({ locale }));
}

/**
 * Viewport configuration for performance
 * Requirements: 8.1 - Lighthouse performance score 90+
 */
export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  maximumScale: 5,
  viewportFit: 'cover',
  themeColor: [
    { media: '(prefers-color-scheme: light)', color: '#ffffff' },
    { media: '(prefers-color-scheme: dark)', color: '#0f172a' },
  ],
};

export default async function LocaleLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;

  // Validate locale
  if (!locales.includes(locale as Locale)) {
    notFound();
  }

  // Enable static rendering
  setRequestLocale(locale);

  // Get messages for the locale
  const [messages, t] = await Promise.all([getMessages(), getTranslations('workspace')]);

  // Get direction for the locale
  const direction = localeConfig[locale as Locale]?.direction || 'ltr';

  return (
    <NextIntlClientProvider locale={locale} messages={messages}>
      <DocumentLocale locale={locale} direction={direction} />
      <div lang={locale} dir={direction} className={`${fontVariables} pdf-workspace-root min-h-screen bg-background text-foreground antialiased font-sans`}>
        <SkipLink targetId="main-content">{t('skipToContent')}</SkipLink>
        {children}
        <WorkspaceNavigation locale={locale as Locale} />
      </div>
    </NextIntlClientProvider>
  );
}
