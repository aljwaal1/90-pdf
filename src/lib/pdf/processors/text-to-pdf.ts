/**
 * Text to PDF Processor
 * Requirements: 5.1
 * 
 * Converts text files (.txt) to PDF with customizable formatting.
 * Uses fontkit and Noto fonts to support all Unicode characters including CJK.
 * Supports direct text input, custom colors, page orientation, and custom page sizes.
 */

import type {
  ProcessInput,
  ProcessOutput,
  ProgressCallback,
} from '@/types/pdf';
import { PDFErrorCode } from '@/types/pdf';
import { BasePDFProcessor } from '../processor';
import { loadPdfLib } from '../loader';
import { withBasePath } from '../../utils/path';
import type { PDFFont } from 'pdf-lib';
import bidiFactory from 'bidi-js';
import { ARABIC_FONT_PATH, ARABIC_SCRIPT, readBundledConversionFont } from '../utils/conversion-fonts';

const bidi = bidiFactory();
const bidiControls = /[\u061C\u200E\u200F\u202A-\u202E\u2066-\u2069]/u;
const ARABIC_DECIMAL_DIGITS = /^[\u0660-\u0669\u06F0-\u06F9]+$/u;

interface LineRun {
  text: string;
  width: number;
  font: PDFFont;
  x: number;
}

/** Return logical runs with visual x positions. Fontkit shapes (but cannot
 * lay out mixed-direction paragraphs); Unicode bidi decides run positions. */
function makeLineRuns(text: string, fontFor: (ch: string) => PDFFont, size: number): {
  runs: LineRun[]; width: number; rtl: boolean;
} {
  const embedding = bidi.getEmbeddingLevels(text);
  const runs: Array<LineRun & { level: number }> = [];
  const runAt: Array<number> = new Array(text.length).fill(-1);
  let index = 0;
  for (const logical of text) {
    const length = logical.length;
    if (!bidiControls.test(logical)) {
      const ch = logical;
      const font = fontFor(ch);
      const level = embedding.levels[index] || 0;
      const last = runs[runs.length - 1];
      if (last && last.font === font && last.level === level) last.text += ch;
      else runs.push({ text: ch, level, width: 0, x: 0, font });
      runAt.fill(runs.length - 1, index, index + length);
    }
    index += length;
  }
  for (const run of runs) {
    // Fontkit treats any Arabic-script standalone run (even digits) as RTL.
    // These glyphs have no joining forms and should remain in numeric order.
    if (!(run.level & 1) && ARABIC_DECIMAL_DIGITS.test(run.text)) {
      run.text = [...run.text].reverse().join('');
    }
    run.width = run.font.widthOfTextAtSize(run.text, size);
  }

  const order = Array.from({ length: text.length }, (_, i) => i);
  for (const [first, last] of bidi.getReorderSegments(text, embedding)) {
    for (let i = first, j = last; i < j; i++, j--) {
      [order[i], order[j]] = [order[j], order[i]];
    }
  }
  let x = 0;
  const seen = new Set<number>();
  for (const logicalIndex of order) {
    const runIndex = runAt[logicalIndex];
    if (runIndex < 0 || seen.has(runIndex)) continue;
    seen.add(runIndex);
    runs[runIndex].x = x;
    x += runs[runIndex].width;
  }
  return { runs, width: x, rtl: Boolean((embedding.paragraphs[0]?.level ?? 0) & 1) };
}

/**
 * Page size presets in points (72 points = 1 inch)
 */
export const TEXT_PAGE_SIZES = {
  A4: { width: 595.28, height: 841.89 },
  LETTER: { width: 612, height: 792 },
  LEGAL: { width: 612, height: 1008 },
  A5: { width: 419.53, height: 595.28 },
  A3: { width: 841.89, height: 1190.55 },
  CUSTOM: { width: 595.28, height: 841.89 },
} as const;

export type TextPageSizeType = keyof typeof TEXT_PAGE_SIZES;

/**
 * Page orientation
 */
export type PageOrientation = 'portrait' | 'landscape';

/**
 * Text color as RGB
 */
export interface TextColor {
  r: number;
  g: number;
  b: number;
}

/**
 * Available font families with their display names and URLs
 */
