'use client';

import { useEffect, useId, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { FilePlus2, FolderOpen, LoaderCircle } from 'lucide-react';
import type { Locale } from '@/lib/i18n/config';
import { isAndroidTauri, pickAndroidFiles } from '@/lib/tauri-bridge';
import { enqueueStudioLaunch } from '@/lib/storage/studio-launch';

const button = 'flex min-h-12 items-center justify-center gap-2 rounded-xl px-3 py-2 text-sm font-bold focus-visible:outline-2 focus-visible:outline-offset-2 disabled:opacity-65';

export function OpenStudioActions({ locale, allowCreate = true }: { locale: Locale; allowCreate?: boolean }) {
  const t = useTranslations('workspace');
  const router = useRouter();
  const picker = useRef<HTMLInputElement>(null);
  const pending = useRef(false);
  const [busy, setBusy] = useState<'picking' | 'creating' | null>(null);
  const pickerAbort = useRef<AbortController | null>(null);
  useEffect(() => () => pickerAbort.current?.abort(), []);
  const [error, setError] = useState('');
  const errorId = useId();

  function openInStudio(file: File) {
    enqueueStudioLaunch(file);
    router.push(`/${locale}/studio`);
  }

  async function selectPdf() {
    if (pending.current) return;
    setError('');
    if (!isAndroidTauri()) { picker.current?.click(); return; }
    pending.current = true;
    setBusy('picking');
    const controller = new AbortController();
    pickerAbort.current = controller;
    try {
      const [file] = await pickAndroidFiles({ accept: ['application/pdf', '.pdf'], maxFiles: 1, signal: controller.signal });
      if (file && !controller.signal.aborted) openInStudio(file);
    } catch (reason) {
      if (!controller.signal.aborted) setError(t(reason instanceof RangeError ? 'openTooLarge' : 'openFailed'));
    } finally {
      if (!controller.signal.aborted) setBusy(null);
      pending.current = false;
      pickerAbort.current = null;
    }
  }

  async function createBlankPdf() {
    if (pending.current) return;
    pending.current = true;
    setBusy('creating');
    setError('');
    try {
      const { PDFDocument, PageSizes } = await import('pdf-lib');
      const doc = await PDFDocument.create();
      doc.addPage(PageSizes.A4);
      const data = await doc.save();
      openInStudio(new File([Uint8Array.from(data).buffer], t('newPdfName'), { type: 'application/pdf' }));
    } catch {
      setError(t('createFailed'));
    } finally {
      pending.current = false;
      setBusy(null);
    }
  }

  return (
    <div>
      <input
        ref={picker}
        type="file"
        accept=".pdf,application/pdf"
        hidden
        aria-label={t('openPdf')}
        onChange={(event) => {
          const selected = event.currentTarget.files?.[0];
          event.currentTarget.value = '';
          if (selected) openInStudio(selected);
        }}
      />
      <div className={allowCreate ? 'grid grid-cols-2 gap-2.5' : 'flex'}>
        <button type="button" className={`${button} bg-[hsl(var(--color-primary))] text-[hsl(var(--color-primary-foreground))]`}
          disabled={Boolean(busy)} aria-busy={busy === 'picking'} onClick={() => { void selectPdf(); }}>
          {busy === 'picking' ? <LoaderCircle aria-hidden="true" size={18} className="animate-spin shrink-0" /> : <FolderOpen aria-hidden="true" size={18} className="shrink-0" />}
          {t('openPdf')}
        </button>
        {allowCreate && (
          <button type="button" className={`${button} border border-[hsl(var(--color-border))] bg-[hsl(var(--color-card))]`}
            disabled={Boolean(busy)} aria-busy={busy === 'creating'} aria-describedby={error ? errorId : undefined}
            onClick={() => { void createBlankPdf(); }}>
            {busy === 'creating' ? <LoaderCircle aria-hidden="true" className="animate-spin shrink-0" size={18} /> : <FilePlus2 aria-hidden="true" className="shrink-0" size={18} />}
            {t('createPdf')}
          </button>
        )}
      </div>
      {error && <p id={errorId} role="alert" className="mt-2 text-sm text-[hsl(var(--color-destructive))]">{error}</p>}
    </div>
  );
}
