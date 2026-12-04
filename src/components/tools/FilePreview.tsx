'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useLocale, useTranslations } from 'next-intl';
import type { PDFDocumentProxy, PDFDocumentLoadingTask, RenderTask } from 'pdfjs-dist';
import { Button } from '../ui/Button';
import { configurePdfjsWorker } from '@/lib/pdf/loader';

export interface FilePreviewProps {
  /** File to preview */
  file: File | Blob | null;
  /** File name for display */
  filename?: string;
  /** Custom class name */
  className?: string;
  /** Initial zoom level (default: 1) */
  initialZoom?: number;
  /** Minimum zoom level */
  minZoom?: number;
  /** Maximum zoom level */
  maxZoom?: number;
  /** Zoom step */
  zoomStep?: number;
  /** Show navigation controls */
  showNavigation?: boolean;
  /** Show zoom controls */
  showZoomControls?: boolean;
  /** Callback when page changes */
  onPageChange?: (page: number, totalPages: number) => void;
  /** Callback when zoom changes */
  onZoomChange?: (zoom: number) => void;
}

interface PDFPageInfo {
  pageNumber: number;
  totalPages: number;
}

/**
 * FilePreview Component
 * Requirements: 5.4
 * 
 * Displays PDF thumbnail preview with zoom and navigation support.
 */
