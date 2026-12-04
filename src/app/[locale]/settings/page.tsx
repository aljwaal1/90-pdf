import { getTranslations, setRequestLocale } from 'next-intl/server';
import { type Locale } from '@/lib/i18n/config';
import { Header } from '@/components/layout/Header';
import { WorkspaceSettings } from '@/components/common/WorkspaceSettings';

export default async function SettingsPage({ params }: { params: Promise<{ locale: Locale }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations('workspace.navigation');
  return (
    <>
      <Header locale={locale} showSearch={false} />
      <main id="main-content" tabIndex={-1} className="mx-auto max-w-2xl space-y-4 px-4 pb-8 pt-[calc(var(--app-safe-top)+5rem)] sm:px-6 sm:pt-[calc(var(--app-safe-top)+6rem)]">
        <h1 className="text-2xl font-bold">{t('settings')}</h1>
        <WorkspaceSettings locale={locale} />
      </main>
    </>
  );
}
