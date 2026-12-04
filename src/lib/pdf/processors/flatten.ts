/**
 * PDF Flatten Processor
 * Requirements: 5.1
 * 
 * Implements PDF flattening functionality using pdf-lib.
 * Flattens form fields into the page content, making them non-editable.
 */

import type {
  ProcessInput,
  ProcessOutput,
  ProgressCallback,
} from '@/types/pdf';
import { PDFErrorCode } from '@/types/pdf';
import { BasePDFProcessor } from '../processor';
import { loadPdfLib } from '../loader';
import { pruneUnreachablePdfObjects, removeFlattenedWidgets } from '../utils/prune-objects';

/**
 * Flatten PDF options
 */
export interface FlattenPDFOptions {
  /** Flatten form fields */
  flattenForms: boolean;
  /** Flatten annotations */
  flattenAnnotations?: boolean;
  /** Flatten layers */
  flattenLayers?: boolean;
}

/**
 * Default flatten options
 */
const DEFAULT_FLATTEN_OPTIONS: FlattenPDFOptions = {
  flattenForms: true,
  flattenAnnotations: true,
  flattenLayers: false,
};

/**
 * Flatten PDF Processor
 * Flattens form fields into static page content.
 */
export class FlattenPDFProcessor extends BasePDFProcessor {
  /**
   * Process PDF file and flatten it
   */
  async process(
    input: ProcessInput,
    onProgress?: ProgressCallback
  ): Promise<ProcessOutput> {
    this.reset();
    this.onProgress = onProgress;

    const { files, options } = input;
    const flattenOptions: FlattenPDFOptions = {
      ...DEFAULT_FLATTEN_OPTIONS,
      ...(options as Partial<FlattenPDFOptions>),
    };

    // Validate we have exactly 1 file
    if (files.length !== 1) {
      return this.createErrorOutput(
        PDFErrorCode.INVALID_OPTIONS,
        'Please provide exactly one PDF file to flatten.',
        `Received ${files.length} file(s).`
      );
    }

    const file = files[0];

    try {
      this.updateProgress(5, 'Loading PDF library...');

      // Load pdf-lib
      const pdfLib = await loadPdfLib();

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
        });
      } catch (error) {
        if (error instanceof Error && error.message.includes('encrypt')) {
          return this.createErrorOutput(
            PDFErrorCode.PDF_ENCRYPTED,
            'The PDF file is encrypted.',
            'Please decrypt the file before flattening.'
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

      this.updateProgress(30, 'Analyzing PDF structure...');

      const pageCount = pdfDoc.getPageCount();

      if (pageCount === 0) {
        return this.createErrorOutput(
          PDFErrorCode.PDF_MALFORMED,
          'The PDF file contains no pages.',
          'Cannot flatten an empty PDF.'
        );
      }

      if (!flattenOptions.flattenForms && !flattenOptions.flattenAnnotations && !flattenOptions.flattenLayers) {
        return this.createErrorOutput(PDFErrorCode.INVALID_OPTIONS, 'Select one or more items to flatten.');
      }

      const { PDFDict, PDFArray, PDFName } = pdfLib;
      const name = (key: string) => PDFName.of(key);
      const fields = pdfDoc.catalog.has(name('AcroForm')) ? pdfDoc.getForm().getFields() : [];
      const flattenedItems: string[] = [];
      const hasFormFields = fields.length > 0;
      const layers = pdfDoc.catalog.lookupMaybe(name('OCProperties'), PDFDict)
        ?.lookupMaybe(name('OCGs'), PDFArray)?.size() ?? 0;
      const annotationCount = pdfDoc.getPages().reduce((count, page) => {
        const annots = page.node.lookupMaybe(name('Annots'), PDFArray);
        if (!annots) return count;
        for (let i = 0; i < annots.size(); i++) {
          const subtype = annots.lookupMaybe(i, PDFDict)
            ?.lookupMaybe(name('Subtype'), PDFName)?.decodeText();
          if (subtype && !['Widget', 'Link', 'Popup'].includes(subtype)) count++;
        }
        return count;
      }, 0);

      const rasterize = flattenOptions.flattenLayers && layers > 0;
      if (rasterize && ((!flattenOptions.flattenForms && hasFormFields) ||
          (!flattenOptions.flattenAnnotations && annotationCount > 0))) {
        return this.createErrorOutput(PDFErrorCode.INVALID_OPTIONS,
          'Flattening optional layers makes pages images. Select forms and annotations too, or disable layer flattening.');
      }

      let blob: Blob;
      if (rasterize || (flattenOptions.flattenAnnotations && annotationCount > 0)) {
        this.updateProgress(45, 'Baking annotations and visible appearances...');
        const { loadPyMuPDF } = await import('../pymupdf-loader');
        const pymupdf = await loadPyMuPDF();
        if (!pymupdf || typeof pymupdf.bakePdfAppearances !== 'function') {
          return this.createErrorOutput(PDFErrorCode.PROCESSING_FAILED,
            'Local appearance flattening is not available on this device. The PDF has not changed.');
        }
        blob = await pymupdf.bakePdfAppearances(file, {
          annotations: Boolean(flattenOptions.flattenAnnotations),
          forms: Boolean(flattenOptions.flattenForms),
          layers: rasterize,
        });
        if (flattenOptions.flattenAnnotations && annotationCount > 0) {
          flattenedItems.push(`${annotationCount} annotation appearance(s)`);
        }
        if (rasterize) flattenedItems.push('Optional layers (visible appearance; pages rasterized)');
        const check = await pdfLib.PDFDocument.load(await blob.arrayBuffer());
        if (check.getPageCount() !== pageCount) throw new Error('Flattened page count changed.');
      } else if (flattenOptions.flattenForms && hasFormFields) {
        this.updateProgress(50, 'Flattening form fields...');
        // Preserve the saved appearance font (including Arabic/custom fonts)
        // instead of regenerating existing text using standard Helvetica.
        pdfDoc.getForm().flatten({ updateFieldAppearances: false });
        removeFlattenedWidgets(pdfDoc, pdfLib);
        pruneUnreachablePdfObjects(pdfDoc, pdfLib);
        const flattenedPdfBytes = await pdfDoc.save({ useObjectStreams: true });
        blob = new Blob([new Uint8Array(flattenedPdfBytes)], { type: 'application/pdf' });
      } else {
        blob = new Blob([arrayBuffer], { type: 'application/pdf' });
      }

      if (this.checkCancelled()) {
        return this.createErrorOutput(PDFErrorCode.PROCESSING_CANCELLED, 'Processing was cancelled.');
      }
      if (flattenOptions.flattenForms && hasFormFields) flattenedItems.push(`${fields.length} form field(s)`);
      const newSize = blob.size;

      this.updateProgress(100, 'Complete!');

      // Generate output filename
      const outputFilename = generateFlattenedFilename(file.name);

      return this.createSuccessOutput(blob, outputFilename, {
        pageCount,
        originalSize,
        newSize,
        flattenedItems,
        hasFormFields,
        flattened: flattenedItems.length > 0,
        rasterized: Boolean(rasterize),
      });

    } catch (error) {
      return this.createErrorOutput(
        PDFErrorCode.PROCESSING_FAILED,
        'Failed to flatten PDF file.',
        error instanceof Error ? error.message : 'Unknown error'
      );
    }
  }

  /**
   * Get accepted file types for flatten processor
   */
  protected getAcceptedTypes(): string[] {
    return ['application/pdf'];
  }
}

/**
 * Generate a filename for the flattened PDF
 */
function generateFlattenedFilename(originalName: string): string {
  const lastDot = originalName.lastIndexOf('.');
  const baseName = lastDot === -1 ? originalName : originalName.slice(0, lastDot);
  return `${baseName}_flattened.pdf`;
}

/**
 * Create a new instance of the flatten processor
 */
export function createFlattenProcessor(): FlattenPDFProcessor {
  return new FlattenPDFProcessor();
}

/**
 * Flatten a PDF file (convenience function)
 */
export async function flattenPDF(
  file: File,
  options?: Partial<FlattenPDFOptions>,
  onProgress?: ProgressCallback
): Promise<ProcessOutput> {
  const processor = createFlattenProcessor();
  return processor.process(
    {
      files: [file],
      options: options || {},
    },
    onProgress
  );
}
