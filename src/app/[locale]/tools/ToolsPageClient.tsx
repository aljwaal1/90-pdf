'use client';

import { useState, useMemo, useCallback, useEffect } from 'react';
import { useTranslations } from 'next-intl';
import { useSearchParams } from 'next/navigation';
import { Search, X } from 'lucide-react';
import { Header } from '@/components/layout/Header';
import { ToolGrid } from '@/components/tools/ToolGrid';
import { Button } from '@/components/ui/Button';
import { getAllTools, getToolsByCategory, getToolById } from '@/config/tools';
import { toolMatchesQuery } from '@/lib/utils/search';
import { type Locale } from '@/lib/i18n/config';
import { type ToolCategory } from '@/types/tool';
import { useFavorites } from '@/hooks/useFavorites';

type CategoryFilter = ToolCategory | 'all' | 'favorites';

interface ToolsPageClientProps {
  locale: Locale;
  localizedToolContent?: Record<string, { title: string; description: string }>;
}

export default function ToolsPageClient({ locale, localizedToolContent }: ToolsPageClientProps) {
  const t = useTranslations();
  const searchParams = useSearchParams();
  const allTools = getAllTools();
  const { favorites, isLoaded: favoritesLoaded, favoritesCount } = useFavorites();

  // Read initial values from URL search params (client-side)
  const allowedCategories: CategoryFilter[] = ['all', 'favorites', 'edit-annotate', 'convert-to-pdf', 'convert-from-pdf', 'organize-manage', 'optimize-repair', 'secure-pdf'];
  const rawCategory = searchParams.get('category') || 'all';
  const initialCategory: CategoryFilter = allowedCategories.includes(rawCategory as CategoryFilter) ? rawCategory as CategoryFilter : 'all';
  const initialQuery = searchParams.get('q') || '';

  const [searchQuery, setSearchQuery] = useState(initialQuery);
  const [selectedCategory, setSelectedCategory] = useState<CategoryFilter>(
    initialCategory
  );

  // Sync state with URL params when they change
  useEffect(() => {
    const category = searchParams.get('category') || 'all';
    const query = searchParams.get('q') || '';
    setSelectedCategory(allowedCategories.includes(category as CategoryFilter) ? category as CategoryFilter : 'all');
    setSearchQuery(query);
  }, [searchParams]);

  // Filter tools based on search and category
  const filteredTools = useMemo(() => {
    let tools = allTools;

    // Filter by category
    if (selectedCategory === 'favorites') {
      // Filter to only show favorite tools
      tools = favorites
        .map(id => getToolById(id))
        .filter((tool): tool is NonNullable<typeof tool> => tool !== undefined);
    } else if (selectedCategory !== 'all') {
      tools = getToolsByCategory(selectedCategory as ToolCategory);
    }

    // Filter by search query (supports current language search)
    if (searchQuery.trim()) {
      tools = tools.filter(tool =>
        toolMatchesQuery(tool, searchQuery, localizedToolContent?.[tool.id])
      );
    }

    return tools;
  }, [allTools, selectedCategory, searchQuery, favorites, localizedToolContent]);

  // Category options
  const categories: { value: CategoryFilter; label: string }[] = [
    { value: 'all', label: t('toolsPage.allTools') },
    {
      value: 'favorites',
      label: t('tools.favorite.title'),
    },
    { value: 'edit-annotate', label: t('home.categories.editAnnotate') },
    { value: 'convert-to-pdf', label: t('home.categories.convertToPdf') },
    { value: 'convert-from-pdf', label: t('home.categories.convertFromPdf') },
    { value: 'organize-manage', label: t('home.categories.organizeManage') },
    { value: 'optimize-repair', label: t('home.categories.optimizeRepair') },
    { value: 'secure-pdf', label: t('home.categories.securePdf') },
  ];

  const handleClearSearch = useCallback(() => {
    setSearchQuery('');
  }, []);

  const handleClearFilters = useCallback(() => {
    setSearchQuery('');
    setSelectedCategory('all');
  }, []);

  const filtered = Boolean(searchQuery.trim()) || selectedCategory !== 'all';
  return (
    <div className="min-h-[100dvh] bg-[hsl(var(--color-background))]">
      <Header locale={locale} showSearch={false} />
      <main id="main-content" tabIndex={-1}
        className="mx-auto max-w-6xl space-y-4 px-4 pb-8 pt-[calc(var(--app-safe-top)+4.8rem)] sm:px-6 sm:pt-[calc(var(--app-safe-top)+6rem)]">
        <header><h1 className="text-xl font-bold sm:text-2xl">{t('toolsPage.title')}</h1></header>
        <div className="grid gap-2 sm:grid-cols-[minmax(0,1fr)_minmax(12rem,auto)_auto]">
          <div className="flex items-center gap-2 rounded-xl border border-[hsl(var(--color-border))] bg-[hsl(var(--color-card))] px-3 focus-within:ring-2 focus-within:ring-[hsl(var(--color-ring))]">
            <Search size={20} aria-hidden="true" className="shrink-0 text-[hsl(var(--color-muted-foreground))]" />
            <input id="workspace-search" type="search" dir="auto" autoComplete="off" value={searchQuery}
              onChange={event => setSearchQuery(event.target.value)} onKeyDown={event => { if (event.key === 'Escape') handleClearSearch(); }}
              placeholder={t('tools.search.placeholder')} aria-label={t('workspace.searchLabel')}
              className="min-h-12 min-w-0 flex-1 bg-transparent text-base outline-none [&::-webkit-search-cancel-button]:hidden" />
            {searchQuery && <button type="button" className="grid size-11 shrink-0 place-items-center" onClick={handleClearSearch}
              aria-label={t('workspace.clearSearch')}><X size={18} aria-hidden="true" /></button>}
          </div>
          <select aria-label={t('toolsPage.filters')} value={selectedCategory}
            onChange={event => setSelectedCategory(event.target.value as CategoryFilter)}
            className="min-h-12 rounded-xl border border-[hsl(var(--color-border))] bg-[hsl(var(--color-card))] px-3 text-base">
            {categories.map(({ value, label }) => <option key={value} value={value}>{label}{value === 'favorites' && favoritesLoaded ? ` (${favoritesCount})` : ''}</option>)}
          </select>
          {filtered && <Button variant="ghost" onClick={handleClearFilters} className="min-h-12">{t('toolsPage.clearAll')}</Button>}
        </div>
        <p aria-live="polite" className="text-sm text-[hsl(var(--color-muted-foreground))]">
          {selectedCategory === 'favorites'
            ? `${filteredTools.length} ${t('tools.favorite.title')}`
            : filtered ? t('toolsPage.showingFiltered', { filtered: filteredTools.length, total: allTools.length })
              : t('toolsPage.showingAll', { count: allTools.length })}
        </p>
        {filteredTools.length > 0 ? (
          <ToolGrid tools={filteredTools} locale={locale} localizedToolContent={localizedToolContent} showCategoryHeaders={!filtered} />
        ) : (
          <section aria-label={t('toolsPage.noToolsFound')} className="rounded-xl border border-dashed border-[hsl(var(--color-border))] p-5 text-center">
            <h2 className="font-bold">{selectedCategory === 'favorites' ? t('tools.favorite.empty') : t('toolsPage.noToolsFound')}</h2>
            <p className="my-2 text-sm text-[hsl(var(--color-muted-foreground))]">
              {selectedCategory === 'favorites' ? t('tools.favorite.hint') : t('workspace.noSearchResults')}
            </p>
            <Button variant="outline" onClick={handleClearFilters} className="min-h-12">{t('toolsPage.clearFilters')}</Button>
          </section>
        )}
      </main>
    </div>
  );
}
