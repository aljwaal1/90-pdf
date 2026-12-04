'use client';

import { useState } from 'react';
import { useTranslations } from 'next-intl';
import { FileText, Trash2 } from 'lucide-react';
import type { Locale } from '@/lib/i18n/config';
import { useRecentFiles } from '@/lib/hooks/useRecentFiles';
import { formatFileSize } from '@/lib/storage/recent-files';

export function RecentHistory({ locale, limit }: { locale: Locale; limit?: number }) {
  const t = useTranslations('workspace');
  const { recentFiles, removeFile, clearAll, isLoading } = useRecentFiles();
  const [confirmClear, setConfirmClear] = useState(false);
  if (isLoading) return <p role="status" className="text-sm">{t('loading')}</p>;
  if (!recentFiles.length) return <p className="text-sm text-[hsl(var(--color-muted-foreground))]">{t('noRecent')}</p>;
  const formatDate = new Intl.DateTimeFormat(locale, { dateStyle: 'medium' });
  return (
    <div>
      <ul className="divide-y divide-[hsl(var(--color-border))] overflow-hidden rounded-xl border border-[hsl(var(--color-border))]">
        {recentFiles.slice(0, limit).map(file => (
          <li key={file.id} className="flex min-w-0 items-center gap-2 px-3 py-2">
            <FileText size={18} aria-hidden="true" className="shrink-0 text-[hsl(var(--color-primary))]" />
            <div className="min-w-0 flex-1">
              <p className="break-all text-sm font-semibold"><bdi>{file.name}</bdi></p>
              <p className="text-xs text-[hsl(var(--color-muted-foreground))]">
                <bdi>{formatFileSize(file.size)}</bdi>
                {Number.isFinite(Date.parse(file.processedAt)) && <> · <time dateTime={file.processedAt}>{formatDate.format(new Date(file.processedAt))}</time></>}
              </p>
            </div>
            {limit === undefined && <button type="button" onClick={() => removeFile(file.id)}
              className="grid size-11 shrink-0 place-items-center rounded-lg hover:bg-[hsl(var(--color-muted))]"
              aria-label={t('removeRecent', { name: file.name })}><Trash2 size={17} aria-hidden="true" /></button>}
          </li>
        ))}
      </ul>
      {limit === undefined && (
        <div className="mt-2">
          {confirmClear && <p role="status" className="text-sm">{t('confirmHistoryClear')}</p>}
          <button type="button" className="min-h-11 px-2 text-sm font-semibold text-[hsl(var(--color-destructive))]"
            onClick={() => { if (confirmClear) { clearAll(); setConfirmClear(false); } else setConfirmClear(true); }}>
            {confirmClear ? t('confirmClear') : t('clearHistory')}
          </button>
          {confirmClear && <button type="button" onClick={() => setConfirmClear(false)} className="min-h-11 px-3 text-sm font-semibold">{t('cancel')}</button>}
        </div>
      )}
    </div>
  );
}
