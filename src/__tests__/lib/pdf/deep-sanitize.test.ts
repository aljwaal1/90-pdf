import { Blob as NodeBlob, File as NodeFile } from 'node:buffer';
import { describe, it, expect, vi } from 'vitest';
import { PDFArray, PDFDict, PDFDocument, PDFName } from 'pdf-lib';
import { DeepSanitizeProcessor, createDeepSanitizeProcessor, deepSanitizePDF } from '@/lib/pdf/processors/deep-sanitize';
import { PDFErrorCode } from '@/types/pdf';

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

const n = PDFName.of;
async function fixture(layered = false) {
  const doc = await PDFDocument.create();
  const page = doc.addPage();
  doc.setAuthor('PRIVATE-AUTHOR');
  const xml = doc.context.register(doc.context.flateStream('<xml>PRIVATE-XML</xml>', {
    Type: n('Metadata'), Subtype: n('XML'),
  }));
  doc.catalog.set(n('Metadata'), xml);
  const piece = doc.context.register(doc.context.obj({ Timestamp: doc.context.obj('PRIVATE-EDITOR-DATA') }));
  page.node.set(n('PieceInfo'), piece);
  const annot = doc.context.register(doc.context.obj({ Subtype: n('Text'), Rect: [10, 10, 25, 30] }));
  page.node.addAnnot(annot);
  if (layered) doc.catalog.set(n('OCProperties'), doc.context.obj({ OCGs: [] }));
  const file = new File([new Uint8Array(await doc.save())], 'sample.pdf', { type: 'application/pdf' });
  return { file, refs: [xml, piece, annot] };
}

describe('DeepSanitizeProcessor', () => {
  it('creates a deep sanitizer and validates input', async () => {
    const processor = createDeepSanitizeProcessor();
    expect(processor).toBeInstanceOf(DeepSanitizeProcessor);
    expect((await processor.process({ files: [], options: {} })).error?.code).toBe(PDFErrorCode.INVALID_OPTIONS);
  });

  it('removes metadata, per-page editor caches and annotations from the output object table', async () => {
    const { file, refs } = await fixture();
    const result = await deepSanitizePDF(file, {
      stripMetadata: true, stripPieceInfo: true, stripAnnotations: true,
    });
    expect(result.success, JSON.stringify(result.error)).toBe(true);
    expect(result.filename).toBe('sample_sanitized.pdf');
    const pdf = await PDFDocument.load(await (result.result as Blob).arrayBuffer(), { updateMetadata: false });
    expect(pdf.getPageCount()).toBe(1);
    expect(pdf.context.trailerInfo.Info).toBeUndefined();
    expect(pdf.catalog.has(n('Metadata'))).toBe(false);
    expect(pdf.getPage(0).node.has(n('PieceInfo'))).toBe(false);
    expect(pdf.getPage(0).node.lookupMaybe(n('Annots'), PDFArray)).toBeUndefined();
    for (const ref of refs) expect(pdf.context.lookup(ref)).toBeUndefined();
  });

  it('never removes layer controls alone or silently reveals hidden layers', async () => {
    const { file } = await fixture(true);
    const rejected = await deepSanitizePDF(file, { stripOcgWatermarks: true });
    expect(rejected.error?.code).toBe(PDFErrorCode.INVALID_OPTIONS);
    const retained = await deepSanitizePDF(file, { stripOcgWatermarks: false });
    expect(retained.success).toBe(true);
    const pdf = await PDFDocument.load(await (retained.result as Blob).arrayBuffer());
    expect(pdf.catalog.lookupMaybe(n('OCProperties'), PDFDict)).toBeDefined();
  });
});
