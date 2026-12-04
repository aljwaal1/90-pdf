import "./blob-compat";
import JSZip from 'jszip';
import { PDFDocument } from 'pdf-lib';
import { describe, expect, it, vi } from 'vitest';
import { executeStudioExport, executeStudioOperation, getToolExecutionType } from '@/components/studio/studio-processors';
import { passStudioToolFile, takeStudioToolFile } from '@/components/studio/studio-transfer';

vi.mock('@/lib/pdf/processors/pdf-to-image', () => ({
  PDFToImageProcessor: class {
    cancel() {}
    async process({ options }: {options: {format: string}}) {
      // Tiny JPEG marker-only test payloads keep focus on the Studio wrapper's
      // output identity/packaging instead of pretending to test rasterization.
      const bytes = new Uint8Array([255, 216, 255, 217]);
      if (options.format !== 'jpeg') throw new Error('Expected JPEG options');
      const blobs = [new Blob([bytes]), new Blob([bytes, new Uint8Array([1])])];
      return { result: blobs, filename: 'صورة_pages.jpg', success: true };
    }
  },
}));

async function documentFile(name: string, widths: number[]): Promise<globalThis.File> {
  const d = await PDFDocument.create();
  widths.forEach((v) => d.addPage([v, 350]));
  return new File([new Uint8Array(await d.save())], name);
}


describe('Studio processor routing and outputs', () => {
  it('sends unsupported interactive or source-format tools to their dedicated route', () => {
    for (const id of ['edit-pdf', 'split-pdf', 'redact-pdf', 'word-to-pdf', 'image-to-pdf', 'view-metadata']) {
      expect(getToolExecutionType(id)).toBe('navigate');
    }
    expect(getToolExecutionType('alternate-merge')).toBe('append');
    expect(getToolExecutionType('pdf-to-jpg')).toBe('export');
  });

  it('interleaves actual PDF pages and retains the original untouched', async () => {
    const source = await documentFile('مستند.pdf', [286, 348]);
    const addition = await documentFile('other.pdf', [456, 567]);
    const result = await executeStudioOperation(source, 'alternate-merge', { additionalFiles: [addition] });
    const output = await PDFDocument.load(await result.arrayBuffer());
    expect(output.getPages().map((page) => page.getWidth())).toEqual([286, 456, 348, 567]);
    expect((await PDFDocument.load(await source.arrayBuffer())).getPageCount()).toBe(2);
  });

  it('puts every page output in a genuine ZIP archive with its correct extension', async () => {
    const source = await documentFile('مستند.pdf', [280, 320]);
    const output = await executeStudioExport(source, 'pdf-to-jpg', { format: 'png' });
    expect(output.filename).toMatch(/\.zip$/);
    const archive = await JSZip.loadAsync(await output.blob.arrayBuffer());
    const names = Object.keys(archive.files);
    expect(names).toHaveLength(2);
    expect(names.every(name => name.endsWith('.jpg'))).toBe(true);
    expect((await archive.file(names[0])?.async('uint8array'))?.slice(0, 2)).toEqual(new Uint8Array([255, 216]));
    expect((await archive.file(names[1])?.async('uint8array'))?.length).toBe(5);
  });

  it('passes edited bytes once and only to the compatible tool target', async () => {
    const source = await documentFile('مستند.pdf', [286]);
    passStudioToolFile('edit-pdf', source);
    expect(takeStudioToolFile('ocr-pdf')).toBeNull();
    expect(takeStudioToolFile('edit-pdf')).toBe(source);
    expect(takeStudioToolFile('edit-pdf')).toBeNull();
  });
});
