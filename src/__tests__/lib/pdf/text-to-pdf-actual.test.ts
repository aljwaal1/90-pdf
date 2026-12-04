import { execFile } from 'node:child_process';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { promisify } from 'node:util';
import { PDFDocument } from 'pdf-lib';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { textToPDF, type TextToPDFOptions } from '@/lib/pdf/processors/text-to-pdf';
import { readFileAsUint8Array } from '@/lib/pdf/processors/ocr';

const run = promisify(execFile);

async function extractText(bytes: Uint8Array): Promise<string> {
  const temp = await mkdtemp(join(tmpdir(), '90pdf-text-'));
  const document = join(temp, 'output.pdf');
  try {
    await writeFile(document, bytes);
    const { stdout } = await run(process.execPath, ['--input-type=module', '-e', `
        import { readFile } from 'node:fs/promises';
        import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';
        const task = getDocument({ data: new Uint8Array(await readFile(process.argv[1])), useSystemFonts: true });
        try {
          const doc = await task.promise;
          for (let i = 1; i <= doc.numPages; i++) {
            const page = await doc.getPage(i);
            const content = await page.getTextContent();
            process.stdout.write(content.items.map(item => item.str || '').join(' ') + '\\n');
          }
        } finally { await task.destroy(); }
      `, document], { timeout: 15_000 });
    return stdout;
  } finally {
    await rm(temp, { recursive: true, force: true });
  }
}

async function convertText(directText: string, extra: Partial<TextToPDFOptions> = {}) {
  const result = await textToPDF([], { directText, ...extra });
  if (!result.success || !result.result || Array.isArray(result.result)) {
    throw new Error(result.error?.details || result.error?.message || 'Missing PDF');
  }
  return readFileAsUint8Array(result.result);
}

afterEach(() => vi.unstubAllGlobals());

describe('text conversion produces readable PDF documents', () => {
  it('embeds Arabic locally and keeps English and Arabic text extractable by a PDF reader', async () => {
    const font = await readFile('public/fonts/NotoSansArabic-Regular.ttf');
    const fetch = vi.fn(async () => ({
      ok: true,
      arrayBuffer: async () => font.buffer.slice(font.byteOffset, font.byteOffset + font.length),
    }));
    vi.stubGlobal('fetch', fetch);

    const bytes = await convertText('مرحبا بالعالم TEST 102');
    const document = await PDFDocument.load(bytes);
    expect(document.getPageCount()).toBe(1);
    expect(fetch).toHaveBeenCalledOnce();
    expect(fetch).toHaveBeenCalledWith('/fonts/NotoSansArabic-Regular.ttf');
    const extracted = await extractText(bytes);
    expect(extracted).toContain('مرحبا بالعالم');
    expect(extracted).toContain('TEST 102');
  }, 16_000);

  it('breaks long unspaced text and validates page margins', async () => {
    const bytes = await convertText('LONGUNBROKENWORD'.repeat(7), {
      pageSize: 'CUSTOM', customWidth: 75, customHeight: 65,
      margin: { left: 5, right: 5, top: 5, bottom: 5 },
    });
    const output = await PDFDocument.load(bytes);
    expect(output.getPageCount()).toBeGreaterThan(1);
    const invalid = await textToPDF([], {
      directText: 'test', pageSize: 'CUSTOM', customWidth: 12, customHeight: 20,
    });
    expect(invalid.success).toBe(false);
  });
});
