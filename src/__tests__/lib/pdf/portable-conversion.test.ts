import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { PDFDocument } from 'pdf-lib';
import { describe, expect, it, vi } from 'vitest';
import { createPortableConversionProcessor } from '@/lib/pdf/processors/portable-conversion';
import { readFileAsUint8Array } from '@/lib/pdf/processors/ocr';
import { sanitizeDocumentHtml } from '@/lib/pdf/utils/safe-document-html';

vi.mock('@/lib/pdf/loader', async (importOriginal) => {
  const original = await importOriginal<typeof import('@/lib/pdf/loader')>();
  return {
    ...original,
    loadPdfjs: async () => {
      const pdfjs = await import('pdfjs-dist');
      pdfjs.GlobalWorkerOptions.workerSrc = pathToFileURL(resolve('node_modules/pdfjs-dist/build/pdf.worker.mjs')).href;
      return pdfjs;
    },
  };
});

async function pdfFile(draw: (doc: PDFDocument) => void) {
  const doc = await PDFDocument.create();
  draw(doc);
  return new File([new Uint8Array(await doc.save())], 'document.pdf', { type: 'application/pdf' });
}

async function convertText(mode: 'pdf-to-html' | 'pdf-to-txt' | 'pdf-to-csv', file: File) {
  const result = await createPortableConversionProcessor(mode).process({ files: [file], options: {} });
  if (!result.success || !result.result || Array.isArray(result.result)) {
    throw new Error(result.error?.details || result.error?.message || 'Missing output');
  }
  return { ...result, text: new TextDecoder().decode(await readFileAsUint8Array(result.result)) };
}

describe('standalone document format conversion', () => {
  it('exports extracted text and escaped HTML from a real two-page PDF', async () => {
    const file = await pdfFile(doc => {
      doc.addPage().drawText('<script>alert(90)</script>');
      doc.addPage().drawText('Page two');
    });
    const text = await convertText('pdf-to-txt', file);
    expect(text.filename).toBe('document.txt');
    expect(text.text).toContain('<script>alert(90)</script>');
    expect(text.text).toContain('Page two');

    const html = await convertText('pdf-to-html', file);
    expect(html.filename).toBe('document.html');
    expect(html.text).not.toContain('<script>');
    expect(html.text).toContain('&lt;script&gt;alert(90)&lt;/script&gt;');
    expect(html.text).toContain('data-page="2"');
  });

  it('fails with no output rather than claiming blank/scanned PDF text was converted', async () => {
    const file = await pdfFile(doc => { doc.addPage(); });
    const result = await createPortableConversionProcessor('pdf-to-txt').process({ files: [file], options: {} });
    expect(result.success).toBe(false);
    expect(result.result).toBeUndefined();
  });

  it('creates real CSV cells with quoted content and safe formula-like text', async () => {
    const file = await pdfFile(doc => {
      const page = doc.addPage();
      page.drawText('Item', { x: 70, y: 680 });
      page.drawText('Amount', { x: 270, y: 680 });
      page.drawText('A, "quoted"', { x: 70, y: 640 });
      page.drawText('=1+1', { x: 270, y: 640 });
      page.drawText('B', { x: 70, y: 600 });
      page.drawText('-8', { x: 270, y: 600 });
    });
    const csv = await convertText('pdf-to-csv', file);
    expect(csv.filename).toBe('document_tables.csv');
    expect(csv.text).toBe(`Item,Amount\r\n"A, ""quoted""",'=1+1\r\nB,-8\r\n`);
  });

  it('turns HTML into a genuine PDF without scripts, images, or remote URLs', async () => {
    const body = '<h1>Invoice</h1><p>Customer</p><script>window.__wrong = true</script><img src="https://invalid.test/pixel"><iframe src="https://invalid.test"></iframe><a href="javascript:alert(1)">Reference</a>';
    expect(sanitizeDocumentHtml(body, 'text')).toBe('Invoice\n\nCustomer\nReference');
    expect(sanitizeDocumentHtml(body, 'html')).toBe('<h1>Invoice</h1><p>Customer</p>Reference');
    const file = new File([body], 'invoice.html', { type: 'text/html' });
    const result = await createPortableConversionProcessor('html-to-pdf').process({ files: [file], options: {} });
    expect(result.success).toBe(true);
    expect(result.filename).toBe('invoice.pdf');
    const bytes = await readFileAsUint8Array(result.result as Blob);
    expect((await PDFDocument.load(bytes)).getPageCount()).toBe(1);
    const text = await convertText('pdf-to-txt', new File([new Uint8Array(bytes)], 'invoice.pdf'));
    expect(text.text).toContain('Invoice');
    expect(text.text).toContain('Reference');
    expect(text.text).not.toMatch(/invalid\.test|window\.__wrong|alert/);
  });
});
