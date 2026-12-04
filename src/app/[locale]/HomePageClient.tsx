'use client';

import { useMemo, useState } from 'react';
import { useTranslations } from 'next-intl';
import Link from 'next/link';
import { ArrowDownToLine, ArrowUpFromLine, ChevronRight, Edit3, Files, Layers3, Search, ShieldCheck, Star, Wrench, X } from 'lucide-react';
import { Header } from '@/components/layout/Header';
import { OpenStudioActions } from '@/components/common/OpenStudioActions';
import { RecentHistory } from '@/components/common/RecentHistory';
import { FavoriteButton } from '@/components/ui/FavoriteButton';
import { getAllTools, getPopularTools } from '@/config/tools';
import { useFavorites } from '@/hooks/useFavorites';
import { searchTools } from '@/lib/utils/search';
import { type Locale } from '@/lib/i18n/config';
import { type Tool, type ToolCategory } from '@/types/tool';

interface Props {
  locale: Locale;
  localizedToolContent?: Record<string, { title: string; description: string }>;
}

const categories = [
  ['organize-manage', 'organizeManage', Files],
  ['edit-annotate', 'editAnnotate', Edit3],
  ['convert-to-pdf', 'convertToPdf', ArrowDownToLine],
  ['convert-from-pdf', 'convertFromPdf', ArrowUpFromLine],
  ['optimize-repair', 'optimizeRepair', Wrench],
  ['secure-pdf', 'securePdf', ShieldCheck],
] as const satisfies readonly [ToolCategory, string, typeof Files][];

const card = 'rounded-xl border border-[hsl(var(--color-border))] bg-[hsl(var(--color-card))]';

