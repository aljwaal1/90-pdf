import type { ProcessInput, ProcessOutput, ProgressCallback } from '@/types/pdf';
import { PDFErrorCode } from '@/types/pdf';
import { BasePDFProcessor } from '../processor';
import { loadPdfjs } from '../loader';
import { extractTables } from './extract-tables';
import { textToPDF, type TextToPDFOptions } from './text-to-pdf';
import { readFileAsUint8Array } from './ocr';
import { escapeHtml, sanitizeDocumentHtml } from '../utils/safe-document-html';

export type PortableConversionMode = 'pdf-to-html' | 'pdf-to-txt' | 'pdf-to-csv' | 'html-to-pdf';

const MAX_SOURCE_HTML_BYTES = 5 * 1024 * 1024;

type PdfjsLoadingTask = ReturnType<Awaited<ReturnType<typeof loadPdfjs>>['getDocument']>;

export function documentTextToHtml(name: string, pages: string[]): string {
  const sections = pages.map((page, i) =>
    `<section aria-label="Page ${i + 1}" data-page="${i + 1}"><div dir="auto">${escapeHtml(page)}</div></section>`
  ).join('\n');
  return `<!doctype html>
<html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'">
<title>${escapeHtml(name)}</title><style>
html{font-family:system-ui,sans-serif;color-scheme:light dark}body{max-width:72ch;margin:auto;padding:1rem}
section{margin:.75rem 0 1.5rem;padding-block-end:.75rem;border-block-end:1px solid GrayText}
section div{white-space:pre-wrap;overflow-wrap:anywhere;line-height:1.55}
</style></head><body><main>${sections}</main></body></html>`;
}

export class PortableConversionProcessor extends BasePDFProcessor {
  constructor(private readonly mode: PortableConversionMode) { super(); }

  async process(input: ProcessInput, onProgress?: ProgressCallback): Promise<ProcessOutput> {
    this.reset();
    this.onProgress = onProgress;
    if (input.files.length !== 1) {
      return this.createErrorOutput(PDFErrorCode.INVALID_OPTIONS, 'Select one input file.');
    }
    const file = input.files[0];
    const htmlInput = this.mode === 'html-to-pdf';
    if (htmlInput ? !/\.html?$/i.test(file.name) : !/\.pdf$/i.test(file.name) && file.type !== 'application/pdf') {
      return this.createErrorOutput(PDFErrorCode.FILE_TYPE_INVALID, htmlInput ? 'Select an HTML file.' : 'Select a PDF file.');
    }
    if (this.mode === 'pdf-to-csv') {
      return extractTables(file, { ...input.options, format: 'csv', includePageNumbers: false }, onProgress);
    }

    let task: PdfjsLoadingTask | undefined;
    try {
      if (htmlInput) {
        if (file.size > MAX_SOURCE_HTML_BYTES) {
          return this.createErrorOutput(PDFErrorCode.FILE_TOO_LARGE, 'HTML source exceeds 5 MiB. Split it before conversion.');
        }
        const content = sanitizeDocumentHtml(new TextDecoder().decode(await readFileAsUint8Array(file)), 'text');
        if (!content.trim()) {
          return this.createErrorOutput(PDFErrorCode.PROCESSING_FAILED, 'The HTML document contains no readable text.');
        }
        const result = await textToPDF([], {
          ...(input.options as Partial<TextToPDFOptions>), directText: content,
        }, onProgress);
        if (!result.success) return result;
        return { ...result, filename: file.name.replace(/\.html?$/i, '') + '.pdf',
          metadata: { ...result.metadata, representation: 'text-only' } };
      }

      this.updateProgress(5, 'Loading PDF…');
      const engine = await loadPdfjs();
      task = engine.getDocument({ data: await readFileAsUint8Array(file) });
      const pdf = await task.promise;
      const pages: string[] = [];
      for (let i = 1; i <= pdf.numPages; i++) {
        if (this.checkCancelled()) {
          return this.createErrorOutput(PDFErrorCode.PROCESSING_CANCELLED, 'Processing was cancelled.');
        }
        const page = await pdf.getPage(i);
        try {
          const content = await page.getTextContent();
          let whole = '';
          for (const item of content.items) {
            if (!('str' in item)) continue;
            const prev = whole.slice(-1);
            if (item.str && prev && !/\s/u.test(prev) && !/^\s/u.test(item.str)) whole += ' ';
            whole += item.str;
            if (item.hasEOL) whole += '\n';
          }
          pages.push(whole.trim());
        } finally {
          page.cleanup();
        }
        this.updateProgress(Math.round(i / pdf.numPages * 85 + 10), `Page ${i} / ${pdf.numPages}`);
      }

      if (!pages.some(Boolean)) {
        return this.createErrorOutput(PDFErrorCode.PROCESSING_FAILED,
          'No readable text was found. Run OCR first for scanned files.');
      }

      const name = file.name.replace(/\.pdf$/i, '');
      const html = this.mode === 'pdf-to-html';
      const content = html ? documentTextToHtml(name, pages) : pages.join('\n\n\f\n\n');
      this.updateProgress(100, 'Complete!');
      return this.createSuccessOutput(
        new Blob([content], { type: html ? 'text/html;charset=utf-8' : 'text/plain;charset=utf-8' }),
        name + (html ? '.html' : '.txt'),
        { pageCount: pages.length, representation: 'extracted-text' },
      );
    } catch (error) {
      return this.createErrorOutput(
        PDFErrorCode.PROCESSING_FAILED, 'Could not convert this document.',
        error instanceof Error ? error.message : undefined,
      );
    } finally {
      try { await task?.destroy(); } catch { /* release is best effort */ }
    }
  }
}

export function createPortableConversionProcessor(mode: PortableConversionMode) {
  return new PortableConversionProcessor(mode);
}