export const AVAILABLE_FONTS = [
  // Standard PDF fonts (no embedding needed, small file size)
  { id: 'helvetica', name: 'Helvetica (Sans-serif)', type: 'standard' },
  { id: 'times', name: 'Times (Serif)', type: 'standard' },
  { id: 'courier', name: 'Courier (Monospace)', type: 'standard' },
  // Noto fonts for international support
  { id: 'noto-sans', name: 'Noto Sans (Latin/Cyrillic)', type: 'noto', url: 'https://raw.githack.com/googlefonts/noto-fonts/main/hinted/ttf/NotoSans/NotoSans-Regular.ttf' },
  { id: 'noto-sans-sc', name: 'Noto Sans SC (简体中文)', type: 'noto', url: 'https://raw.githack.com/googlefonts/noto-cjk/main/Sans/OTF/SimplifiedChinese/NotoSansCJKsc-Regular.otf' },
  { id: 'noto-sans-tc', name: 'Noto Sans TC (繁體中文)', type: 'noto', url: 'https://raw.githack.com/googlefonts/noto-cjk/main/Sans/OTF/TraditionalChinese/NotoSansCJKtc-Regular.otf' },
  { id: 'noto-sans-jp', name: 'Noto Sans JP (日本語)', type: 'noto', url: 'https://raw.githack.com/googlefonts/noto-cjk/main/Sans/OTF/Japanese/NotoSansCJKjp-Regular.otf' },
  { id: 'noto-sans-kr', name: 'Noto Sans KR (한국어)', type: 'noto', url: 'https://raw.githack.com/googlefonts/noto-cjk/main/Sans/OTF/Korean/NotoSansCJKkr-Regular.otf' },
  { id: 'noto-sans-arabic', name: 'Noto Sans Arabic (العربية)', type: 'noto', url: ARABIC_FONT_PATH },
  { id: 'noto-sans-hebrew', name: 'Noto Sans Hebrew (עברית)', type: 'noto', url: 'https://raw.githack.com/googlefonts/noto-fonts/main/hinted/ttf/NotoSansHebrew/NotoSansHebrew-Regular.ttf' },
  { id: 'noto-sans-thai', name: 'Noto Sans Thai (ไทย)', type: 'noto', url: 'https://raw.githack.com/googlefonts/noto-fonts/main/hinted/ttf/NotoSansThai/NotoSansThai-Regular.ttf' },
  { id: 'noto-sans-devanagari', name: 'Noto Sans Devanagari (हिन्दी)', type: 'noto', url: 'https://raw.githack.com/googlefonts/noto-fonts/main/unhinted/ttf/NotoSansDevanagari/NotoSansDevanagari-Regular.ttf' },
] as const;

export type FontId = typeof AVAILABLE_FONTS[number]['id'];

/**
 * Text to PDF options
 */
export interface TextToPDFOptions {
  /** Page size preset */
  pageSize: TextPageSizeType;
  /** Custom page width (when pageSize is CUSTOM) */
  customWidth?: number;
  /** Custom page height (when pageSize is CUSTOM) */
  customHeight?: number;
  /** Page orientation */
  orientation: PageOrientation;
  /** Selected font ID */
  fontId: FontId;
  /** Font size in points */
  fontSize: number;
  /** Line height multiplier */
  lineHeight: number;
  /** Text color */
  textColor: TextColor;
  /** Page margins in points */
  margin: {
    top: number;
    right: number;
    bottom: number;
    left: number;
  };
  /** Whether to preserve line breaks */
  preserveLineBreaks: boolean;
  /** Whether to wrap long lines */
  wrapLines: boolean;
  /** Direct text input (alternative to file upload) */
  directText?: string;
}

/**
 * Default options
 */
const DEFAULT_OPTIONS: TextToPDFOptions = {
  pageSize: 'A4',
  orientation: 'portrait',
  fontId: 'helvetica',
  fontSize: 12,
  lineHeight: 1.5,
  textColor: { r: 0, g: 0, b: 0 },
  margin: {
    top: 72,
    right: 72,
    bottom: 72,
    left: 72,
  },
  preserveLineBreaks: true,
  wrapLines: true,
};

