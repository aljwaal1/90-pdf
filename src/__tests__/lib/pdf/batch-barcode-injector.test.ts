import { Blob as NodeBlob, File as NodeFile } from 'node:buffer';
import { describe, it, expect, vi } from 'vitest';
import { PDFDocument } from 'pdf-lib';
import {
  BatchBarcodeInjectorProcessor,
  createBatchBarcodeInjectorProcessor,
  encodeBarcode,
  injectBatchBarcodes,
} from '@/lib/pdf/processors/batch-barcode-injector';
import { PDFErrorCode } from '@/types/pdf';

// jsdom does not expose Blob.arrayBuffer(); copy native bytes into this realm.
class FixtureBlob extends NodeBlob {
  async arrayBuffer() {
    return Uint8Array.from(new Uint8Array(await super.arrayBuffer())).buffer;
  }
}
class FixtureFile extends NodeFile {
  async arrayBuffer() {
    return Uint8Array.from(new Uint8Array(await super.arrayBuffer())).buffer;
  }
}
vi.stubGlobal('Blob', FixtureBlob);
vi.stubGlobal('File', FixtureFile);

async function fixture() {
  const doc = await PDFDocument.create();
  doc.addPage([260, 340]);
  doc.addPage([260, 340]);
  return new File([new Uint8Array(await doc.save())], 'فاتورة.PDF', { type: 'application/pdf' });
}

describe('BatchBarcodeInjectorProcessor', () => {
  it('exposes a fresh processor per operation', () => {
    expect(createBatchBarcodeInjectorProcessor()).toBeInstanceOf(BatchBarcodeInjectorProcessor);
  });

  it('encodes deterministic QR modules with four quiet modules and different Unicode content', async () => {
    const a = await encodeBarcode('qr', 'مستند 123');
    const again = await encodeBarcode('qr', 'مستند 123');
    const b = await encodeBarcode('qr', 'مستند 456');
    expect(a).toEqual(again);
    expect(a.rectangles).not.toEqual(b.rectangles);
    expect(a.width).toBe(a.height);
    expect(a.rectangles.every(r => r.x >= 4 && r.y >= 4 &&
      r.x + r.w <= a.width - 4 && r.y + r.h <= a.height - 4)).toBe(true);
    expect(a.rectangles.some(r => r.x === 4 && r.w === 7 && r.y === a.height - 5)).toBe(true);
  });

  it('encodes a real Code128 stop pattern and quiet zone', async () => {
    const a = await encodeBarcode('code128', '12345678');
    expect(a.rectangles.slice(-4).map(r => r.w)).toEqual([2, 3, 1, 2]); // Stop 2331112
    expect(a.rectangles[0].x).toBe(10);
    expect(a.width - a.rectangles.at(-1)!.x - a.rectangles.at(-1)!.w).toBe(10);
  });

  it('only adds vector geometry to selected pages and preserves the actual PDF', async () => {
    const file = await fixture();
    const out = await injectBatchBarcodes([file], { barcodeType: 'qr', value: 'invoice-4242', pages: [1] });
    expect(out.success, JSON.stringify(out.error)).toBe(true);
    expect(out.metadata?.injectedCount).toBe(1);
    expect(out.filename).toBe('فاتورة_barcoded.pdf');
    const bytes = await (out.result as Blob).arrayBuffer();
    const reloaded = await PDFDocument.load(bytes);
    expect(reloaded.getPageCount()).toBe(2);
    expect(reloaded.getPage(0).node.Contents()).toBeUndefined();
    expect(reloaded.getPage(1).node.Contents()).toBeDefined();
    expect(reloaded.getPage(1).getSize()).toEqual({ width: 260, height: 340 });
  });

  it('fails explicitly rather than drawing a decoration for bad values or placement', async () => {
    const file = await fixture();
    const blank = await injectBatchBarcodes([file], { barcodeType: 'qr', value: '   ' });
    expect(blank.error?.code).toBe(PDFErrorCode.INVALID_OPTIONS);
    const unsupported = await injectBatchBarcodes([file], { barcodeType: 'code128', value: 'عربي' });
    expect(unsupported.error?.code).toBe(PDFErrorCode.INVALID_OPTIONS);
    const badLocation = await injectBatchBarcodes([file], { x: 258, value: 'ABC' });
    expect(badLocation.error?.code).toBe(PDFErrorCode.INVALID_OPTIONS);
  });
});
