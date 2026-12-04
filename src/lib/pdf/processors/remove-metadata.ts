/**
 * PDF Remove Metadata Processor
 * Requirements: 5.1
 * 
 * Implements PDF metadata removal functionality using pdf-lib.
 * Removes document properties like title, author, subject, keywords,
 * creation date, modification date, and custom metadata.
 */

import type {
  ProcessInput,
  ProcessOutput,
  ProgressCallback,
} from '@/types/pdf';
import { PDFErrorCode } from '@/types/pdf';
import { BasePDFProcessor } from '../processor';
import { loadPdfLib } from '../loader';
import { pruneUnreachablePdfObjects } from '../utils/prune-objects';

/**
 * Remove Metadata options
 */
export interface RemoveMetadataOptions {
  /** Remove title */
  removeTitle: boolean;
  /** Remove author */
  removeAuthor: boolean;
  /** Remove subject */
  removeSubject: boolean;
  /** Remove keywords */
  removeKeywords: boolean;
  /** Remove creator */
  removeCreator: boolean;
  /** Remove producer */
  removeProducer: boolean;
  /** Remove creation date */
  removeCreationDate: boolean;
  /** Remove modification date */
  removeModificationDate: boolean;
}

/**
 * Default remove metadata options
 */
const DEFAULT_REMOVE_METADATA_OPTIONS: RemoveMetadataOptions = {
  removeTitle: true,
  removeAuthor: true,
  removeSubject: true,
  removeKeywords: true,
  removeCreator: true,
  removeProducer: true,
  removeCreationDate: true,
  removeModificationDate: true,
};

/**
 * Remove Metadata Processor
 * Removes metadata from PDF files.
 */
export class RemoveMetadataProcessor extends BasePDFProcessor {
  /**
   * Process PDF file and remove metadata
   */
  async process(
    input: ProcessInput,
    onProgress?: ProgressCallback
  ): Promise<ProcessOutput> {
    this.reset();
    this.onProgress = onProgress;

    const { files, options } = input;
    const removeOptions: RemoveMetadataOptions = {
      ...DEFAULT_REMOVE_METADATA_OPTIONS,
      ...(options as Partial<RemoveMetadataOptions>),
    };

    // Validate we have exactly 1 file
    if (files.length !== 1) {
      return this.createErrorOutput(
        PDFErrorCode.INVALID_OPTIONS,
        'Please provide exactly one PDF file.',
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
      let sourcePdf;
      try {
        sourcePdf = await pdfLib.PDFDocument.load(arrayBuffer, {
          ignoreEncryption: false,
          updateMetadata: false,
        });
      } catch (error) {
        if (error instanceof Error && error.message.includes('encrypt')) {
          return this.createErrorOutput(
            PDFErrorCode.PDF_ENCRYPTED,
            'The PDF file is encrypted.',
            'Please decrypt the file before removing metadata.'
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

      this.updateProgress(30, 'Reading current metadata...');

      const pageCount = sourcePdf.getPageCount();

      if (pageCount === 0) {
        return this.createErrorOutput(
          PDFErrorCode.PDF_MALFORMED,
          'The PDF file contains no pages.',
          'Cannot process an empty PDF.'
        );
      }

      const { PDFDict, PDFName } = pdfLib;
      const name = (key: string) => PDFName.of(key);
      const fields: Array<[keyof RemoveMetadataOptions, string, string]> = [
        ['removeTitle', 'Title', 'title'],
        ['removeAuthor', 'Author', 'author'],
        ['removeSubject', 'Subject', 'subject'],
        ['removeKeywords', 'Keywords', 'keywords'],
        ['removeCreator', 'Creator', 'creator'],
        ['removeProducer', 'Producer', 'producer'],
        ['removeCreationDate', 'CreationDate', 'creationDate'],
        ['removeModificationDate', 'ModDate', 'modificationDate'],
      ];
      const selected = fields.filter(([option]) => removeOptions[option]);
      if (!selected.length) {
        return this.createErrorOutput(PDFErrorCode.INVALID_OPTIONS, 'Select one or more metadata fields.');
      }
      const removedFields: string[] = [];
      const removedXmp = sourcePdf.catalog.delete(name('Metadata'));
      if (removedXmp) removedFields.push('XMP');
      const infoRef = sourcePdf.context.trailerInfo.Info;
      if (infoRef) {
        const infoDict = sourcePdf.context.lookupMaybe(infoRef, PDFDict);
        if (selected.length === fields.length) {
          if (infoDict) {
            for (const [, key, label] of selected) if (infoDict.has(name(key))) removedFields.push(label);
            if (infoDict.keys().some(key => !fields.some(([, field]) => field === key.decodeText()))) {
              removedFields.push('customMetadata');
            }
          }
          delete sourcePdf.context.trailerInfo.Info;
        } else if (infoDict) {
          for (const [, key, label] of selected) if (infoDict.delete(name(key))) removedFields.push(label);
        }
      }
      pruneUnreachablePdfObjects(sourcePdf, pdfLib);
      this.updateProgress(65, 'Removed the selected document metadata and mirrored XMP metadata.');

      if (this.checkCancelled()) {
        return this.createErrorOutput(
          PDFErrorCode.PROCESSING_CANCELLED,
          'Processing was cancelled.'
        );
      }

      this.updateProgress(80, 'Saving PDF...');

      // Save the PDF
      const cleanedPdfBytes = await sourcePdf.save({
        useObjectStreams: true,
        addDefaultPage: false,
      });

      // Create blob from the Uint8Array
      const blob = new Blob([new Uint8Array(cleanedPdfBytes)], { type: 'application/pdf' });
      const newSize = cleanedPdfBytes.length;

      this.updateProgress(100, 'Complete!');

      // Generate output filename
      const outputFilename = generateCleanedFilename(file.name);

      return this.createSuccessOutput(blob, outputFilename, {
        pageCount,
        originalSize,
        newSize,
        removedFields,
      });

    } catch (error) {
      return this.createErrorOutput(
        PDFErrorCode.PROCESSING_FAILED,
        'Failed to remove PDF metadata.',
        error instanceof Error ? error.message : 'Unknown error'
      );
    }
  }

  /**
   * Get accepted file types for remove metadata processor
   */
  protected getAcceptedTypes(): string[] {
    return ['application/pdf'];
  }
}

/**
 * Generate a filename for the cleaned PDF
 */
function generateCleanedFilename(originalName: string): string {
  const lastDot = originalName.lastIndexOf('.');
  const baseName = lastDot === -1 ? originalName : originalName.slice(0, lastDot);
  return `${baseName}_no_metadata.pdf`;
}

/**
 * Create a new instance of the remove metadata processor
 */
export function createRemoveMetadataProcessor(): RemoveMetadataProcessor {
  return new RemoveMetadataProcessor();
}

/**
 * Remove metadata from a PDF file (convenience function)
 */
export async function removeMetadata(
  file: File,
  options?: Partial<RemoveMetadataOptions>,
  onProgress?: ProgressCallback
): Promise<ProcessOutput> {
  const processor = createRemoveMetadataProcessor();
  return processor.process(
    {
      files: [file],
      options: options || {},
    },
    onProgress
  );
}
