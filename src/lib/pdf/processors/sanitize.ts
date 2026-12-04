/**
 * PDF Sanitize Processor
 * Requirements: 5.1
 * 
 * Implements PDF sanitization functionality using pdf-lib.
 * Removes potentially harmful content from PDF files including:
 * - JavaScript
 * - Embedded files/attachments
 * - External links
 * - Form actions
 * - Metadata
 * - Annotations
 */

import type {
  ProcessInput,
  ProcessOutput,
  ProgressCallback,
} from '@/types/pdf';
import { PDFErrorCode } from '@/types/pdf';
import { BasePDFProcessor } from '../processor';
import { loadPdfLib } from '../loader';
import { pruneUnreachablePdfObjects, removeFlattenedWidgets, visitPdfDictionaries } from '../utils/prune-objects';

/**
 * Sanitize PDF options
 */
export interface SanitizePDFOptions {
  /** Remove JavaScript */
  removeJavaScript: boolean;
  /** Remove embedded files/attachments */
  removeAttachments: boolean;
  /** Remove external links */
  removeLinks: boolean;
  /** Flatten form fields */
  flattenForms: boolean;
  /** Remove metadata */
  removeMetadata: boolean;
  /** Remove annotations */
  removeAnnotations: boolean;
}

/**
 * Default sanitize options
 */
const DEFAULT_SANITIZE_OPTIONS: SanitizePDFOptions = {
  removeJavaScript: true,
  removeAttachments: true,
  removeLinks: true,
  flattenForms: true,
  removeMetadata: true,
  removeAnnotations: false,
};

/**
 * Sanitize PDF Processor
 * Removes potentially harmful content from PDF files.
 */