/**
 * Font cache (in-memory)
 */
const fontCache: Map<string, ArrayBuffer> = new Map();

/**
 * IndexedDB font cache
 */
const DB_NAME = 'pdfcraft-fonts';
const DB_VERSION = 1;
const STORE_NAME = 'fonts';

async function openFontDB(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onerror = () => reject(request.error);
    request.onsuccess = () => resolve(request.result);
    request.onupgradeneeded = (event) => {
      const db = (event.target as IDBOpenDBRequest).result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME);
      }
    };
  });
}

async function getCachedFontFromDB(fontId: string): Promise<ArrayBuffer | null> {
  try {
    const db = await openFontDB();
    return new Promise((resolve, reject) => {
      const transaction = db.transaction(STORE_NAME, 'readonly');
      const store = transaction.objectStore(STORE_NAME);
      const request = store.get(fontId);
      request.onsuccess = () => resolve(request.result || null);
      request.onerror = () => reject(request.error);
    });
  } catch {
    return null;
  }
}

async function saveFontToDB(fontId: string, fontBuffer: ArrayBuffer): Promise<void> {
  try {
    const db = await openFontDB();
    return new Promise((resolve, reject) => {
      const transaction = db.transaction(STORE_NAME, 'readwrite');
      const store = transaction.objectStore(STORE_NAME);
      const request = store.put(fontBuffer, fontId);
      request.onsuccess = () => resolve();
      request.onerror = () => reject(request.error);
    });
  } catch {
    // Ignore IndexedDB errors
  }
}

/**
 * Load font from URL with caching (memory + IndexedDB)
 */
async function loadFont(fontId: string, url: string): Promise<ArrayBuffer> {
  // Check memory cache first
  if (fontCache.has(fontId)) {
    return fontCache.get(fontId)!;
  }

  // Check IndexedDB cache
  const cachedFont = await getCachedFontFromDB(fontId);
  if (cachedFont) {
    fontCache.set(fontId, cachedFont);
    return cachedFont;
  }

  // Fetch from URL
  const response = await fetch(url.startsWith('/') ? withBasePath(url) : url);

  if (!response.ok) {
    throw new Error(`Failed to load font: ${fontId}`);
  }

  const buffer = await response.arrayBuffer();

  // Cache in memory and IndexedDB
  fontCache.set(fontId, buffer);
  await saveFontToDB(fontId, buffer);

  return buffer;
}

/**
 * Convert hex color to RGB
 */
export function hexToRgb(hex: string): TextColor {
  const result = /^#?([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i.exec(hex);
  return result
    ? {
      r: parseInt(result[1], 16) / 255,
      g: parseInt(result[2], 16) / 255,
      b: parseInt(result[3], 16) / 255,
    }
    : { r: 0, g: 0, b: 0 };
}

/**
 * Text to PDF Processor
 */
