'use client';

import { useTranslations } from 'next-intl';
import { Header } from '@/components/layout/Header';
import { ToolGrid } from '@/components/tools/ToolGrid';
import { getToolsByCategory } from '@/config/tools';
import { type Locale } from '@/lib/i18n/config';
import { type ToolCategory } from '@/types/tool';
import Link from 'next/link';
import { Home, ChevronRight } from 'lucide-react';

interface CategoryPageClientProps {
    locale: Locale;
    category: ToolCategory;
    localizedToolContent?: Record<string, { title: string; description: string }>;
}

export default function CategoryPageClient({ locale, category, localizedToolContent }: CategoryPageClientProps) {
    const t = useTranslations();
    const tools = getToolsByCategory(category);

    // Map categories to translation keys (matching ToolsPage structure)
    const categoryTranslationKeys: Record<ToolCategory, string> = {
        'edit-annotate': 'editAnnotate',
        'convert-to-pdf': 'convertToPdf',
        'convert-from-pdf': 'convertFromPdf',
        'organize-manage': 'organizeManage',
        'optimize-repair': 'optimizeRepair',
        'secure-pdf': 'securePdf',
    };

    const categoryName = t(`home.categories.${categoryTranslationKeys[category]}`);

    return (
        <div className="min-h-screen flex flex-col bg-[hsl(var(--color-background))]">
            <Header locale={locale} />

            <main id="main-content" tabIndex={-1} className="flex-1">
                <div className="mx-auto max-w-6xl px-4 pb-8 pt-[calc(var(--app-safe-top)+4.8rem)] sm:px-6 sm:pt-[calc(var(--app-safe-top)+6rem)]">
                    {/* Breadcrumb Navigation */}
                    <nav aria-label={t('workspace.navigation.label')} className="mb-4 flex items-center text-sm text-[hsl(var(--color-muted-foreground))] animate-in fade-in slide-in-from-top-4 duration-500 delay-100">
                        <Link
                            href={`/${locale}`}
                            className="flex size-11 shrink-0 items-center justify-center hover:text-[hsl(var(--color-primary))] transition-colors"
                            aria-label={t('common.navigation.home')}
                        >
                            <Home className="w-4 h-4" aria-hidden="true" />
                        </Link>
                        <ChevronRight aria-hidden="true" className="size-4 shrink-0 text-[hsl(var(--color-muted-foreground))] rtl:rotate-180" />
                        <Link
                            href={`/${locale}/tools`}
                            className="flex min-h-11 shrink-0 items-center px-1 hover:text-[hsl(var(--color-primary))]"
                        >
                            {t('common.navigation.tools')}
                        </Link>
                        <ChevronRight aria-hidden="true" className="size-4 shrink-0 text-[hsl(var(--color-muted-foreground))] rtl:rotate-180" />
                        <span className="font-medium text-[hsl(var(--color-foreground))] min-w-0 [overflow-wrap:anywhere]" aria-current="page">
                            {categoryName}
                        </span>
                    </nav>

                    {/* Page Header */}
                    <section className="relative mb-4">
                        <h1 className="text-xl sm:text-2xl font-bold text-[hsl(var(--color-foreground))] mb-2">
                            {categoryName}
                        </h1>
                        <p className="text-base text-[hsl(var(--color-muted-foreground))]">
                            {t(`home.categoriesDescription.${categoryTranslationKeys[category]}`)}
                        </p>
                    </section>

                    {/* Tools Grid */}
                    <ToolGrid
                        tools={tools}
                        locale={locale}
                        localizedToolContent={localizedToolContent}
                    />
                </div>
            </main>

        </div>
    );
}
