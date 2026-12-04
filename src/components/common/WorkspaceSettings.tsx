'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { getLocalizedPath, localeConfig, locales, type Locale } from '@/lib/i18n/config';
import { UpdateCheckButton } from './UpdateCheckButton';
import { saveLanguagePreference } from '@/components/layout/LanguageSelector';
import { useAppearance, type ThemePreference } from '@/components/ui/ThemeToggle';

export function WorkspaceSettings({ locale }: { locale: Locale }) {
  const t = useTranslations('workspace');
  const common = useTranslations('common.navigation');
  const router = useRouter();
  const { preference, setAppearance } = useAppearance();
  const section = 'space-y-2 rounded-xl border border-[hsl(var(--color-border))] bg-[hsl(var(--color-card))] p-4';
  const select = 'block min-h-12 w-full rounded-lg border border-[hsl(var(--color-border))] bg-[hsl(var(--color-background))] px-3 text-base';
  return (
    <div className="space-y-3">
      <section className={section}>
        <label htmlFor="settings-language" className="text-sm font-bold">{t('language')}</label>
        <select id="settings-language" className={select} value={locale} onChange={(event) => {
          const value = event.target.value as Locale;
          if (!locales.includes(value) || value === locale) return;
          saveLanguagePreference(value);
          router.push(getLocalizedPath('/settings', value));
        }}>
          {locales.map(code => <option value={code} key={code} lang={code}>{localeConfig[code].nativeName}</option>)}
        </select>
      </section>
      <section className={section}>
        <label htmlFor="settings-appearance" className="text-sm font-bold">{t('appearance')}</label>
        <select id="settings-appearance" className={select} disabled={preference === null} value={preference ?? 'system'}
          onChange={event => setAppearance(event.target.value as ThemePreference)}>
          {(['system', 'light', 'dark'] as const).map(mode => <option key={mode} value={mode}>{t(`theme.${mode}`)}</option>)}
        </select>
      </section>
      <section className={section} aria-label={t('navigation.more')}>
        <UpdateCheckButton manualOnly className="min-h-11" />
        <div className="grid gap-1 sm:grid-cols-2">
          {(['workflow', 'privacy', 'faq', 'about', 'contact'] as const).map(page => (
            <Link key={page} className="flex min-h-11 items-center rounded-lg px-2 text-sm font-semibold hover:bg-[hsl(var(--color-muted))]"
              href={`/${locale}/${page}`}>{common(page)}</Link>
          ))}
        </div>
      </section>
    </div>
  );
}