export class TextToPDFProcessor extends BasePDFProcessor {
  async process(
    input: ProcessInput,
    onProgress?: ProgressCallback
  ): Promise<ProcessOutput> {
    this.reset();
    this.onProgress = onProgress;

    const { files, options } = input;
    const pdfOptions: TextToPDFOptions = {
      ...DEFAULT_OPTIONS,
      ...(options as Partial<TextToPDFOptions>),
      margin: { ...DEFAULT_OPTIONS.margin, ...(options.margin as Partial<TextToPDFOptions['margin']>) },
    };

    const hasDirectText = pdfOptions.directText && pdfOptions.directText.trim().length > 0;

    if (files.length < 1 && !hasDirectText) {
      return this.createErrorOutput(
        PDFErrorCode.INVALID_OPTIONS,
        'At least 1 text file or direct text input is required.',
        `Received ${files.length} file(s) and no direct text.`
      );
    }

    try {
      this.updateProgress(5, 'Loading PDF library...');

      const pdfLib = await loadPdfLib();

      if (this.checkCancelled()) {
        return this.createErrorOutput(
          PDFErrorCode.PROCESSING_CANCELLED,
          'Processing was cancelled.'
        );
      }

      this.updateProgress(10, 'Reading text...');

      let combinedText = '';
      if (hasDirectText) {
        combinedText = pdfOptions.directText!;
      } else {
        for (const file of files) {
          const text = await file.text();
          combinedText += text + '\n\n';
        }
      }

      this.updateProgress(20, 'Loading font...');

      const pdfDoc = await pdfLib.PDFDocument.create();

      // Get selected font config
      const fontConfig = AVAILABLE_FONTS.find(f => f.id === pdfOptions.fontId) || AVAILABLE_FONTS[0];

      let font: Awaited<ReturnType<typeof pdfDoc.embedFont>>;

      if (fontConfig.type === 'standard') {
        // Use standard PDF fonts (no embedding, small file size)
        const standardFontMap: Record<string, keyof typeof pdfLib.StandardFonts> = {
          'helvetica': 'Helvetica',
          'times': 'TimesRoman',
          'courier': 'Courier',
        };
        const standardFontName = standardFontMap[fontConfig.id] || 'Helvetica';
        font = await pdfDoc.embedFont(pdfLib.StandardFonts[standardFontName]);
      } else {
        // Load Noto font with fontkit
        const fontkit = await import('@pdf-lib/fontkit');
        pdfDoc.registerFontkit(fontkit.default || fontkit);

        this.updateProgress(30, 'Downloading font...');
        const fontBytes = await loadFont(fontConfig.id, (fontConfig as { url: string }).url);

        this.updateProgress(40, 'Embedding font...');
        font = await pdfDoc.embedFont(fontBytes, { subset: fontConfig.id === 'noto-sans-arabic' });
      }

      let arabic = fontConfig.id === 'noto-sans-arabic' ? font : undefined;
      if (!arabic && ARABIC_SCRIPT.test(combinedText)) {
        const fontkit = await import('@pdf-lib/fontkit');
        pdfDoc.registerFontkit(fontkit.default || fontkit);
        arabic = await pdfDoc.embedFont(await readBundledConversionFont(ARABIC_FONT_PATH), { subset: true });
      }
      const fallback = fontConfig.id === 'helvetica' ? font : await pdfDoc.embedFont(pdfLib.StandardFonts.Helvetica);
      const fonts = [...new Set([font, ...(arabic ? [arabic] : []), fallback])];
      const coverage = new Map(fonts.map(item => [item, new Set(item.getCharacterSet())]));
      const fontFor = (ch: string) => {
        const ordered = arabic && ARABIC_SCRIPT.test(ch) ? [arabic, ...fonts] : fonts;
        const result = ordered.find(item => coverage.get(item)!.has(ch.codePointAt(0)!));
        if (!result) throw new Error('Some characters are not supported by the selected fonts. Choose a font for this script.');
        return result;
      };

      this.updateProgress(50, 'Creating PDF pages...');

      await this.createPdfFromText(pdfDoc, combinedText, pdfOptions, fontFor, pdfLib);

      this.updateProgress(90, 'Saving PDF...');

      const pdfBytes = await pdfDoc.save({ useObjectStreams: true });
      const blob = new Blob([new Uint8Array(pdfBytes)], { type: 'application/pdf' });

      this.updateProgress(100, 'Complete!');

      const outputFilename = hasDirectText ? 'from_text.pdf' : this.generateOutputFilename(files);

      return this.createSuccessOutput(blob, outputFilename, {
        pageCount: pdfDoc.getPageCount(),
        fileCount: hasDirectText ? 0 : files.length,
      });

    } catch (error) {
      if (this.checkCancelled()) return this.createErrorOutput(PDFErrorCode.PROCESSING_CANCELLED, 'Processing was cancelled.');
      return this.createErrorOutput(
        PDFErrorCode.PROCESSING_FAILED,
        'Failed to convert text to PDF.',
        error instanceof Error ? error.message : 'Unknown error'
      );
    }
  }

