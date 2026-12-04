/**
 * Batch Barcode Injector Processor
 * 
 * Implements bulk QR code or Barcode generation and injection into specific PDF coordinates.
 */

import type {
  ProcessInput,
  ProcessOutput,
  ProgressCallback,
} from '@/types/pdf';
import { PDFErrorCode } from '@/types/pdf';
import { BasePDFProcessor } from '../processor';
import { loadPdfLib } from '../loader';

export interface BatchBarcodeOptions {
  barcodeType: 'qr' | 'code128';
  value: string;
  x: number;
  y: number;
  width: number;
  height: number;
  pages: 'all' | 'first' | 'last' | number[];
  barcodeImages?: string[]; // array of base64 PNGs matching pages/files
}

const DEFAULT_OPTIONS: BatchBarcodeOptions = {
  barcodeType: 'qr',
  value: 'https://pdfcraft.org',
  x: 50,
  y: 50,
  width: 80,
  height: 80,
  pages: 'all',
};

/**
 * Export the module geometry, not an image canvas. QR quiet zones and Code
 * 128 checksum/stop modules come from the standard encoder; the PDF
 * retains crisp modules at any zoom and can be generated without a DOM.
 */
export async function encodeBarcode(type: BatchBarcodeOptions['barcodeType'], value: string) {
  if (typeof value !== 'string' || value.trim().length === 0 || value.length > 1800) {
    throw new Error('Empty or oversized barcode value.');
  }
  if (type !== 'qr' && type !== 'code128') throw new Error('Unsupported barcode type.');
  if (type === 'code128' && !/^[\x20-\x7e]{1,120}$/.test(value)) {
    throw new Error('Code 128 requires 1–120 printable ASCII characters.');
  }
  const { default: bwip } = await import('bwip-js/browser');
  // The default object's raw() returns module data. The similarly named
  // ESM named export "raw" is a different barcode symbology.
  const [symbol] = bwip.raw({ bcid: type === 'qr' ? 'qrcode' : 'code128', text: value });
  const rectangles: Array<{ x: number; y: number; w: number; h: number }> = [];
  if (type === 'qr' && 'pixs' in symbol) {
    const quiet = 4;
    for (let row = 0; row < symbol.pixy; row++) {
      let col = 0;
      while (col < symbol.pixx) {
        if (!symbol.pixs[row * symbol.pixx + col]) {
          col++;
          continue;
        }
        const start = col++;
        while (col < symbol.pixx && symbol.pixs[row * symbol.pixx + col]) col++;
        rectangles.push({
          x: quiet + start,
          y: quiet + symbol.pixy - row - 1,
          w: col - start,
          h: 1,
        });
      }
    }
    return { type, rectangles, width: symbol.pixx + 2 * quiet, height: symbol.pixy + 2 * quiet };
  }
  if (type === 'code128' && 'sbs' in symbol) {
    const quiet = 10;
    let x = quiet;
    symbol.sbs.forEach((width, index) => {
      if (index % 2 === 0) rectangles.push({ x, y: 1, w: width, h: 18 });
      x += width;
    });
    return { type, rectangles, width: x + quiet, height: 20 };
  }
  throw new Error('Unexpected barcode symbol data.');
}

