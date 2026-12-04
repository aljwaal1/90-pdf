import { Blob as NodeBlob, File as NodeFile } from 'node:buffer';
import { describe, expect, it, vi } from 'vitest';
import { PDFArray, PDFDict, PDFDocument, PDFName, PDFString } from 'pdf-lib';
import forge from 'node-forge';
import { flattenPDF } from '@/lib/pdf/processors/flatten';
import { removeMetadata } from '@/lib/pdf/processors/remove-metadata';
import { removeAnnotations } from '@/lib/pdf/processors/remove-annotations';
import { removeBlankPages } from '@/lib/pdf/processors/remove-blank-pages';
import { createSplitEveryNPages, parsePageRanges, splitPDF } from '@/lib/pdf/processors/split';
import { organizePDF } from '@/lib/pdf/processors/organize';
import { isVisuallyBlank, measurePageInk } from '@/lib/pdf/utils/blank-page';
import { extractSignatures, validatePdfSignatures, validateSignature } from '@/lib/pdf/processors/validate-signature';
import { CertCryptorProcessor } from '@/lib/pdf/processors/cert-cryptor';
import { CompressPDFProcessor } from '@/lib/pdf/processors/compress';
import { SanitizePDFProcessor } from '@/lib/pdf/processors/sanitize';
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

vi.mock('@/lib/pdf/pymupdf-loader', () => ({ loadPyMuPDF: vi.fn().mockResolvedValue(null) }));

const n = PDFName.of;
async function input(doc: PDFDocument, name = 'مستند.PDF') {
  return new File([new Uint8Array(await doc.save())], name, { type: 'application/pdf' });
}
async function documentFrom(blob: Blob) {
  return PDFDocument.load(await blob.arrayBuffer(), { updateMetadata: false });
}

