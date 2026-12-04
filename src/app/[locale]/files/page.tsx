import { getTranslations, setRequestLocale } from 'next-intl/server';
import { type Locale } from '@/lib/i18n/config';
import { Header } from '@/components/layout/Header';
import { OpenStudioActions } from '@/components/common/OpenStudioActions';
import { RecentHistory } from '@/components/common/RecentHistory';

export default async function FilesPage({ params }: { params: Promise<{ locale: Locale }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations('workspace');
  return (
    <>
      <Header locale={locale} showSearch={false} />
      <main id="main-content" tabIndex={-1} className="mx-auto max-w-2xl space-y-5 px-4 pb-8 pt-[calc(var(--app-safe-top)+5rem)] sm:px-6 sm:pt-[calc(var(--app-safe-top)+6rem)]">
        <section aria-labelledby="files-title" className="space-y-3">
          <h1 id="files-title" className="text-2xl font-bold">{t('navigation.files')}</h1>
          <p className="text-sm text-[hsl(var(--color-muted-foreground))]">{t('filesDescription')}</p>
          <OpenStudioActions locale={locale} allowCreate={false} />
        </section>
        <section aria-labelledby="history-title" className="space-y-2">
          <h2 id="history-title" className="text-lg font-bold">{t('recents')}</h2>
          <RecentHistory locale={locale} />
        </section>
      </main>
    </>
  );
}
