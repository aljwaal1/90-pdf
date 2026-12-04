'use client';

import { useEffect, useRef, useState } from 'react';
import type { PDFDocumentProxy, PDFDocumentLoadingTask, RenderTask } from 'pdfjs-dist';
import { ArrowDown, ArrowUp, Copy, RotateCw, Trash2 } from 'lucide-react';
import { loadPdfjs } from '@/lib/pdf/loader';
import { withBasePath } from '@/lib/utils/path';
import type { StudioPageEdit } from './studio-pages';

interface Props {
  blob: Blob;
  ar: boolean;
  disabled: boolean;
  onNavigate: (page: number) => void;
  onEdit: (edit: StudioPageEdit) => void;
}

const windowSize = 12;

function Thumbnail({ document, page }: { document: PDFDocumentProxy; page: number }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    let cancelled = false;
    let render: RenderTask | undefined;
    let source: Awaited<ReturnType<PDFDocumentProxy['getPage']>> | undefined;
    void document.getPage(page).then((value) => {
      source = value;
      const element = canvas.current;
      if (cancelled || !element) return;
      const context = element.getContext('2d');
      if (!context) return;
      const full = value.getViewport({ scale: 1 });
      const viewport = value.getViewport({ scale: Math.min(1, 72 / Math.max(full.width, full.height)) });
      element.width = Math.ceil(viewport.width);
      element.height = Math.ceil(viewport.height);
      render = value.render({ canvasContext: context, viewport });
      return render.promise;
    }).catch(() => undefined).finally(() => source?.cleanup());
    return () => {
      cancelled = true;
      render?.cancel();
    };
  }, [document, page]);
  return <canvas aria-hidden="true" ref={canvas} className="max-w-14 max-h-14 mx-auto bg-white" />;
}