export const FilePreview: React.FC<FilePreviewProps> = ({
  file,
  filename,
  className = '',
  initialZoom = 1,
  minZoom = 0.5,
  maxZoom = 3,
  zoomStep = 0.25,
  showNavigation = true,
  showZoomControls = true,
  onPageChange,
  onZoomChange,
}) => {
  const t = useTranslations('common');
  const arabic = useLocale() === 'ar';
  
  const [zoom, setZoom] = useState(initialZoom);
  const [currentPage, setCurrentPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pdfDoc, setPdfDoc] = useState<PDFDocumentProxy | null>(null);
  
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const latestPageCallback = useRef(onPageChange);
  latestPageCallback.current = onPageChange;
  const [width, setWidth] = useState(0);

  useEffect(() => {
    setPdfDoc(null);
    setTotalPages(1);
    setCurrentPage(1);
    if (!file) return;
    let active = true;
    let loadingTask: PDFDocumentLoadingTask | undefined;
    setIsLoading(true);
    setError(null);
    (async () => {
      try {
        const pdfjsLib = await import('pdfjs-dist');
        if (!active) return;
        configurePdfjsWorker(pdfjsLib);
        const data = new Uint8Array(await file.arrayBuffer());
        if (!active) return;
        loadingTask = pdfjsLib.getDocument({ data, isEvalSupported: false });
        const pdf = await loadingTask.promise;
        if (!active) return;
        setPdfDoc(pdf);
        setTotalPages(pdf.numPages);
        latestPageCallback.current?.(1, pdf.numPages);
      } catch {
        if (active) setError(arabic ? 'تعذّر فتح معاينة المستند.' : 'Could not open the PDF preview.');
      } finally {
        if (active) setIsLoading(false);
      }
    })();
    return () => {
      active = false;
      void loadingTask?.destroy().catch(() => undefined);
    };
  }, [file, arabic]);

  useEffect(() => {
    const container = containerRef.current;
    if (!pdfDoc || !container) return;
    const measure = () => setWidth(container.clientWidth);
    measure();
    if (typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(measure);
    observer.observe(container);
    return () => observer.disconnect();
  }, [pdfDoc, isLoading]);

  useEffect(() => {
    if (!pdfDoc || !canvasRef.current || isLoading) return;
    let active = true;
    let task: RenderTask | undefined;
    (async () => {
      try {
        const page = await pdfDoc.getPage(currentPage);
        const canvas = canvasRef.current;
        if (!active || !canvas) return;
        const context = canvas.getContext('2d');
        if (!context) return;
        const raw = page.getViewport({ scale: 1 });
        const cssScale = Math.max(32, (width || 600) - 36) * zoom / raw.width;
        const safeScale = Math.min(cssScale, Math.sqrt(4000000 / (raw.height * raw.width)), 2600 / Math.max(raw.width, raw.height));
        const viewport = page.getViewport({ scale: safeScale });
        canvas.height = Math.ceil(viewport.height);
        canvas.width = Math.ceil(viewport.width);
        task = page.render({ canvasContext: context, viewport });
        await task.promise;
      } catch {
        if (active) setError(arabic ? 'تعذّر عرض هذه الصفحة.' : 'Could not render this page.');
      }
    })();
    return () => {
      active = false;
      task?.cancel();
    };
  }, [pdfDoc, currentPage, zoom, isLoading, width, arabic]);

  /**
   * Handle zoom in
   */
  const handleZoomIn = useCallback(() => {
    setZoom(prev => {
      const newZoom = Math.min(maxZoom, prev + zoomStep);
      onZoomChange?.(newZoom);
      return newZoom;
    });
  }, [maxZoom, zoomStep, onZoomChange]);

  /**
   * Handle zoom out
   */
  const handleZoomOut = useCallback(() => {
    setZoom(prev => {
      const newZoom = Math.max(minZoom, prev - zoomStep);
      onZoomChange?.(newZoom);
      return newZoom;
    });
  }, [minZoom, zoomStep, onZoomChange]);

  /**
   * Handle reset zoom
   */
  const handleResetZoom = useCallback(() => {
    setZoom(1);
    onZoomChange?.(1);
  }, [onZoomChange]);

  /**
   * Handle previous page
   */
  const handlePrevPage = useCallback(() => {
    setCurrentPage(prev => {
      const newPage = Math.max(1, prev - 1);
      onPageChange?.(newPage, totalPages);
      return newPage;
    });
  }, [totalPages, onPageChange]);

  /**
   * Handle next page
   */
  const handleNextPage = useCallback(() => {
    setCurrentPage(prev => {
      const newPage = Math.min(totalPages, prev + 1);
      onPageChange?.(newPage, totalPages);
      return newPage;
    });
  }, [totalPages, onPageChange]);

  /**
   * Handle wheel zoom
   */
  const handleWheel = useCallback((e: React.WheelEvent) => {
    if (e.ctrlKey || e.metaKey) {
      e.preventDefault();
      if (e.deltaY < 0) {
        handleZoomIn();
      } else {
        handleZoomOut();
      }
    }
  }, [handleZoomIn, handleZoomOut]);

  // No file state
  if (!file) {
    return (
      <div className={`flex items-center justify-center min-h-[300px] bg-[hsl(var(--color-muted)/0.3)] rounded-[var(--radius-lg)] ${className}`}>
        <p className="text-[hsl(var(--color-muted-foreground))]">
          {arabic ? 'لم يُحدد ملف للمعاينة.' : 'No file to preview.'}
        </p>
      </div>
    );
  }

  // Loading state
  if (isLoading) {
    return (
      <div className={`flex items-center justify-center min-h-[300px] bg-[hsl(var(--color-muted)/0.3)] rounded-[var(--radius-lg)] ${className}`}>
        <div className="flex flex-col items-center gap-3">
          <div className="w-8 h-8 border-2 border-[hsl(var(--color-primary))] border-t-transparent rounded-full animate-spin" />
          <p className="text-sm text-[hsl(var(--color-muted-foreground))]">
            {t('status.loading')}
          </p>
        </div>
      </div>
    );
  }

  // Error state
  if (error) {
    return (
      <div className={`flex items-center justify-center min-h-[300px] bg-[hsl(var(--color-muted)/0.3)] rounded-[var(--radius-lg)] ${className}`}>
        <div className="flex flex-col items-center gap-3 text-center p-4">
          <svg
            className="w-12 h-12 text-red-500"
            fill="none"
            stroke="currentColor"
            viewBox="0 0 24 24"
            aria-hidden="true"
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth={1.5}
              d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z"
            />
          </svg>
          <p className="text-sm text-[hsl(var(--color-muted-foreground))]">
            {error}
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className={`flex flex-col ${className}`}>
      {/* Toolbar */}
      <div className="flex items-center justify-between p-2 bg-[hsl(var(--color-muted)/0.5)] rounded-t-[var(--radius-lg)] border-b border-[hsl(var(--color-border))]">
        {/* File name */}
        <div className="flex items-center gap-2 min-w-0">
          <svg
            className="w-5 h-5 text-[hsl(var(--color-muted-foreground))] flex-shrink-0"
            fill="none"
            stroke="currentColor"
            viewBox="0 0 24 24"
            aria-hidden="true"
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth={1.5}
              d="M7 21h10a2 2 0 002-2V9.414a1 1 0 00-.293-.707l-5.414-5.414A1 1 0 0012.586 3H7a2 2 0 00-2 2v14a2 2 0 002 2z"
            />
          </svg>
          <span className="text-sm text-[hsl(var(--color-foreground))] truncate">
            {filename || 'Document'}
          </span>
        </div>

        {/* Controls */}
        <div className="flex items-center gap-2">
          {/* Zoom controls */}
          {showZoomControls && (
            <div className="flex items-center gap-1">
              <Button
                variant="ghost"
                size="sm"
                onClick={handleZoomOut}
                disabled={zoom <= minZoom}
                aria-label={arabic ? 'تصغير' : 'Zoom out'}
              >
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M20 12H4" />
                </svg>
              </Button>
              
              <button
                onClick={handleResetZoom}
                className="px-2 py-1 text-xs font-medium text-[hsl(var(--color-muted-foreground))] hover:text-[hsl(var(--color-foreground))] transition-colors"
                aria-label={`Zoom: ${Math.round(zoom * 100)}%`}
              >
                {Math.round(zoom * 100)}%
              </button>
              
              <Button
                variant="ghost"
                size="sm"
                onClick={handleZoomIn}
                disabled={zoom >= maxZoom}
                aria-label={arabic ? 'تكبير' : 'Zoom in'}
              >
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" />
                </svg>
              </Button>
            </div>
          )}

          {/* Page navigation */}
          {showNavigation && totalPages > 1 && (
            <div className="flex items-center gap-1 ml-2 pl-2 border-l border-[hsl(var(--color-border))]">
              <Button
                variant="ghost"
                size="sm"
                onClick={handlePrevPage}
                disabled={currentPage <= 1}
                aria-label={arabic ? 'الصفحة السابقة' : 'Previous page'}
              >
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
                </svg>
              </Button>
              
              <span className="text-xs text-[hsl(var(--color-muted-foreground))] whitespace-nowrap">
                {currentPage} / {totalPages}
              </span>
              
              <Button
                variant="ghost"
                size="sm"
                onClick={handleNextPage}
                disabled={currentPage >= totalPages}
                aria-label={arabic ? 'الصفحة التالية' : 'Next page'}
              >
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
                </svg>
              </Button>
            </div>
          )}
        </div>
      </div>

      {/* Preview area */}
      <div
        ref={containerRef}
        className="relative flex items-center justify-center overflow-auto bg-[hsl(var(--color-muted)/0.3)] rounded-b-[var(--radius-lg)] min-h-[400px] max-h-[600px]"
        onWheel={handleWheel}
      >
        <canvas
          ref={canvasRef}
          className="max-w-full shadow-lg"
          style={{
            transform: `scale(1)`,
            transformOrigin: 'center center',
          }}
        />
      </div>
    </div>
  );
};

export default FilePreview;
