'use client';
import React from 'react';
import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { Tool, ToolCategory } from '@/types/tool';
import { Card } from '@/components/ui/Card';

import { getToolIcon } from '@/config/icons';
import { FavoriteButton } from '@/components/ui/FavoriteButton';

export interface ToolCardProps {
  /** Tool data to display */
  tool: Tool;
  /** Current locale for URL generation */
  locale: string;
  /** Optional additional CSS classes */
  className?: string;
  /** Localized content */
  localizedContent?: { title: string; description: string };
}

const categoryTranslationKeys: Record<ToolCategory, string> = {
  'edit-annotate': 'editAnnotate',
  'convert-to-pdf': 'convertToPdf',
  'convert-from-pdf': 'convertFromPdf',
  'organize-manage': 'organizeManage',
  'optimize-repair': 'optimizeRepair',
  'secure-pdf': 'securePdf',
};

/**
 * ToolCard component displays a single PDF tool with icon, name, and description.
 * Includes hover effects and links to the tool page.
 */
export function ToolCard({ tool, locale, className = '', localizedContent }: ToolCardProps) {
  const t = useTranslations();
  const toolUrl = `/${locale}/tools/${tool.slug}`;

  // Get a human-readable name from the tool ID
  // Use localized title if available, otherwise fallback to formatting the ID
  const toolName = localizedContent?.title || tool.id
    .split('-')
    .map(word => word.charAt(0).toUpperCase() + word.slice(1))
    .join(' ');

  // Generate a description from features
  // Use localized description (metaDescription) if available
  const description = localizedContent?.description || tool.features
    .slice(0, 3)
    .map(f => f.replace(/-/g, ' '))
    .join(', ');

  const IconComponent = getToolIcon(tool.icon);

  const categoryName = t(`home.categories.${categoryTranslationKeys[tool.category]}`);

  return (
    <div className={`relative group ${className}`} data-testid="tool-card">
      <Card className="relative min-h-24 border-[hsl(var(--color-border))] p-3 sm:p-4" data-testid="tool-card-container">
        <Link href={toolUrl} aria-label={toolName}
          className="absolute inset-0 z-0 rounded-[var(--radius-lg)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[hsl(var(--color-ring))]" />
        <div className="pointer-events-none relative grid grid-cols-[2.4rem_minmax(0,1fr)_2.75rem] items-start gap-2">
          <div className="grid size-9 place-items-center rounded-lg bg-[hsl(var(--color-primary)/0.12)] text-[hsl(var(--color-primary))]"
            data-testid="tool-card-icon" aria-hidden="true">
            <IconComponent className="size-5" data-icon={tool.icon} />
          </div>
          <div className="min-w-0">
            <h3 className="mb-1 text-[0.975rem] font-bold leading-snug [overflow-wrap:anywhere]" data-testid="tool-card-name">
              {toolName}
            </h3>
            <p className="line-clamp-2 text-sm leading-normal text-[hsl(var(--color-muted-foreground))]" data-testid="tool-card-description">
              {description}
            </p>
            <p className="mt-1 text-xs text-[hsl(var(--color-muted-foreground))]">{categoryName}</p>
          </div>
          <div className="pointer-events-auto relative z-10">
            <FavoriteButton toolId={tool.id} size="lg" />
          </div>
        </div>
      </Card>
    </div>
  );
}

export default ToolCard;