export class SanitizePDFProcessor extends BasePDFProcessor {
  /**
   * Process PDF file and sanitize it
   */
  async process(
    input: ProcessInput,
    onProgress?: ProgressCallback
  ): Promise<ProcessOutput> {
    this.reset();
    this.onProgress = onProgress;

    const { files, options } = input;
    const sanitizeOptions: SanitizePDFOptions = {
      ...DEFAULT_SANITIZE_OPTIONS,
      ...(options as Partial<SanitizePDFOptions>),
    };

    // Validate we have exactly 1 file
    if (files.length !== 1) {
      return this.createErrorOutput(
        PDFErrorCode.INVALID_OPTIONS,
        'Please provide exactly one PDF file to sanitize.',
        `Received ${files.length} file(s).`
      );
    }

    const file = files[0];

    try {
      this.updateProgress(5, 'Loading PDF library...');

      // Load pdf-lib
      const pdfLib = await loadPdfLib();
      const { PDFName } = pdfLib;

      if (this.checkCancelled()) {
        return this.createErrorOutput(
          PDFErrorCode.PROCESSING_CANCELLED,
          'Processing was cancelled.'
        );
      }

      this.updateProgress(10, 'Reading PDF file...');

      // Read file as ArrayBuffer
      const arrayBuffer = await file.arrayBuffer();
      const originalSize = arrayBuffer.byteLength;

      this.updateProgress(20, 'Loading PDF document...');

      // Load the source PDF
      let pdfDoc;
      try {
        pdfDoc = await pdfLib.PDFDocument.load(arrayBuffer, {
          ignoreEncryption: false,
          updateMetadata: false,
        });
      } catch (error) {
        if (error instanceof Error && error.message.includes('encrypt')) {
          return this.createErrorOutput(
            PDFErrorCode.PDF_ENCRYPTED,
            'The PDF file is encrypted.',
            'Please decrypt the file before sanitizing.'
          );
        }
        throw error;
      }

      if (this.checkCancelled()) {
        return this.createErrorOutput(
          PDFErrorCode.PROCESSING_CANCELLED,
          'Processing was cancelled.'
        );
      }

      this.updateProgress(30, 'Analyzing PDF content...');

      const pageCount = pdfDoc.getPageCount();

      if (pageCount === 0) {
        return this.createErrorOutput(
          PDFErrorCode.PDF_MALFORMED,
          'The PDF file contains no pages.',
          'Cannot sanitize an empty PDF.'
        );
      }

      const { PDFDict, PDFArray } = pdfLib;
      const name = (key: string) => PDFName.of(key);
      const removed = new Set<string>();
      const catalog = pdfDoc.catalog;
      const names = catalog.lookupMaybe(name('Names'), PDFDict);

      this.updateProgress(45, 'Cleaning document data...');
      if (sanitizeOptions.flattenForms && catalog.has(name('AcroForm'))) {
        const form = pdfDoc.getForm();
        if (form.getFields().length) {
          form.flatten({ updateFieldAppearances: false });
          removeFlattenedWidgets(pdfDoc, pdfLib);
          removed.add('form fields (flattened)');
        }
      }
      if (sanitizeOptions.removeMetadata) {
        if (pdfDoc.context.trailerInfo.Info) {
          delete pdfDoc.context.trailerInfo.Info;
          removed.add('metadata');
        }
      }
      if (sanitizeOptions.removeJavaScript) {
        if (names?.delete(name('JavaScript'))) removed.add('JavaScript and active actions');
        if (catalog.delete(name('OpenAction'))) removed.add('JavaScript and active actions');
      }
      if (sanitizeOptions.removeAttachments) {
        if (names?.delete(name('EmbeddedFiles'))) removed.add('embedded files');
        if (catalog.delete(name('Collection'))) removed.add('embedded files');
      }

      this.updateProgress(60, 'Removing selected annotations and actions...');
      const actionCode = (dict: import('pdf-lib').PDFDict, key: string) =>
        dict.lookupMaybe(name(key), PDFName)?.decodeText();
      for (const page of pdfDoc.getPages()) {
        const annots = page.node.lookupMaybe(name('Annots'), PDFArray);
        if (!annots) continue;
        for (let i = annots.size() - 1; i >= 0; i--) {
          const annot = annots.lookupMaybe(i, PDFDict);
          if (!annot) continue;
          const subtype = actionCode(annot, 'Subtype');
          const action = annot.lookupMaybe(name('A'), PDFDict);
          const isInternal = annot.has(name('Dest')) || (action && actionCode(action, 'S') === 'GoTo');
          let reason: string | null = null;
          if (sanitizeOptions.removeAttachments && subtype === 'FileAttachment') reason = 'embedded files';
          else if (sanitizeOptions.removeLinks && subtype === 'Link' && !isInternal) reason = 'external links';
          else if (sanitizeOptions.removeAnnotations && subtype !== 'Widget') reason = 'annotations';
          if (reason) {
            annots.remove(i);
            removed.add(reason);
          }
        }
        if (annots.size() === 0) page.node.delete(name('Annots'));
      }

      const riskyActions = new Set(['JavaScript', 'Launch', 'SubmitForm', 'ImportData', 'RichMediaExecute', 'Rendition', 'GoToE']);
      visitPdfDictionaries(pdfDoc, pdfLib, dict => {
        if (sanitizeOptions.removeMetadata && dict.delete(name('Metadata'))) removed.add('metadata');
        if (sanitizeOptions.removeAttachments) {
          if (dict.delete(name('AF'))) removed.add('embedded files');
          if (dict.delete(name('EF'))) removed.add('embedded files');
        }
        if (sanitizeOptions.removeJavaScript) {
          if (dict.delete(name('AA'))) removed.add('JavaScript and active actions');
          if (riskyActions.has(actionCode(dict, 'S') ?? '')) {
            dict.delete(name('JS'));
            dict.delete(name('S'));
            dict.delete(name('Next'));
            dict.delete(name('F'));
            dict.delete(name('Win'));
            removed.add('JavaScript and active actions');
          }
        }
      });
      const removedItems = [...removed];
      const prunedObjects = pruneUnreachablePdfObjects(pdfDoc, pdfLib);

      if (this.checkCancelled()) {
        return this.createErrorOutput(
          PDFErrorCode.PROCESSING_CANCELLED,
          'Processing was cancelled.'
        );
      }

      this.updateProgress(90, 'Saving sanitized PDF...');

      // Save the sanitized PDF
      const sanitizedPdfBytes = await pdfDoc.save({ useObjectStreams: true });

      // Create blob from the Uint8Array
      const blob = new Blob([new Uint8Array(sanitizedPdfBytes)], { type: 'application/pdf' });
      const newSize = sanitizedPdfBytes.length;

      this.updateProgress(100, 'Complete!');

      // Generate output filename
      const outputFilename = generateSanitizedFilename(file.name);

      return this.createSuccessOutput(blob, outputFilename, {
        pageCount,
        originalSize,
        newSize,
        removedItems,
        sanitized: removedItems.length > 0,
        prunedObjects,
      });

    } catch (error) {
      return this.createErrorOutput(
        PDFErrorCode.PROCESSING_FAILED,
        'Failed to sanitize PDF file.',
        error instanceof Error ? error.message : 'Unknown error'
      );
    }
  }

  /**
   * Get accepted file types for sanitize processor
   */
  protected getAcceptedTypes(): string[] {
    return ['application/pdf'];
  }
}

/**
 * Generate a filename for the sanitized PDF
 */
function generateSanitizedFilename(originalName: string): string {
  const lastDot = originalName.lastIndexOf('.');
  const baseName = lastDot === -1 ? originalName : originalName.slice(0, lastDot);
  return `${baseName}_sanitized.pdf`;
}

/**
 * Create a new instance of the sanitize processor
 */
export function createSanitizeProcessor(): SanitizePDFProcessor {
  return new SanitizePDFProcessor();
}

/**
 * Sanitize a PDF file (convenience function)
 */
export async function sanitizePDF(
  file: File,
  options?: Partial<SanitizePDFOptions>,
  onProgress?: ProgressCallback
): Promise<ProcessOutput> {
  const processor = createSanitizeProcessor();
  return processor.process(
    {
      files: [file],
      options: options || {},
    },
    onProgress
  );
}
