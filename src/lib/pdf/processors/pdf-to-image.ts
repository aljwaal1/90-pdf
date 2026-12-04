/**
 * PDF to Image Processor
 * Requirements: 5.1
 * 
 * Converts PDF pages to images (JPG, PNG, WebP, BMP, TIFF).
 * Uses pdfjs-dist for rendering PDF pages to canvas.
 */

import type {
  ProcessInput,
  ProcessOutput,
  ProgressCallback,
} from '@/types/pdf';
import { PDFErrorCode } from '@/types/pdf';
import { BasePDFProcessor } from '../processor';
import { loadPdfjs } from '../loader';
import { encodeMultiPageTIFF } from './pdf-to-tiff';

/**
 * Supported output image formats
 */
export type ImageFormat = 'png' | 'jpg' | 'jpeg' | 'webp' | 'bmp' | 'tiff';

/**
 * Page layout preset types
 */
export type PageLayoutPreset = '1x1' | '2x1' | '1x2' | '2x2' | '3x3' | 'custom';

/**
 * Page layout options for combining multiple pages into one image
 */
export interface PageLayoutOptions {
  /** Layout preset or 'custom' for manual configuration */
  preset: PageLayoutPreset;
  /** Number of columns (pages per row) */
  columns: number;
  /** Number of rows (pages per column) */
  rows: number;
  /** Skip first page (treat as cover) - renders first page alone */
  skipFirstPage: boolean;
}

/**
 * PDF to Image options
 */
export interface PDFToImageOptions {
  /** Output image format */
  format: ImageFormat;
  /** Image quality (0-1) for lossy formats like JPEG/WebP */
  quality: number;
  /** Scale factor for rendering (1 = 72 DPI, 2 = 144 DPI, etc.) */
  scale: number;
  /** Specific pages to convert (empty = all pages) */
  pages: number[];
  /** Background color for transparent PDFs (hex color) */
  backgroundColor: string;
  /** Page layout options for combining pages */
  pageLayout: PageLayoutOptions;
}

/**
 * Default page layout options
 */
const DEFAULT_PAGE_LAYOUT: PageLayoutOptions = {
  preset: '1x1',
  columns: 1,
  rows: 1,
  skipFirstPage: false,
};

/**
 * Default options
 */
const DEFAULT_OPTIONS: PDFToImageOptions = {
  format: 'png',
  quality: 0.92,
  scale: 2, // 144 DPI
  pages: [], // All pages
  backgroundColor: '#ffffff',
  pageLayout: DEFAULT_PAGE_LAYOUT,
};

/**
 * MIME types for each format
 */
const FORMAT_MIME_TYPES: Record<ImageFormat, string> = {
  png: 'image/png',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  webp: 'image/webp',
  bmp: 'image/bmp',
  tiff: 'image/tiff',
};

/**
 * File extensions for each format
 */
const FORMAT_EXTENSIONS: Record<ImageFormat, string> = {
  png: '.png',
  jpg: '.jpg',
  jpeg: '.jpg',
  webp: '.webp',
  bmp: '.bmp',
  tiff: '.tiff',
};


const MAX_CANVAS_PIXELS = 16_000_000;
const MAX_CANVAS_EDGE = 8192;

function assertCanvasSize(width: number, height: number): void {
  if (
    !Number.isInteger(width) || !Number.isInteger(height) ||
    width < 1 || height < 1 || width > MAX_CANVAS_EDGE ||
    height > MAX_CANVAS_EDGE || width * height > MAX_CANVAS_PIXELS
  ) {
    throw new Error('Image exceeds the canvas limit. Reduce DPI or pages per image.');
  }
}

/** Encode BITMAPINFOHEADER with padded bottom-up BGR scanlines. */
export function encodeBMP(width: number, height: number, rgba: Uint8ClampedArray): ArrayBuffer {
  assertCanvasSize(width, height);
  if (rgba.length !== width * height * 4) throw new Error('Incomplete bitmap pixels.');
  const stride = Math.ceil(width * 3 / 4) * 4;
  const bytes = new ArrayBuffer(54 + stride * height);
  const view = new DataView(bytes);
  view.setUint16(0, 0x4d42, true); // BM
  view.setUint32(2, bytes.byteLength, true);
  view.setUint32(10, 54, true);
  view.setUint32(14, 40, true);
  view.setInt32(18, width, true);
  view.setInt32(22, height, true);
  view.setUint16(26, 1, true);
  view.setUint16(28, 24, true);
  view.setUint32(34, stride * height, true);
  const buffer = new Uint8Array(bytes);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const input = (y * width + x) * 4;
      const output = 54 + (height - y - 1) * stride + x * 3;
      const opacity = rgba[input + 3] / 255;
      const channel = (i: number) => Math.round(rgba[input + i] * opacity + 255 * (1 - opacity));
      buffer[output] = channel(2);
      buffer[output + 1] = channel(1);
      buffer[output + 2] = channel(0);
    }
  }
  return bytes;
}

