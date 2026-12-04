/**
 * Deep Metadata Sanitizer Processor
 * Removes selected document metadata and editor caches, with a full
 * rewrite that drops detached streams and historical xref revisions.
 */

import type {
  ProcessInput,
  ProcessOutput,
  ProgressCallback,
} from '@/types/pdf';
import { PDFErrorCode } from '@/types/pdf';
import { BasePDFProcessor } from '../processor';
import { loadPdfLib } from '../loader';
import { pruneUnreachablePdfObjects, visitPdfDictionaries } from '../utils/prune-objects';

export interface DeepSanitizeOptions {
  stripMetadata?: boolean;
  stripPieceInfo?: boolean;
  stripOcgWatermarks?: boolean;
  stripAnnotations?: boolean;
}

export class DeepSanitizeProcessor extends BasePDFProcessor {
  async process(
    input: ProcessInput,
    onProgress?: ProgressCallback
  ): Promise<ProcessOutput> {
    this.reset();
    this.onProgress = onProgress;

    const { files, options } = input;
    const sanitizeOptions: DeepSanitizeOptions = {
      stripMetadata: true,
      stripPieceInfo: true,
      stripOcgWatermarks: false,
      stripAnnotations: false,
      ...(options as Partial<DeepSanitizeOptions>),
    };

    if (files.length !== 1) {
      return this.createErrorOutput(
        PDFErrorCode.INVALID_OPTIONS,
        'Exactly one PDF file is required.'
      );
    }

    const file = files[0];

    try {
      this.updateProgress(10, 'Loading pdf-lib engine...');
      const pdfLib = await loadPdfLib();

      this.updateProgress(20, 'Parsing PDF binary object tree...');
      const arrayBuffer = await file.arrayBuffer();
      const pdfDoc = await pdfLib.PDFDocument.load(arrayBuffer, {
        ignoreEncryption: false, updateMetadata: false,
      });
      const { PDFName, PDFDict, PDFArray } = pdfLib;
      const name = (key: string) => PDFName.of(key);
      const totalPages = pdfDoc.getPageCount();
      if (!totalPages) return this.createErrorOutput(PDFErrorCode.PDF_MALFORMED, 'The PDF contains no pages.');
      const findings = new Set<string>();

      if (sanitizeOptions.stripOcgWatermarks && pdfDoc.catalog.has(name('OCProperties'))) {
        // Deleting OCProperties or resource references alone can *reveal*
        // content that was intended to remain hidden. Never report that as
        // removal. The dedicated Flatten option explicitly renders visible layers.
        return this.createErrorOutput(PDFErrorCode.INVALID_OPTIONS,
          'This PDF contains optional layers. Use Flatten Visible Layers explicitly; silent layer removal could expose hidden content.');
      }

      if (sanitizeOptions.stripMetadata && pdfDoc.context.trailerInfo.Info) {
        delete pdfDoc.context.trailerInfo.Info;
        findings.add('Document information dictionary');
      }
      this.updateProgress(45, 'Removing metadata and editor caches...');
      visitPdfDictionaries(pdfDoc, pdfLib, dict => {
        if (sanitizeOptions.stripMetadata && dict.delete(name('Metadata'))) {
          findings.add('XMP metadata streams');
        }
        if (sanitizeOptions.stripPieceInfo && dict.delete(name('PieceInfo'))) {
          findings.add('PieceInfo editor caches');
        }
      });

      if (sanitizeOptions.stripAnnotations) {
        for (const page of pdfDoc.getPages()) {
          if (this.checkCancelled()) {
            return this.createErrorOutput(PDFErrorCode.PROCESSING_CANCELLED, 'Sanitization was cancelled.');
          }
          const annots = page.node.lookupMaybe(name('Annots'), PDFArray);
          if (!annots) continue;
          for (let i = annots.size() - 1; i >= 0; i--) {
            const annotation = annots.lookupMaybe(i, PDFDict);
            if (annotation?.lookupMaybe(name('Subtype'), PDFName)?.decodeText() !== 'Widget') {
              annots.remove(i);
              findings.add('Interactive annotations & links');
            }
          }
          if (annots.size() === 0) page.node.delete(name('Annots'));
        }
      }

      if (this.checkCancelled()) {
        return this.createErrorOutput(PDFErrorCode.PROCESSING_CANCELLED, 'Sanitization was cancelled.');
      }
      this.updateProgress(85, 'Rewriting the PDF without unreferenced objects...');
      const prunedObjects = pruneUnreachablePdfObjects(pdfDoc, pdfLib);
      const pdfBytes = await pdfDoc.save({ useObjectStreams: true });
      const outputBlob = new Blob([new Uint8Array(pdfBytes)], { type: 'application/pdf' });
      const outputFilename = `${file.name.replace(/\.pdf$/i, '')}_sanitized.pdf`;

      this.updateProgress(100, 'Sanitization complete!');

      return this.createSuccessOutput(outputBlob, outputFilename, {
        findings: [...findings],
        prunedObjects,
        pageCount: totalPages,
      });

    } catch (error) {
      return this.createErrorOutput(
        PDFErrorCode.PROCESSING_FAILED,
        'Failed to deep sanitize PDF metadata.',
        error instanceof Error ? error.message : 'Unknown error'
      );
    }
  }

  protected getAcceptedTypes(): string[] {
    return ['application/pdf'];
  }
}

export function createDeepSanitizeProcessor(): DeepSanitizeProcessor {
  return new DeepSanitizeProcessor();
}

export async function deepSanitizePDF(
  file: File,
  options?: Partial<DeepSanitizeOptions>,
  onProgress?: ProgressCallback
): Promise<ProcessOutput> {
  const processor = createDeepSanitizeProcessor();
  return processor.process(
    {
      files: [file],
      options: options || {},
    },
    onProgress
  );
}