export function StudioPageStrip({ blob, ar, disabled, onNavigate, onEdit }: Props) {
  const [document, setDocument] = useState<PDFDocumentProxy | null>(null);
  const [error, setError] = useState(false);
  const [current, setCurrent] = useState(1);
  const [selected, setSelected] = useState<number[]>([]);
  const dragging = useRef<number | null>(null);
  useEffect(() => {
    let obsolete = false;
    let loading: PDFDocumentLoadingTask | undefined;
    setDocument(null);
    setError(false);
    setSelected([]);
    void (async () => {
      const [pdfjs, bytes] = await Promise.all([loadPdfjs(), blob.arrayBuffer()]);
      if (obsolete) return;
      loading = pdfjs.getDocument({
        data: bytes,
        isEvalSupported: false,
        cMapUrl: withBasePath('/pdfjs-viewer/cmaps/'),
        cMapPacked: true,
        standardFontDataUrl: withBasePath('/pdfjs-viewer/standard_fonts/'),
      });
      const loaded = await loading.promise;
      if (obsolete) return;
      setDocument(loaded);
      setCurrent((value) => Math.min(value, loaded.numPages));
    })().catch(() => { if (!obsolete) setError(true); });
    return () => {
      obsolete = true;
      void loading?.destroy().catch(() => undefined);
    };
  }, [blob]);

  if (error) return <p className="px-3 py-1 text-xs">{ar ? 'تعذر تحميل المصغّرات. استخدم معاينة المستند أو أزل الحماية أولاً.' : 'Thumbnails unavailable. Use the document preview, or unlock the file first.'}</p>;
  if (!document) return <p role="status" className="px-3 py-1 text-xs">{ar ? 'جارٍ تحميل الصفحات…' : 'Loading pages…'}</p>;

  const total = document.numPages;
  const page = Math.min(current, total);
  const pages = selected.length ? selected : [page];
  const jump = (next: number) => {
    setCurrent(next);
    onNavigate(next);
  };
  const button = 'inline-flex min-h-9 min-w-9 shrink-0 items-center justify-center rounded-md border px-1.5 text-xs disabled:opacity-40';
  const start = Math.floor((page - 1) / windowSize) * windowSize;
  return (
    <section aria-label={ar ? 'إدارة الصفحات' : 'Page organizer'} className="shrink-0 min-w-0 border-b bg-[hsl(var(--color-card))] p-1.5">
      <div className="flex items-center gap-1 overflow-x-auto pb-1">
        <label className="shrink-0 text-xs">{ar ? 'الصفحة' : 'Page'}{' '}
          <input type="number" min={1} max={total} value={page} className="w-12 rounded border bg-transparent text-center" aria-label={ar ? 'رقم الصفحة' : 'Page number'}
            onChange={(event) => {
              const next = Number(event.currentTarget.value);
              if (Number.isInteger(next) && next >= 1 && next <= total) jump(next);
            }} />
          {' / '}{total}
        </label>
        <button type="button" className={button} aria-label={ar ? 'نقل إلى الصفحة السابقة' : 'Move before previous page'} disabled={disabled || page <= 1} onClick={() => onEdit({ type: 'move', from: page, to: page - 1 })}><ArrowUp size={14} /></button>
        <button type="button" className={button} aria-label={ar ? 'نقل إلى الصفحة التالية' : 'Move after next page'} disabled={disabled || page >= total} onClick={() => onEdit({ type: 'move', from: page, to: page + 1 })}><ArrowDown size={14} /></button>
        <button type="button" className={button} aria-label={ar ? 'تدوير الصفحات المحددة' : 'Rotate selected pages'} disabled={disabled} onClick={() => onEdit({ type: 'rotate', pages })}><RotateCw size={14} /></button>
        <button type="button" className={button} aria-label={ar ? 'تكرار الصفحات المحددة' : 'Duplicate selected pages'} disabled={disabled} onClick={() => onEdit({ type: 'duplicate', pages })}><Copy size={14} /></button>
        <button type="button" className={button} aria-label={ar ? 'حذف الصفحات المحددة' : 'Delete selected pages'} disabled={disabled || pages.length >= total}
          onClick={() => {
            if (window.confirm(ar ? `حذف ${pages.length} صفحة؟ يمكنك التراجع.` : `Delete ${pages.length} page(s)? You can undo.`)) onEdit({ type: 'delete', pages });
          }}><Trash2 size={14} /></button>
      </div>
      <ol className="flex max-w-full items-stretch gap-1.5 overflow-x-auto">
        {start > 0 && <li><button type="button" className={button} onClick={() => jump(start)}>{ar ? 'السابق' : 'Previous'}</button></li>}
        {Array.from({ length: Math.min(windowSize, total - start) }, (_, index) => {
          const indexOne = start + index + 1;
          return <li key={indexOne} draggable={!disabled}
            onDragStart={(event) => { dragging.current = indexOne; event.dataTransfer.setData('text/plain', String(indexOne)); }}
            onDragEnd={() => { dragging.current = null; }}
            onDragOver={(event) => { if (dragging.current !== null) event.preventDefault(); }}
            onDrop={(event) => {
              const from = dragging.current;
              dragging.current = null;
              if (from === null || disabled || from === indexOne) return;
              event.preventDefault();
              onEdit({ type: 'move', from, to: indexOne });
            }}
            className={`w-[68px] shrink-0 rounded border p-1 ${page === indexOne ? 'border-[hsl(var(--color-primary))]' : ''}`}>
            <button type="button" className="block h-14 w-full" aria-label={ar ? `انتقل إلى الصفحة ${indexOne}` : `Go to page ${indexOne}`}
              aria-current={page === indexOne ? 'page' : undefined} onClick={() => jump(indexOne)}>
              <Thumbnail document={document} page={indexOne} />
            </button>
            <label className="flex cursor-pointer items-center justify-center gap-1 p-0.5 text-xs">
              <input type="checkbox" checked={selected.includes(indexOne)} disabled={disabled} aria-label={ar ? `تحديد الصفحة ${indexOne}` : `Select page ${indexOne}`}
                onChange={(event) => {
                  const checked = event.currentTarget.checked;
                  setSelected((value) => checked ? [...value, indexOne] : value.filter((number) => number !== indexOne));
                }} />
              {indexOne}
            </label>
          </li>;
        })}
        {start + windowSize < total && <li><button type="button" className={button} onClick={() => jump(start + windowSize + 1)}>{ar ? 'التالي' : 'Next'}</button></li>}
      </ol>
    </section>
  );
}