describe('PDF engines verify actual output', () => {
  it('rejects fractional ranges, supports Arabic ranges, and emits ordered multiparts', async () => {
    const source = await PDFDocument.create();
    for (const width of [100, 200, 300]) source.addPage([width, 450]);
    const file = await input(source);
    expect(createSplitEveryNPages(10, 0)).toEqual([]);
    expect(parsePageRanges('١–٢،۳,1junk,2.1,4', 3)).toEqual([{ start: 1, end: 2 }, { start: 3, end: 3 }]);
    const rejected = await splitPDF(file, { ranges: [{ start: 1, end: 1.8 }] });
    expect(rejected.error?.code).toBe(PDFErrorCode.INVALID_PAGE_RANGE);
    const result = await splitPDF(file, { ranges: [{ start: 2, end: 3 }, { start: 1, end: 1 }] });
    expect(result.success, JSON.stringify(result.error)).toBe(true);
    expect(result.metadata?.outputFiles).toEqual(['مستند_part1_pages_2-3.pdf', 'مستند_part2_page_1.pdf']);
    expect(Array.isArray(result.result)).toBe(true);
    const [partA, partB] = await Promise.all((result.result as Blob[]).map(documentFrom));
    expect(partA.getPages().map(page => page.getWidth())).toEqual([200, 300]);
    expect(partB.getPages().map(page => page.getWidth())).toEqual([100]);
    const sequence = await organizePDF(file, [3, 1, 3]);
    const reordered = await documentFrom(sequence.result as Blob);
    expect(reordered.getPages().map(page => page.getWidth())).toEqual([300, 100, 300]);
  });

  it('removes explicit blank pages only once and keeps real page dimensions', async () => {
    const source = await PDFDocument.create();
    for (const width of [100, 200, 300]) source.addPage([width, 450]);
    const file = await input(source);
    const result = await removeBlankPages(file, { explicitPagesToRemove: [2, 2] });
    expect(result.success, JSON.stringify(result.error)).toBe(true);
    expect(result.metadata?.blankPagesRemoved).toBe(1);
    expect(result.filename).toBe('مستند_no_blanks.pdf');
    expect((await documentFrom(result.result as Blob)).getPages().map(page => page.getWidth()))
      .toEqual([100, 300]);
    const bad = await removeBlankPages(file, { explicitPagesToRemove: [0, 4] });
    expect(bad.error?.code).toBe(PDFErrorCode.INVALID_PAGE_RANGE);
  });

  it('never classifies a uniform colored page or a sparse mark as blank', () => {
    const make = (red: number, green: number, blue: number) => ({
      width: 32, height: 32,
      data: new Uint8ClampedArray(Array.from({ length: 1024 }, () => [red, green, blue, 255]).flat()),
    });
    const white = make(255, 255, 255);
    expect(isVisuallyBlank(measurePageInk(white), 99, false)).toBe(true);
    expect(isVisuallyBlank(measurePageInk(white), 99, true)).toBe(false);
    expect(isVisuallyBlank(measurePageInk(make(5, 5, 5)), 99, false)).toBe(false);
    expect(isVisuallyBlank(measurePageInk(make(255, 205, 0)), 99, false)).toBe(false);
    white.data.set([0, 0, 0, 255], 4 * 500);
    expect(isVisuallyBlank(measurePageInk(white), 99, false)).toBe(false);
  });

  it('removes only the selected annotation types and preserves working form widgets', async () => {
    const source = await PDFDocument.create();
    const page = source.addPage();
    const field = source.getForm().createTextField('recipient');
    field.setText('Keep me');
    field.addToPage(page, { x: 30, y: 30, width: 100, height: 20 });
    for (const subtype of ['Text', 'Highlight', 'Link']) {
      const dict = source.context.obj({ Subtype: n(subtype), Rect: [50, 50, 90, 90] });
      if (subtype === 'Text') dict.set(n('Contents'), PDFString.of('private-unlinked-comment'));
      page.node.addAnnot(source.context.register(dict));
    }
    const original = await input(source);
    const output = await removeAnnotations(original, { removeComments: true });
    expect(output.success, JSON.stringify(output.error)).toBe(true);
    expect(output.metadata?.removedCount).toBe(1);
    const result = await documentFrom(output.result as Blob);
    const annots = result.getPage(0).node.lookup(n('Annots'), PDFArray);
    const types = annots.asArray().map(item => result.context.lookup(item, PDFDict).lookup(n('Subtype'), PDFName).decodeText());
    expect(types).toEqual(['Widget', 'Highlight', 'Link']);
    expect(result.getForm().getTextField('recipient').getText()).toBe('Keep me');
    expect(result.context.enumerateIndirectObjects().some(([, obj]) => obj.toString().includes('private-unlinked-comment')))
      .toBe(false);
  });

  it('fully removes selected ID and XMP streams from output, including the dates', async () => {
    const source = await PDFDocument.create();
    source.addPage();
    source.setAuthor('private author');
    source.setCreationDate(new Date('2020-01-02T03:04:05Z'));
    const stream = source.context.flateStream('<metadata>private-xmp-content</metadata>', { Type: n('Metadata'), Subtype: n('XML') });
    const streamRef = source.context.register(stream);
    source.catalog.set(n('Metadata'), streamRef);
    const output = await removeMetadata(await input(source));
    expect(output.success, JSON.stringify(output.error)).toBe(true);
    const result = await documentFrom(output.result as Blob);
    expect(result.context.trailerInfo.Info).toBeUndefined();
    expect(result.catalog.has(n('Metadata'))).toBe(false);
    expect(result.context.lookup(streamRef)).toBeUndefined();
    expect(output.metadata?.removedFields).toContain('creationDate');
  });

  it('flattens real form contents without leaving the editable widget', async () => {
    const source = await PDFDocument.create();
    const page = source.addPage();
    const field = source.getForm().createTextField('number');
    field.setText('ACCOUNT 123');
    field.addToPage(page, { x: 30, y: 30, width: 120, height: 24 });
    const output = await flattenPDF(await input(source), { flattenForms: true });
    expect(output.success, JSON.stringify(output.error)).toBe(true);
    const result = await documentFrom(output.result as Blob);
    expect(result.getForm().getFields()).toHaveLength(0);
    expect(result.getPage(0).node.Annots()?.size() ?? 0).toBe(0);
    expect(result.getPage(0).node.Resources()?.lookup(n('XObject'), PDFDict).keys()).toHaveLength(1);
  });

  it('validates compressed PDF output instead of accepting empty or page-dropping worker bytes', async () => {
    const source = await PDFDocument.create();
    for (const width of [210, 220]) source.addPage([width, 310]).drawText('Synthetic text');
    const original = new File([new Uint8Array(await source.save({ useObjectStreams: false }))], 'orig.pdf', { type: 'application/pdf' });
    const good = (await source.save({ useObjectStreams: true })).buffer;
    let returned: ArrayBufferLike = good;
    let silence = false;
    let signalStarted: () => void = () => undefined;
    class FixtureWorker {
      onmessage?: (message: { data: unknown }) => void;
      postMessage() {
        signalStarted();
        if (!silence) queueMicrotask(() => this.onmessage?.({
          data: { status: 'success', pdfBytes: returned, compressedSize: 1 },
        }));
      }
      terminate() {}
    }
    const previousWorker = globalThis.Worker;
    vi.stubGlobal('Worker', FixtureWorker);
    try {
      const processor = new CompressPDFProcessor();
      const options = { algorithm: 'standard', optimizeImages: false };
      const result = await processor.process({ files: [original], options });
      expect(result.success, JSON.stringify(result.error)).toBe(true);
      expect(result.metadata?.compressedSize).toBe((result.result as Blob).size);
      expect((await documentFrom(result.result as Blob)).getPages().map(p => p.getWidth())).toEqual([210, 220]);

      const damaged = await PDFDocument.create();
      damaged.addPage([210, 310]);
      returned = (await damaged.save()).buffer;
      const invalid = await processor.process({ files: [original], options });
      expect(invalid.success).toBe(false);
      expect(invalid.error?.details).toContain('number of pages');

      silence = true;
      const started = new Promise<void>(resolve => { signalStarted = resolve; });
      const inFlight = processor.process({ files: [original], options });
      await started;
      processor.cancel();
      expect((await inFlight).error?.code).toBe(PDFErrorCode.PROCESSING_CANCELLED);
    } finally {
      vi.stubGlobal('Worker', previousWorker);
    }
  });

  it('unlinks script actions and attachment streams without deleting page text', async () => {
    const source = await PDFDocument.create();
    const page = source.addPage();
    page.drawText('Unchanged original text');
    const scriptMarker = 'synthetic-only-callback';
    const action = source.context.register(source.context.obj({ S: n('JavaScript'), JS: PDFString.of(scriptMarker) }));
    source.catalog.set(n('OpenAction'), action);
    const embeddedStream = source.context.register(source.context.flateStream('synthetic attachment'));
    const fs = source.context.register(source.context.obj({
      Type: n('Filespec'), EF: source.context.obj({ F: embeddedStream }),
    }));
    page.node.addAnnot(source.context.register(source.context.obj({
      Subtype: n('FileAttachment'), FS: fs, Rect: [5, 5, 15, 15],
    })));
    const output = await new SanitizePDFProcessor().process({
      files: [await input(source)], options: { flattenForms: false },
    });
    expect(output.success, JSON.stringify(output.error)).toBe(true);
    const result = await documentFrom(output.result as Blob);
    expect(result.catalog.has(n('OpenAction'))).toBe(false);
    expect(result.context.lookup(action)).toBeUndefined();
    expect(result.context.lookup(embeddedStream)).toBeUndefined();
    expect(result.getPage(0).node.Contents()).toBeDefined();
    expect(result.getPage(0).node.Annots()?.size() ?? 0).toBe(0);
  });

  it('outputs a decorative seal without claiming certification, signature, encryption', async () => {
    const source = await PDFDocument.create();
    source.addPage([140, 180]);
    const processor = new CertCryptorProcessor();
    const file = await input(source);
    const out = await processor.process({ files: [file], options: {} });
    expect(out.success, JSON.stringify(out.error)).toBe(true);
    expect(out.metadata).toMatchObject({ signed: false, certified: false, encrypted: false });
    expect(out.filename).toBe('مستند_sealed.pdf');
    const produced = await documentFrom(out.result as Blob);
    expect(produced.getPageCount()).toBe(1);
    expect(produced.getPage(0).node.Contents()).toBeDefined();
    expect(extractSignatures(new Uint8Array(await (out.result as Blob).arrayBuffer()))).toHaveLength(0);
    const unsupported = await processor.process({ files: [file], options: { encryptWithCert: true } });
    expect(unsupported.error?.code).toBe(PDFErrorCode.INVALID_OPTIONS);
  });

  it('validates a real RSA CMS signature and refuses a change to any signed bytes', async () => {
    const pair = forge.pki.rsa.generateKeyPair(2048);
    const certificate = forge.pki.createCertificate();
    certificate.publicKey = pair.publicKey;
    certificate.serialNumber = '0103';
    certificate.setSubject([{ name: 'commonName', value: '90 PDF Synthetic Test' }]);
    certificate.setIssuer([{ name: 'commonName', value: '90 PDF Synthetic Test' }]);
    certificate.validity.notBefore = new Date('2020-01-01T00:00:00Z');
    certificate.validity.notAfter = new Date('2100-01-01T00:00:00Z');
    certificate.sign(pair.privateKey, forge.md.sha256.create());
    const pfx = forge.pkcs12.toPkcs12Asn1(pair.privateKey, [certificate], 'only-fixture', { algorithm: '3des' });
    const binary = forge.asn1.toDer(pfx).getBytes();
    const p12 = Uint8Array.from(binary, c => c.charCodeAt(0));
    const source = await PDFDocument.create();
    source.addPage().drawText('A synthetic signed document');
    const certFile = new File([p12], 'synthetic.pfx', { type: 'application/x-pkcs12' });
    const output = await new CertCryptorProcessor().process({
      files: [await input(source), certFile], options: { pfxPassword: 'only-fixture' },
    });
    expect(output.success, JSON.stringify(output.error)).toBe(true);
    expect(output.metadata).toMatchObject({ signed: true, certified: false, encrypted: false });
    const signed = new Uint8Array(await (output.result as Blob).arrayBuffer());
    const results = await validatePdfSignatures(signed, certificate);
    expect(results).toHaveLength(1);
    expect(results[0]).toMatchObject({ isValid: true, isTrusted: true, coverageStatus: 'full' });
    const signature = extractSignatures(signed)[0];
    const tampered = signed.slice();
    tampered[20] ^= 1;
    const rejected = validateSignature(signature, tampered, certificate);
    expect(rejected.isValid).toBe(false);
    expect(rejected.isTrusted).toBe(false);
    const incremental = new Uint8Array([...signed, 0x20, 0x0a]);
    const partial = await validatePdfSignatures(incremental, certificate);
    expect(partial[0]).toMatchObject({ coverageStatus: 'partial' });
  });
});