  private async createPdfFromText(
    pdfDoc: Awaited<ReturnType<typeof loadPdfLib>>['PDFDocument'] extends { create(): Promise<infer T> } ? T : never,
    text: string,
    options: TextToPDFOptions,
    fontFor: (ch: string) => PDFFont,
    pdfLib: Awaited<ReturnType<typeof loadPdfLib>>
  ): Promise<void> {
    let pageWidth: number;
    let pageHeight: number;

    if (options.pageSize === 'CUSTOM' && options.customWidth && options.customHeight) {
      pageWidth = options.customWidth;
      pageHeight = options.customHeight;
    } else {
      const baseSize = TEXT_PAGE_SIZES[options.pageSize] || TEXT_PAGE_SIZES.A4;
      pageWidth = baseSize.width;
      pageHeight = baseSize.height;
    }

    if (options.orientation === 'landscape') {
      [pageWidth, pageHeight] = [pageHeight, pageWidth];
    }

    const margin = options.margin;
    const fontSize = options.fontSize;
    const lineHeight = fontSize * options.lineHeight;
    const textColor = options.textColor;
    const textWidth = pageWidth - margin.left - margin.right;

    if (![pageWidth, pageHeight, fontSize, lineHeight, ...Object.values(margin)].every(Number.isFinite)
      || pageWidth <= 0 || pageHeight <= 0 || fontSize <= 0 || lineHeight <= 0
      || Object.values(margin).some(value => value < 0)
      || textWidth <= 0 || pageHeight - margin.top - margin.bottom < fontSize) {
      throw new Error('Page size, margins, or font size leaves no room to draw text.');
    }

    const normalized = text.replace(/\r\n?/g, '\n').replace(/\t/g, '    ');
    const paragraphs = options.preserveLineBreaks
      ? normalized.split('\n') : [normalized.replace(/\s+/gu, ' ').trim()];
    let page = pdfDoc.addPage([pageWidth, pageHeight]);
    let y = pageHeight - margin.top - fontSize;
    const layout = (value: string) => makeLineRuns(value, fontFor, fontSize);
    const color = pdfLib.rgb(textColor.r, textColor.g, textColor.b);

    const drawLine = (value: string) => {
      if (y < margin.bottom) {
        page = pdfDoc.addPage([pageWidth, pageHeight]);
        y = pageHeight - margin.top - fontSize;
      }
      if (value) {
        const line = layout(value);
        const startX = line.rtl ? Math.max(margin.left, pageWidth - margin.right - line.width) : margin.left;
        for (const run of line.runs) {
          page.drawText(run.text, { x: startX + run.x, y, size: fontSize, font: run.font, color });
        }
      }
      y -= lineHeight;
    };

    for (const paragraph of paragraphs) {
      if (this.checkCancelled()) throw new Error('Processing was cancelled.');
      if (!options.wrapLines || !paragraph.trim()) {
        drawLine(paragraph.trimEnd());
        continue;
      }

      let line = '';
      for (const token of paragraph.match(/\s+|\S+/gu) ?? []) {
        if (layout(line + token).width <= textWidth) {
          line += token;
          continue;
        }
        if (line.trimEnd()) drawLine(line.trimEnd());
        line = '';
        if (!token.trim()) continue;
        if (layout(token).width <= textWidth) {
          line = token;
          continue;
        }

        // A single unbroken word can still overflow on phones/small pages.
        const chunks = typeof Intl.Segmenter === 'function'
          ? Array.from(new Intl.Segmenter(undefined, { granularity: 'grapheme' }).segment(token), item => item.segment)
          : Array.from(token);
        for (const chunk of chunks) {
          if (line && layout(line + chunk).width > textWidth) {
            drawLine(line);
            line = chunk;
          } else {
            line += chunk;
          }
        }
      }
      if (line.trimEnd()) drawLine(line.trimEnd());
    }
  }

  private generateOutputFilename(files: File[]): string {
    if (files.length === 1) {
      const baseName = files[0].name.replace(/\.[^/.]+$/, '');
      return `${baseName}.pdf`;
    }
    return `text_${files.length}_files.pdf`;
  }

  protected getAcceptedTypes(): string[] {
    return ['text/plain', '.txt'];
  }
}

export function createTextToPDFProcessor(): TextToPDFProcessor {
  return new TextToPDFProcessor();
}

export async function textToPDF(
  files: File[],
  options?: Partial<TextToPDFOptions>,
  onProgress?: ProgressCallback
): Promise<ProcessOutput> {
  const processor = createTextToPDFProcessor();
  return processor.process(
    {
      files,
      options: options || {},
    },
    onProgress
  );
}
