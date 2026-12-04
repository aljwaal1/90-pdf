/**
 * PDF Remove Blank Pages Processor
 * Requirements: 5.1
 */

import type { ProcessInput, ProcessOutput, ProgressCallback } from '@/types/pdf';
import { PDFErrorCode } from '@/types/pdf';
import { BasePDFProcessor } from '../processor';
import { loadPdfLib, loadPdfjs } from '../loader';
import { isVisuallyBlank, measurePageInk } from '../utils/blank-page';

export interface RemoveBlankPagesOptions {
  threshold?: number; // 0-100, percentage of white pixels to consider blank
  checkMargins?: boolean;
  marginSize?: number;
  explicitPagesToRemove?: number[]; // 1-indexed page numbers to remove
}

export class RemoveBlankPagesProcessor extends BasePDFProcessor {
  async process(input: ProcessInput, onProgress?: ProgressCallback): Promise<ProcessOutput> {
    this.reset();
    this.onProgress = onProgress;

    const { files, options } = input;
    const removeOptions: RemoveBlankPagesOptions = {
      threshold: 99,
      checkMargins: true,
      marginSize: 20,
      ...options as RemoveBlankPagesOptions,
    };

    if (files.length !== 1) {
      return this.createErrorOutput(PDFErrorCode.INVALID_OPTIONS, 'Exactly 1 PDF file is required.');
    }

    let loadingTask: ReturnType<Awaited<ReturnType<typeof loadPdfjs>>['getDocument']> | undefined;
    try {
      this.updateProgress(5, 'Loading libraries...');
      const pdfLib = await loadPdfLib();

      this.updateProgress(15, 'Loading PDF...');
      const file = files[0];
      const arrayBuffer = await file.arrayBuffer();

      const sourcePdf = await pdfLib.PDFDocument.load(arrayBuffer, { ignoreEncryption: false });
      const totalPages = sourcePdf.getPageCount();
      if (totalPages === 0) {
        return this.createErrorOutput(PDFErrorCode.PDF_MALFORMED, 'The PDF contains no pages.');
      }

      let blankPages: number[] = [];
      const threshold = removeOptions.threshold ?? 99;
      const requested = removeOptions.explicitPagesToRemove;
      if (requested !== undefined) {
        if (!Array.isArray(requested) || requested.some(p => !Number.isInteger(p) || p < 1 || p > totalPages)) {
          return this.createErrorOutput(PDFErrorCode.INVALID_PAGE_RANGE, 'Select only existing page numbers.');
        }
        blankPages = Array.from(new Set(requested));
        this.updateProgress(50, 'Applying custom blank page selections...');
      } else {
        const pdfjsLib = await loadPdfjs();
        loadingTask = pdfjsLib.getDocument({ data: arrayBuffer.slice(0), isEvalSupported: false });
        const pdfDoc = await loadingTask.promise;
        this.updateProgress(25, 'Analyzing pages...');
        for (let i = 1; i <= totalPages; i++) {
          if (this.checkCancelled()) {
            return this.createErrorOutput(PDFErrorCode.PROCESSING_CANCELLED, 'Processing was cancelled.');
          }

          const page = await pdfDoc.getPage(i);
          const canvas = document.createElement('canvas');
          try {
            const fullSize = page.getViewport({ scale: 1 });
            const scale = Math.min(.65, 1100 / Math.max(fullSize.width, fullSize.height));
            const viewport = page.getViewport({ scale });
            canvas.width = Math.max(1, Math.ceil(viewport.width));
            canvas.height = Math.max(1, Math.ceil(viewport.height));
            const context = canvas.getContext('2d', { willReadFrequently: true });
            if (!context) throw new Error('Cannot render the PDF on this device.');

            const [text, annotations] = await Promise.all([
              page.getTextContent(), page.getAnnotations(),
            ]);
            const hasContent = text.items.some(item => 'str' in item && item.str.trim().length > 0) ||
              annotations.length > 0;
            if (!hasContent) {
              await page.render({ canvasContext: context, viewport, background: '#ffffff' }).promise;
              const image = context.getImageData(0, 0, canvas.width, canvas.height);
              const inset = removeOptions.checkMargins === false
                ? Math.max(0, removeOptions.marginSize ?? 0) * scale
                : 0;
              if (isVisuallyBlank(measurePageInk(image, inset), threshold, false)) blankPages.push(i);
            }
          } finally {
            canvas.width = canvas.height = 0;
            page.cleanup();
          }

          this.updateProgress(25 + (40 * i / totalPages), `Analyzing page ${i}...`);
        }
      }

      if (this.checkCancelled()) {
        return this.createErrorOutput(PDFErrorCode.PROCESSING_CANCELLED, 'Processing was cancelled.');
      }

      if (blankPages.length === 0) {
        this.updateProgress(100, 'Complete!');
        const blob = new Blob([new Uint8Array(arrayBuffer)], { type: 'application/pdf' });
        return this.createSuccessOutput(blob, file.name, {
          pageCount: totalPages,
          blankPagesRemoved: 0,
          message: 'No blank pages found.',
        });
      }

      if (blankPages.length === totalPages) {
        return this.createErrorOutput(PDFErrorCode.INVALID_OPTIONS, 'All pages appear to be blank. Cannot remove all pages.');
      }

      this.updateProgress(70, 'Removing blank pages...');

      const newPdf = await pdfLib.PDFDocument.create();
      const pagesToRemove = new Set(blankPages);
      const pagesToKeep = sourcePdf.getPageIndices().filter(i => !pagesToRemove.has(i + 1));
      const copiedPages = await newPdf.copyPages(sourcePdf, pagesToKeep);
      copiedPages.forEach(page => newPdf.addPage(page));

      this.updateProgress(95, 'Saving PDF...');
      const pdfBytes = await newPdf.save({ useObjectStreams: true });
      const blob = new Blob([new Uint8Array(pdfBytes)], { type: 'application/pdf' });

      this.updateProgress(100, 'Complete!');
      return this.createSuccessOutput(blob, file.name.replace(/\.pdf$/i, '') + '_no_blanks.pdf', {
        originalPageCount: totalPages,
        blankPagesRemoved: blankPages.length,
        newPageCount: newPdf.getPageCount(),
        removedPages: blankPages,
      });

    } catch (error) {
      return this.createErrorOutput(PDFErrorCode.PROCESSING_FAILED, 'Failed to remove blank pages.', error instanceof Error ? error.message : 'Unknown error');
    } finally {
      await loadingTask?.destroy().catch(() => undefined);
    }
  }

  protected getAcceptedTypes(): string[] {
    return ['application/pdf'];
  }
}

export function createRemoveBlankPagesProcessor(): RemoveBlankPagesProcessor {
  return new RemoveBlankPagesProcessor();
}

export async function removeBlankPages(file: File, options: RemoveBlankPagesOptions, onProgress?: ProgressCallback): Promise<ProcessOutput> {
  const processor = createRemoveBlankPagesProcessor();
  return processor.process({ files: [file], options: options as Record<string, unknown> }, onProgress);
}
