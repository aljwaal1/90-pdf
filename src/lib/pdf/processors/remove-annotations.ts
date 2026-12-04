/**
 * PDF Remove Annotations Processor
 * Requirements: 5.1
 */

import type { ProcessInput, ProcessOutput, ProgressCallback } from '@/types/pdf';
import { PDFErrorCode } from '@/types/pdf';
import { BasePDFProcessor } from '../processor';
import { loadPdfLib } from '../loader';
import { pruneUnreachablePdfObjects } from '../utils/prune-objects';

export interface RemoveAnnotationsOptions {
  removeComments?: boolean;
  removeHighlights?: boolean;
  removeLinks?: boolean;
  removeAll?: boolean;
  pages?: number[] | 'all';
}

export class RemoveAnnotationsProcessor extends BasePDFProcessor {
  async process(input: ProcessInput, onProgress?: ProgressCallback): Promise<ProcessOutput> {
    this.reset();
    this.onProgress = onProgress;

    const { files, options } = input;
    const removeOptions: RemoveAnnotationsOptions = {
      removeAll: !['removeComments', 'removeHighlights', 'removeLinks'].some(key => key in (options ?? {})),
      pages: 'all',
      ...options as RemoveAnnotationsOptions,
    };

    if (files.length !== 1) {
      return this.createErrorOutput(PDFErrorCode.INVALID_OPTIONS, 'Exactly 1 PDF file is required.');
    }

    try {
      this.updateProgress(10, 'Loading PDF library...');
      const pdfLib = await loadPdfLib();

      this.updateProgress(20, 'Loading PDF...');
      const file = files[0];
      const arrayBuffer = await file.arrayBuffer();
      const pdf = await pdfLib.PDFDocument.load(arrayBuffer, { ignoreEncryption: false });
      const { PDFName, PDFDict, PDFArray } = pdfLib;
      const name = (key: string) => PDFName.of(key);
      const totalPages = pdf.getPageCount();
      const pageNumbers = removeOptions.pages === 'all'
        ? pdf.getPageIndices().map(i => i + 1)
        : Array.isArray(removeOptions.pages) ? [...new Set(removeOptions.pages)] : [];
      if (!pageNumbers.length || pageNumbers.some(p => !Number.isInteger(p) || p < 1 || p > totalPages)) {
        return this.createErrorOutput(PDFErrorCode.INVALID_PAGE_RANGE, 'Select one or more existing pages.');
      }

      const commentTypes = new Set(['Text', 'FreeText', 'Caret']);
      const markupTypes = new Set(['Highlight', 'Underline', 'Squiggly', 'StrikeOut']);
      if (!(removeOptions.removeAll || removeOptions.removeComments || removeOptions.removeHighlights || removeOptions.removeLinks)) {
        return this.createErrorOutput(PDFErrorCode.INVALID_OPTIONS, 'Select the annotation types to remove.');
      }
      this.updateProgress(30, 'Removing annotations...');
      let removedCount = 0;
      for (let i = 0; i < pageNumbers.length; i++) {
        if (this.checkCancelled()) {
          return this.createErrorOutput(PDFErrorCode.PROCESSING_CANCELLED, 'Processing was cancelled.');
        }

        const pageNumber = pageNumbers[i];
        const page = pdf.getPage(pageNumber - 1);
        const annots = page.node.lookupMaybe(name('Annots'), PDFArray);
        if (annots) {
          const removed = new Set<number>();
          const removedRefs = new Set<string>();
          const dialogs = new Set<string>();
          for (let j = 0; j < annots.size(); j++) {
            const annotation = annots.lookupMaybe(j, PDFDict);
            const subtype = annotation?.lookupMaybe(name('Subtype'), PDFName)?.decodeText();
            // Widgets belong to the AcroForm and are not comments or markup.
            // Removing them here would silently break fillable forms.
            if (!subtype || subtype === 'Widget') continue;
            if (removeOptions.removeAll ||
                (removeOptions.removeComments && commentTypes.has(subtype)) ||
                (removeOptions.removeHighlights && markupTypes.has(subtype)) ||
                (removeOptions.removeLinks && subtype === 'Link')) {
              removed.add(j);
              removedRefs.add(annots.get(j).toString());
              const popup = annotation?.get(name('Popup'));
              if (popup) dialogs.add(popup.toString());
            }
          }
          // Remove linked popups, without deleting unrelated note windows.
          for (let j = 0; j < annots.size(); j++) {
            const annotation = annots.lookupMaybe(j, PDFDict);
            if (annotation?.lookupMaybe(name('Subtype'), PDFName)?.decodeText() !== 'Popup') continue;
            const parent = annotation.get(name('Parent'));
            if (dialogs.has(annots.get(j).toString()) || (parent && removedRefs.has(parent.toString()))) removed.add(j);
          }
          for (const index of [...removed].sort((a, b) => b - a)) annots.remove(index);
          if (annots.size() === 0) page.node.delete(name('Annots'));
          removedCount += removed.size;
        }

        this.updateProgress(30 + (60 * (i + 1) / pageNumbers.length), `Processing page ${pageNumber}...`);
      }

      if (removedCount > 0) pruneUnreachablePdfObjects(pdf, pdfLib);
      this.updateProgress(95, 'Saving PDF...');
      const pdfBytes = await pdf.save({ useObjectStreams: true });
      const blob = new Blob([new Uint8Array(pdfBytes)], { type: 'application/pdf' });

      this.updateProgress(100, 'Complete!');
      return this.createSuccessOutput(blob, file.name.replace(/\.pdf$/i, '') + '_no_annotations.pdf', {
        pageCount: totalPages,
        pagesProcessed: pageNumbers.length,
        removedCount,
      });

    } catch (error) {
      return this.createErrorOutput(PDFErrorCode.PROCESSING_FAILED, 'Failed to remove annotations.', error instanceof Error ? error.message : 'Unknown error');
    }
  }

  protected getAcceptedTypes(): string[] {
    return ['application/pdf'];
  }
}

export function createRemoveAnnotationsProcessor(): RemoveAnnotationsProcessor {
  return new RemoveAnnotationsProcessor();
}

export async function removeAnnotations(file: File, options: RemoveAnnotationsOptions, onProgress?: ProgressCallback): Promise<ProcessOutput> {
  const processor = createRemoveAnnotationsProcessor();
  return processor.process({ files: [file], options: options as Record<string, unknown> }, onProgress);
}