async function encodeCanvas(canvas: HTMLCanvasElement, { format, scale, quality }: PDFToImageOptions): Promise<Blob> {
  const mimeType = FORMAT_MIME_TYPES[format];
  if (format === 'bmp') {
    const { width, height } = canvas;
    const context = canvas.getContext('2d');
    if (!context) throw new Error('Canvas 2D context unavailable.');
    return new Blob([encodeBMP(width, height, context.getImageData(0, 0, width, height).data)], { type: mimeType });
  }
  if (format === 'tiff') {
    return new Blob([encodeMultiPageTIFF([canvas], { dpi: Math.round(scale * 72), colorMode: 'color' })], { type: mimeType });
  }
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (!blob?.size) reject(new Error('Failed to create image blob.'));
      // WebView falls back to PNG for unsupported encoders. Never rename that PNG.
      else if (blob.type !== mimeType) reject(new Error(`The device cannot encode ${format.toUpperCase()} images.`));
      else resolve(blob);
    }, mimeType, format === 'jpg' || format === 'jpeg' || format === 'webp' ? quality : undefined);
  });
}


/**
 * PDF to Image Processor
 * Converts PDF pages to images using pdfjs-dist for rendering.
 */
export class PDFToImageProcessor extends BasePDFProcessor {
  /**
   * Process PDF and convert to images
   */
  async process(
    input: ProcessInput,
    onProgress?: ProgressCallback
  ): Promise<ProcessOutput> {
    this.reset();
    this.onProgress = onProgress;

    const { files, options } = input;
    const imageOptions: PDFToImageOptions = {
      ...DEFAULT_OPTIONS,
      ...(options as Partial<PDFToImageOptions>),
      pageLayout: { ...DEFAULT_PAGE_LAYOUT, ...(options.pageLayout as Partial<PageLayoutOptions>) },
    };
    const { columns, rows } = imageOptions.pageLayout;
    if (!Object.hasOwn(FORMAT_MIME_TYPES, imageOptions.format) ||
      !Number.isFinite(imageOptions.scale) || imageOptions.scale <= 0 ||
      !Number.isInteger(columns) || !Number.isInteger(rows) ||
      columns < 1 || rows < 1 || columns * rows > 36) {
      return this.createErrorOutput(PDFErrorCode.INVALID_OPTIONS, 'Invalid image format, scale, or grid.');
    }

    // Validate we have exactly 1 PDF file
    if (files.length !== 1) {
      return this.createErrorOutput(
        PDFErrorCode.INVALID_OPTIONS,
        'Please provide exactly one PDF file.',
        `Received ${files.length} file(s).`
      );
    }

    const file = files[0];

    // Validate file type
    if (!file.type.includes('pdf') && !file.name.toLowerCase().endsWith('.pdf')) {
      return this.createErrorOutput(
        PDFErrorCode.FILE_TYPE_INVALID,
        'Invalid file type. Please upload a PDF file.',
        `Received: ${file.type || 'unknown'}`
      );
    }

    let loadingTask: ReturnType<Awaited<ReturnType<typeof loadPdfjs>>['getDocument']> | undefined;
    try {
      this.updateProgress(5, 'Loading PDF library...');

      const pdfjs = await loadPdfjs();

      if (this.checkCancelled()) {
        return this.createErrorOutput(
          PDFErrorCode.PROCESSING_CANCELLED,
          'Processing was cancelled.'
        );
      }

      this.updateProgress(10, 'Loading PDF document...');

      // Load the PDF document
      const arrayBuffer = await file.arrayBuffer();
      loadingTask = pdfjs.getDocument({ data: arrayBuffer });
      const pdf = await loadingTask.promise;
      const totalPages = pdf.numPages;

      // Determine which pages to convert
      const requestedPages = imageOptions.pages ?? [];
      const pagesToConvert = requestedPages.length > 0
        ? requestedPages.filter(p => Number.isInteger(p) && p >= 1 && p <= totalPages)
        : Array.from({ length: totalPages }, (_, i) => i + 1);

      if (pagesToConvert.length === 0) {
        return this.createErrorOutput(
          PDFErrorCode.INVALID_PAGE_RANGE,
          'No valid pages to convert.',
          `PDF has ${totalPages} pages.`
        );
      }

      this.updateProgress(15, `Converting ${pagesToConvert.length} page(s)...`);

      const images: Blob[] = [];
      const layout = imageOptions.pageLayout;
      const pagesPerImage = layout.columns * layout.rows;
      const isSinglePage = pagesPerImage === 1;

      if (isSinglePage) {
        // Single page mode (original behavior)
        const progressPerPage = 80 / pagesToConvert.length;

        for (let i = 0; i < pagesToConvert.length; i++) {
          if (this.checkCancelled()) {
            return this.createErrorOutput(
              PDFErrorCode.PROCESSING_CANCELLED,
              'Processing was cancelled.'
            );
          }

          const pageNum = pagesToConvert[i];
          const pageProgress = 15 + (i * progressPerPage);

          this.updateProgress(
            pageProgress,
            `Converting page ${pageNum} of ${totalPages}...`
          );

          try {
            const imageBlob = await this.renderPageToImage(
              pdf,
              pageNum,
              imageOptions
            );
            images.push(imageBlob);
          } catch (error) {
            return this.createErrorOutput(
              PDFErrorCode.PROCESSING_FAILED,
              `Failed to convert page ${pageNum}.`,
              error instanceof Error ? error.message : 'Unknown error'
            );
          }
        }
      } else {
        // Grid layout mode - combine multiple pages into one image
        const skipFirst = layout.skipFirstPage;
        const pageGroups: number[][] = [];

        let startIndex = 0;
        if (skipFirst && pagesToConvert.length > 0) {
          // First page is rendered alone (cover page)
          pageGroups.push([pagesToConvert[0]]);
          startIndex = 1;
        }

        // Group remaining pages according to grid layout
        for (let i = startIndex; i < pagesToConvert.length; i += pagesPerImage) {
          const group: number[] = [];
          for (let j = 0; j < pagesPerImage && (i + j) < pagesToConvert.length; j++) {
            group.push(pagesToConvert[i + j]);
          }
          pageGroups.push(group);
        }

        const progressPerGroup = 80 / pageGroups.length;

        for (let i = 0; i < pageGroups.length; i++) {
          if (this.checkCancelled()) {
            return this.createErrorOutput(
              PDFErrorCode.PROCESSING_CANCELLED,
              'Processing was cancelled.'
            );
          }

          const group = pageGroups[i];
          const groupProgress = 15 + (i * progressPerGroup);

          if (group.length === 1) {
            // Single page - use standard rendering
            this.updateProgress(
              groupProgress,
              `Converting page ${group[0]}...`
            );
            try {
              const imageBlob = await this.renderPageToImage(
                pdf,
                group[0],
                imageOptions
              );
              images.push(imageBlob);
            } catch (error) {
              return this.createErrorOutput(
                PDFErrorCode.PROCESSING_FAILED,
                `Failed to convert page ${group[0]}.`,
                error instanceof Error ? error.message : 'Unknown error'
              );
            }
          } else {
            // Multiple pages - use grid rendering
            const pageRange = `${group[0]}-${group[group.length - 1]}`;
            this.updateProgress(
              groupProgress,
              `Converting pages ${pageRange}...`
            );
            try {
              const imageBlob = await this.renderGridPagesToImage(
                pdf,
                group,
                layout.columns,
                layout.rows,
                imageOptions
              );
              images.push(imageBlob);
            } catch (error) {
              return this.createErrorOutput(
                PDFErrorCode.PROCESSING_FAILED,
                `Failed to convert pages ${pageRange}.`,
                error instanceof Error ? error.message : 'Unknown error'
              );
            }
          }
        }
      }

      this.updateProgress(95, 'Finalizing...');

      // Generate output
      const baseName = file.name.replace(/\.pdf$/i, '');
      const ext = FORMAT_EXTENSIONS[imageOptions.format];
      const layoutSuffix = !isSinglePage ? `_${layout.columns}x${layout.rows}` : '';

      if (images.length === 1) {
        // Single image output
        this.updateProgress(100, 'Complete!');
        return this.createSuccessOutput(
          images[0],
          `${baseName}${layoutSuffix}${ext}`,
          { pageCount: 1, format: imageOptions.format, layout }
        );
      } else {
        // Multiple images output
        this.updateProgress(100, 'Complete!');
        return this.createSuccessOutput(
          images,
          `${baseName}${layoutSuffix}_pages${ext}`,
          { pageCount: images.length, format: imageOptions.format, layout }
        );
      }

    } catch (error) {
      console.error('[PDFToImage] Failed to convert PDF to images:', error);
      return this.createErrorOutput(
        PDFErrorCode.PROCESSING_FAILED,
        'Failed to convert PDF to images.',
        error instanceof Error ? error.message : 'Unknown error'
      );
    } finally {
      try { await loadingTask?.destroy?.(); } catch { /* release is best effort */ }
    }
  }

