'use client';

import React, { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react';
import { useLocale, useTranslations } from 'next-intl';
import { Button, type ButtonProps } from '../ui/Button';
import { addRecentFile } from '@/lib/storage/recent-files';
import { useToolContext } from '@/lib/contexts/ToolContext';
import { sanitizeFilename } from '@/lib/utils/sanitize';
import { isAndroidTauri, isTauri, openSavedFile, saveBlobFileDetailed, shareSavedFiles } from '@/lib/tauri-bridge';
import { recordToolError } from '@/lib/diagnostics';

const FilePreview = lazy(async () => ({ default: (await import('./FilePreview')).FilePreview }));

export interface DownloadButtonProps extends Omit<ButtonProps, 'onClick' | 'children'> {
  /** Blob data to download */
  file: Blob | null;
  /** Filename for the download */
  filename: string;
  /** Custom button text */
  label?: string;
  /** Callback after download starts */
  onDownloadStart?: () => void;
  /** Callback after download completes */
  onDownloadComplete?: () => void;
  /** Auto-revoke blob URL after download (default: true) */
  autoRevoke?: boolean;
  /** Show file size in button */
  showFileSize?: boolean;
  /** Tool slug for recent files tracking (optional, uses context if not provided) */
  toolSlug?: string;
  /** Tool display name for recent files tracking (optional, uses context if not provided) */
  toolName?: string;
}

/**
 * Format file size for display
 */
function formatFileSize(bytes: number): string {
  if (bytes === 0) return '0 Bytes';
  
  const k = 1024;
  const sizes = ['Bytes', 'KB', 'MB', 'GB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  
  return `${parseFloat((bytes / Math.pow(k, i)).toFixed(2))} ${sizes[i]}`;
}

/**
 * DownloadButton Component
 * Requirements: 5.4
 * 
 * Generates download link from Blob with custom filename.
 * Uses blob URLs that are revoked after download for security.
 */
export const DownloadButton: React.FC<DownloadButtonProps> = ({
  file,
  filename,
  label,
  onDownloadStart,
  onDownloadComplete,
  autoRevoke = true,
  showFileSize = true,
  disabled = false,
  variant = 'primary',
  size = 'md',
  className = '',
  toolSlug: propToolSlug,
  toolName: propToolName,
  ...buttonProps
}) => {
  const t = useTranslations('common');
  const ar = useLocale() === 'ar';
  const [saved, setSaved] = useState<{ file: Blob; name: string; uri: string } | null>(null);
  const isPicking = useRef(false);
  const actionLock = useRef(false);
  const previewDialog = useRef<HTMLDialogElement>(null);
  const [blobUrl, setBlobUrl] = useState<string | null>(null);
  const [isDownloading, setIsDownloading] = useState(false);
  const [saveMessage, setSaveMessage] = useState<string | null>(null);
  const [previewOpen, setPreviewOpen] = useState(false);
  const canPreview = !!file && (/\.pdf$/i.test(filename) || file.type === 'application/pdf');
  
  // Get tool info from context if not provided via props
  const toolContext = useToolContext();
  const toolSlug = propToolSlug || toolContext?.toolSlug;
  const toolName = propToolName || toolContext?.toolName;

  // Create blob URL when file changes
  useEffect(() => {
    if (file && !isTauri()) {
      const url = URL.createObjectURL(file);
      setBlobUrl(url);
      
      // Cleanup function to revoke URL when component unmounts or file changes
      return () => {
        URL.revokeObjectURL(url);
      };
    } else {
      setBlobUrl(null);
    }
  }, [file]);

  useEffect(() => {
    if (previewOpen) previewDialog.current?.showModal();
  }, [previewOpen]);

  const handleDownload = useCallback(async () => {
    if (!file?.size || isPicking.current) return;
    isPicking.current = true;
    setIsDownloading(true);
    setSaveMessage(null);
    const safeFilename = sanitizeFilename(filename, 'download');
    try {
      onDownloadStart?.();
      if (isTauri()) {
        const result = await saveBlobFileDetailed(file, safeFilename);
        if (result.status === 'saved') {
          setSaved({ file, name: filename, uri: result.destination });
          setSaveMessage(ar ? 'تم حفظ الملف في الموقع الذي اخترته.' : 'Saved to the selected location.');
          if (toolSlug) addRecentFile(safeFilename, file.size, toolSlug, toolName);
          onDownloadComplete?.();
        } else if (result.status === 'cancelled') {
          setSaveMessage(ar ? 'تم إلغاء الحفظ.' : 'Save cancelled.');
        } else {
          setSaveMessage(ar ? 'تم طلب التنزيل.' : 'Download requested.');
        }
      } else if (blobUrl) {
        const downloadUrl = autoRevoke ? URL.createObjectURL(file) : blobUrl;
        const link = document.createElement('a');
        link.href = downloadUrl;
        link.download = safeFilename;
        link.hidden = true;
        document.body.appendChild(link);
        try { link.click(); } finally {
          link.remove();
          if (autoRevoke) window.setTimeout(() => URL.revokeObjectURL(downloadUrl), 1000);
        }
        setSaveMessage(ar ? 'تم طلب التنزيل؛ تحقق من تنزيلات المتصفح.' : 'Download requested. Check your browser downloads.');
      }
    } catch (error) {
      setSaveMessage(ar ? 'تعذّر الحفظ. جرّب موقعًا آخر.' : 'Could not save. Try another location.');
      recordToolError(toolSlug || 'download', 'save', error instanceof Error ? error.name : 'SaveError');
    } finally {
      isPicking.current = false;
      setIsDownloading(false);
    }
  }, [ar, file, blobUrl, filename, autoRevoke, onDownloadStart, onDownloadComplete, toolSlug, toolName]);

  const nativeResult = saved && saved.file === file && saved.name === filename && isAndroidTauri() ? saved.uri : null;
  const launch = async (action: 'open' | 'share') => {
    if (!nativeResult || actionLock.current) return;
    actionLock.current = true;
    try {
      if (action === 'open') await openSavedFile(nativeResult);
      else await shareSavedFiles([nativeResult]);
    } catch {
      setSaveMessage(ar ? 'تعذّر فتح قائمة التطبيقات.' : 'Could not open the app chooser.');
    } finally {
      actionLock.current = false;
    }
  };

  // Determine if button should be disabled
  const isDisabled = disabled || !file?.size || (!isTauri() && !blobUrl);

  // Build button text
  const buttonText = label || t('buttons.download');
  const fileSizeText = showFileSize && file ? ` (${formatFileSize(file.size)})` : '';

  return (
    <div className="inline-flex flex-col gap-2 max-w-full">
    <Button
      variant={variant}
      size={size}
      disabled={isDisabled}
      loading={isDownloading}
      onClick={handleDownload}
      className={className}
      aria-label={`${buttonText}${fileSizeText}`}
      {...buttonProps}
    >
      {/* Download icon */}
      {!isDownloading && (
        <svg
          className="w-5 h-5"
          fill="none"
          stroke="currentColor"
          viewBox="0 0 24 24"
          aria-hidden="true"
        >
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeWidth={2}
            d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4"
          />
        </svg>
      )}
      
      <span>
        {buttonText}
        {fileSizeText}
      </span>
    </Button>
    <div className="flex flex-wrap gap-3 text-sm text-[hsl(var(--color-primary))]">
      {canPreview && (
        <a href={blobUrl ?? '#pdf-preview'} onClick={(event) => {
          event.preventDefault();
          setPreviewOpen(true);
        }} className="inline-flex min-h-11 items-center underline">
          {ar ? 'معاينة PDF' : 'Preview PDF'}
        </a>
      )}
      {nativeResult && <>
        <button type="button" className="min-h-11 underline" onClick={() => void launch('open')}>{ar ? 'فتح الملف' : 'Open file'}</button>
        <button type="button" className="min-h-11 underline" onClick={() => void launch('share')}>{ar ? 'مشاركة الملف' : 'Share file'}</button>
      </>}
    </div>
    {saveMessage && <p role="status" className="text-xs text-[hsl(var(--color-muted-foreground))]">{saveMessage}</p>}
    {previewOpen && file && (
      <dialog ref={previewDialog} aria-label={ar ? 'معاينة PDF' : 'PDF preview'}
        onClose={() => setPreviewOpen(false)}
        className="m-auto w-[min(94vw,64rem)] max-h-[90dvh] rounded-xl bg-[hsl(var(--color-background))] text-[hsl(var(--color-foreground))] p-3 backdrop:bg-black/70">
        <div className="flex items-center justify-between gap-3 pb-3">
          <span dir="auto" className="truncate text-sm">{filename}</span>
          <button autoFocus type="button" onClick={() => previewDialog.current?.close()} className="min-h-11 rounded border px-3">{ar ? 'إغلاق' : 'Close'}</button>
        </div>
        <Suspense fallback={<p role="status">{ar ? 'جارٍ تحميل المعاينة…' : 'Loading preview…'}</p>}>
          <FilePreview file={file} filename={filename} />
        </Suspense>
      </dialog>
    )}
    </div>
  );
};

export default DownloadButton;