export default function HomePageClient({ locale, localizedToolContent }: Props) {
  const t = useTranslations('workspace');
  const categoriesT = useTranslations('home.categories');
  const [query, setQuery] = useState('');
  const trimmedQuery = query.trim();
  const matches = useMemo(() => searchTools(trimmedQuery, localizedToolContent).slice(0, 10), [trimmedQuery, localizedToolContent]);
  const { favorites, isLoaded } = useFavorites();
  const favoriteTools = getAllTools().filter(tool => favorites.includes(tool.id));
  const popular = getPopularTools().slice(0, 6);

  function toolList(tools: Tool[]) {
    return (
      <ul className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
        {tools.map(tool => (
          <li key={tool.id} className={`${card} flex min-w-0 items-center gap-1 pe-1`}>
            <Link href={`/${locale}/tools/${tool.slug}`} className="flex min-h-12 min-w-0 flex-1 items-center px-3 py-2 text-sm font-semibold [overflow-wrap:anywhere]">
              {localizedToolContent?.[tool.id]?.title || tool.id.replace(/-/g, ' ')}
            </Link>
            <FavoriteButton toolId={tool.id} size="lg" className="shrink-0" />
          </li>
        ))}
      </ul>
    );
  }

  return (
    <div className="min-h-[100dvh] bg-[hsl(var(--color-background))]">
      <Header locale={locale} showSearch={false} />
      <main id="main-content" tabIndex={-1} className="mx-auto max-w-5xl space-y-6 px-4 pb-7 pt-[calc(var(--app-safe-top)+4.8rem)] sm:px-6 sm:pt-[calc(var(--app-safe-top)+6rem)]">
        <section aria-labelledby="workspace-title" className={`${card} space-y-4 p-4 sm:p-5`}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="min-w-0">
              <h1 id="workspace-title" className="text-xl font-bold sm:text-2xl">{t('title')}</h1>
              <p className="mt-1 text-sm text-[hsl(var(--color-muted-foreground))]">{t('subtitle')}</p>
            </div>
            <Link href={`/${locale}/studio`} className="flex min-h-11 items-center gap-2 rounded-lg px-2 text-sm font-bold text-[hsl(var(--color-primary))]">
              <Layers3 size={18} aria-hidden="true" />
              {t('openStudio')}
            </Link>
          </div>
          <OpenStudioActions locale={locale} />
        </section>

        <section aria-label={t('searchLabel')}>
          <div className={`${card} flex items-center gap-2 px-3 focus-within:ring-2 focus-within:ring-[hsl(var(--color-ring))]`}>
            <Search size={20} aria-hidden="true" className="shrink-0 text-[hsl(var(--color-muted-foreground))]" />
            <input id="workspace-search" type="search" autoComplete="off" dir="auto"
              aria-label={t('searchLabel')} placeholder={t('searchPlaceholder')} value={query}
              onChange={event => setQuery(event.target.value)} onKeyDown={event => { if (event.key === 'Escape') setQuery(''); }}
              className="min-h-12 min-w-0 flex-1 bg-transparent text-base outline-none [&::-webkit-search-cancel-button]:hidden" />
            {query && <button type="button" className="grid min-h-11 min-w-11 place-items-center" aria-label={t('clearSearch')}
              onClick={() => setQuery('')}><X size={18} aria-hidden="true" /></button>}
          </div>
          {trimmedQuery && (
            <div className="mt-3" aria-live="polite">
              {matches.length > 0 ? toolList(matches.map(result => result.tool))
                : <p className="p-3 text-sm text-[hsl(var(--color-muted-foreground))]">{t('noSearchResults')}</p>}
            </div>
          )}
        </section>

        {!trimmedQuery && <>
          <section aria-labelledby="categories-heading">
            <h2 id="categories-heading" className="mb-2 text-lg font-bold">{t('categories')}</h2>
            <ul className="grid grid-cols-2 gap-2 sm:grid-cols-3">
              {categories.map(([category, translation, Icon]) => (
                <li key={category}>
                  <Link href={`/${locale}/tools/category/${category}`}
                    className={`${card} flex h-full min-h-14 items-center gap-2 p-2.5 text-sm font-semibold [overflow-wrap:anywhere] hover:border-[hsl(var(--color-primary))]`}>
                    <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-[hsl(var(--color-primary)/0.12)] text-[hsl(var(--color-primary))]">
                      <Icon size={17} aria-hidden="true" />
                    </span>
                    <span>{categoriesT(translation)}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </section>

          <section aria-labelledby="popular-heading">
            <div className="flex items-center justify-between gap-1">
              <h2 id="popular-heading" className="text-lg font-bold">{t('popular')}</h2>
              <Link href={`/${locale}/tools`} className="flex min-h-11 items-center gap-1 text-sm font-semibold text-[hsl(var(--color-primary))]">
                {t('allTools')}<ChevronRight size={16} aria-hidden="true" className="rtl:rotate-180" />
              </Link>
            </div>
            {toolList(popular)}
          </section>

          <section aria-labelledby="favorites-heading">
            <h2 id="favorites-heading" className="mb-2 flex items-center gap-2 text-lg font-bold">
              <Star size={18} aria-hidden="true" className="text-[hsl(var(--color-primary))]" />{t('favorites')}
            </h2>
            {favoriteTools.length ? toolList(favoriteTools) : (
              isLoaded && <p className="text-sm text-[hsl(var(--color-muted-foreground))]">{t('noFavorites')}</p>
            )}
          </section>

          <section aria-labelledby="recents-heading">
            <div className="flex items-center justify-between">
              <h2 id="recents-heading" className="text-lg font-bold">{t('recents')}</h2>
              <Link href={`/${locale}/files`} className="flex min-h-11 items-center gap-1 text-sm font-semibold text-[hsl(var(--color-primary))]">
                {t('navigation.files')}<ChevronRight size={16} aria-hidden="true" className="rtl:rotate-180" />
              </Link>
            </div>
            <RecentHistory locale={locale} limit={3} />
          </section>
        </>}
      </main>
    </div>
  );
}