  /**
   * Render a single PDF page to an image blob
   */
  private async renderPageToImage(
    pdf: Awaited<ReturnType<Awaited<ReturnType<typeof loadPdfjs>>['getDocument']>['promise']>,
    pageNum: number,
    options: PDFToImageOptions
  ): Promise<Blob> {
    const page = await pdf.getPage(pageNum);
    const viewport = page.getViewport({ scale: options.scale });

    const width = Math.ceil(viewport.width);
    const height = Math.ceil(viewport.height);
    assertCanvasSize(width, height);
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    try {
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('Failed to get canvas context.');
      await page.render({
        canvasContext: ctx,
        viewport,
        background: options.backgroundColor,
      }).promise;
      return await encodeCanvas(canvas, options);
    } finally {
      canvas.width = 0;
      canvas.height = 0;
      page.cleanup?.();
    }
  }

  /**
   * Render multiple PDF pages in a grid layout to a single image blob
   */
  private async renderGridPagesToImage(
    pdf: Awaited<ReturnType<Awaited<ReturnType<typeof loadPdfjs>>['getDocument']>['promise']>,
    pageNums: number[],
    columns: number,
    rows: number,
    options: PDFToImageOptions
  ): Promise<Blob> {
    // Get all pages and their viewports
    const pages: Array<{ page: Awaited<ReturnType<typeof pdf.getPage>>; viewport: { width: number; height: number }; }> = [];

    for (const pageNum of pageNums) {
      const page = await pdf.getPage(pageNum);
      const viewport = page.getViewport({ scale: options.scale });
      pages.push({ page, viewport });
    }

    const cellWidth = Math.ceil(Math.max(...pages.map(({ viewport }) => viewport.width)));
    const cellHeight = Math.ceil(Math.max(...pages.map(({ viewport }) => viewport.height)));
    const canvasWidth = cellWidth * columns;
    const canvasHeight = cellHeight * rows;
    assertCanvasSize(canvasWidth, canvasHeight);

    const canvas = document.createElement('canvas');
    canvas.width = canvasWidth;
    canvas.height = canvasHeight;
    const pageCanvas = document.createElement('canvas');
    try {
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('Failed to get canvas context.');
      ctx.fillStyle = options.backgroundColor;
      ctx.fillRect(0, 0, canvasWidth, canvasHeight);

      // PDF.js paints the entire render canvas background. Rendering all pages
      // directly onto the grid would erase earlier cells on every iteration.
      for (let i = 0; i < pages.length; i++) {
        const { page, viewport } = pages[i];
        pageCanvas.width = Math.ceil(viewport.width);
        pageCanvas.height = Math.ceil(viewport.height);
        const pageCtx = pageCanvas.getContext('2d');
        if (!pageCtx) throw new Error('Failed to get page canvas context.');
        await page.render({
          canvasContext: pageCtx,
          viewport: page.getViewport({ scale: options.scale }),
          background: options.backgroundColor,
        }).promise;
        const x = (i % columns) * cellWidth + Math.floor((cellWidth - pageCanvas.width) / 2);
        const y = Math.floor(i / columns) * cellHeight + Math.floor((cellHeight - pageCanvas.height) / 2);
        ctx.drawImage(pageCanvas, x, y);
      }
      return await encodeCanvas(canvas, options);
    } finally {
      for (const { page } of pages) page.cleanup?.();
      pageCanvas.width = pageCanvas.height = 0;
      canvas.width = canvas.height = 0;
    }
  }
}

/**
 * Create a new instance of the PDF to image processor
 */
export function createPDFToImageProcessor(): PDFToImageProcessor {
  return new PDFToImageProcessor();
}

/**
 * Convert PDF to images (convenience function)
 */
export async function pdfToImages(
  file: File,
  options?: Partial<PDFToImageOptions>,
  onProgress?: ProgressCallback
): Promise<ProcessOutput> {
  const processor = createPDFToImageProcessor();
  return processor.process(
    {
      files: [file],
      options: options || {},
    },
    onProgress
  );
}