export class BatchBarcodeInjectorProcessor extends BasePDFProcessor {
  async process(
    input: ProcessInput,
    onProgress?: ProgressCallback
  ): Promise<ProcessOutput> {
    this.reset();
    this.onProgress = onProgress;

    const { files, options } = input;
    const barcodeOptions: BatchBarcodeOptions = {
      ...DEFAULT_OPTIONS,
      ...(options as Partial<BatchBarcodeOptions>),
    };

    if (files.length !== 1) {
      return this.createErrorOutput(
        PDFErrorCode.INVALID_OPTIONS,
        'Please upload exactly one PDF file.'
      );
    }

    const file = files[0];

    try {
      this.updateProgress(10, 'Loading PDF document...');
      const pdfLib = await loadPdfLib();
      
      const fileBytes = await file.arrayBuffer();
      const pdfDoc = await pdfLib.PDFDocument.load(fileBytes);
      const pages = pdfDoc.getPages();
      const totalPages = pages.length;

      const { x, y, width, height, value, barcodeType, barcodeImages } = barcodeOptions;
      if (![x, y, width, height].every(Number.isFinite) || x < 0 || y < 0 || width <= 0 || height <= 0) {
        return this.createErrorOutput(PDFErrorCode.INVALID_OPTIONS, 'Enter a finite position and positive dimensions.');
      }

      let targetPages: number[];
      if (barcodeOptions.pages === 'all') {
        targetPages = pdfDoc.getPageIndices();
      } else if (barcodeOptions.pages === 'first') {
        targetPages = [0];
      } else if (barcodeOptions.pages === 'last') {
        targetPages = [totalPages - 1];
      } else if (Array.isArray(barcodeOptions.pages)) {
        targetPages = [...new Set(barcodeOptions.pages)];
      } else {
        targetPages = [];
      }
      if (!targetPages.length || targetPages.some(page => !Number.isInteger(page) || page < 0 || page >= totalPages)) {
        return this.createErrorOutput(PDFErrorCode.INVALID_PAGE_RANGE, 'Select one or more existing pages.');
      }
      for (const index of targetPages) {
        const box = pages[index].getCropBox();
        if (x + width > box.width || y + height > box.height) {
          return this.createErrorOutput(PDFErrorCode.INVALID_OPTIONS, `Barcode is outside page ${index + 1}.`);
        }
      }

      this.updateProgress(25, 'Generating a machine-readable barcode...');
      const images: import('pdf-lib').PDFImage[] = [];
      let encoded: Awaited<ReturnType<typeof encodeBarcode>> | undefined;
      try {
        if (barcodeImages?.length) {
          if (barcodeImages.length !== 1 && barcodeImages.length !== targetPages.length) {
            return this.createErrorOutput(PDFErrorCode.INVALID_OPTIONS, 'Provide one barcode image or an image for every selected page.');
          }
          for (const image of barcodeImages) {
            const base64 = image.replace(/^data:image\/png;base64,/i, '');
            images.push(await pdfDoc.embedPng(Uint8Array.from(atob(base64), c => c.charCodeAt(0))));
          }
        } else {
          encoded = await encodeBarcode(barcodeType, value);
        }
      } catch {
        return this.createErrorOutput(PDFErrorCode.INVALID_OPTIONS,
          'The supplied barcode value or PNG could not be encoded. For Code 128 use printable ASCII.');
      }
      const { rgb, rectangle, fill, pushGraphicsState, popGraphicsState, setFillingColor } = pdfLib;
      const white = rgb(1, 1, 1);
      const black = rgb(0, 0, 0);

      for (let idx = 0; idx < targetPages.length; idx++) {
        if (this.checkCancelled()) {
          return this.createErrorOutput(PDFErrorCode.PROCESSING_CANCELLED, 'Processing was cancelled.');
        }
        const pageIdx = targetPages[idx];
        this.updateProgress(40 + idx / targetPages.length * 52, `Adding barcode to page ${pageIdx + 1}...`);
        const page = pages[pageIdx];
        const crop = page.getCropBox();
        const originX = crop.x + x;
        const originY = crop.y + y;

        page.drawRectangle({ x: originX, y: originY, width, height, color: white });
        if (images.length > 0) {
          const image = images[images.length === 1 ? 0 : idx];
          const size = image.scaleToFit(width, height);
          page.drawImage(image, {
            x: originX + (width - size.width) / 2,
            y: originY + (height - size.height) / 2,
            ...size,
          });
        } else if (encoded) {
          const size = encoded.width / encoded.height;
          const renderedWidth = encoded.type === 'qr' ? Math.min(width, height * size) : width;
          const renderedHeight = encoded.type === 'qr' ? renderedWidth / size : height;
          const left = originX + (width - renderedWidth) / 2;
          const bottom = originY + (height - renderedHeight) / 2;
          const sx = renderedWidth / encoded.width;
          const sy = renderedHeight / encoded.height;
          page.pushOperators(pushGraphicsState(), setFillingColor(black));
          for (const r of encoded.rectangles) {
            page.pushOperators(rectangle(left + r.x * sx, bottom + r.y * sy, r.w * sx, r.h * sy));
          }
          page.pushOperators(fill(), popGraphicsState());
        }
      }

      this.updateProgress(95, 'Saving modified PDF document...');
      const pdfBytes = await pdfDoc.save({ useObjectStreams: true });
      const blob = new Blob([new Uint8Array(pdfBytes)], { type: 'application/pdf' });

      this.updateProgress(100, 'Complete!');

      return this.createSuccessOutput(blob, `${file.name.replace(/\.pdf$/i, '')}_barcoded.pdf`, {
        pageCount: totalPages,
        injectedCount: targetPages.length,
      });

    } catch (error) {
      return this.createErrorOutput(
        PDFErrorCode.PROCESSING_FAILED,
        'Failed to inject barcodes.',
        error instanceof Error ? error.message : 'Unknown error'
      );
    }
  }

  protected getAcceptedTypes(): string[] {
    return ['application/pdf'];
  }
}

export function createBatchBarcodeInjectorProcessor(): BatchBarcodeInjectorProcessor {
  return new BatchBarcodeInjectorProcessor();
}

export async function injectBatchBarcodes(
  files: File[],
  options?: Partial<BatchBarcodeOptions>,
  onProgress?: ProgressCallback
): Promise<ProcessOutput> {
  const processor = createBatchBarcodeInjectorProcessor();
  return processor.process({ files, options: options || {} }, onProgress);
}
