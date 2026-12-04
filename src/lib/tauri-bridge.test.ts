import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const invoke = vi.hoisted(() => vi.fn());
vi.mock('@tauri-apps/api/core', () => ({ invoke }));

const saf = vi.hoisted(() => ({
  pick: vi.fn(),
  write: vi.fn(),
  read: vi.fn(),
  length: vi.fn(),
  open: vi.fn(),
  openWrite: vi.fn(),
  metadata: vi.fn(),
  openRead: vi.fn(),
  view: vi.fn(),
  share: vi.fn(),
}));

vi.mock('tauri-plugin-android-fs-api', () => ({
  showSaveFilePicker: saf.pick,
  writeFile: saf.write,
  readFile: saf.read,
  getFileByteLength: saf.length,
  showOpenFilePicker: saf.open,
  openWriteFileStream: saf.openWrite,
  getMetadata: saf.metadata,
  openReadFileStream: saf.openRead,
  showViewFileAppChooser: saf.view,
  showShareFileAppChooser: saf.share,
}));

import {
  getSystemPrinters, openExternalUrl, openFiles, openSavedFile, pickAndroidFiles, printPdfFile,
  readFileBytes, saveBlobFile, saveBlobFileDetailed, saveFile, shareSavedFiles, writeFileBytes,
} from './tauri-bridge';

const DEFAULT_DESTINATION = { uri: 'content://documents/123', documentTopTreeUri: null };

describe('Android SAF persistence and verification', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    vi.stubGlobal('window', { __TAURI_INTERNALS__: {} });
    vi.stubGlobal('navigator', { userAgent: 'Mozilla/5.0 (Linux; Android 15)' });
    saf.pick.mockResolvedValue(DEFAULT_DESTINATION);
    saf.open.mockResolvedValue([]);
    saf.view.mockResolvedValue(undefined);
    saf.share.mockResolvedValue(undefined);
    saf.write.mockResolvedValue(undefined);
    saf.read.mockResolvedValue(new Uint8Array([1, 2, 3, 4]));
    saf.length.mockResolvedValue(4);
  });

  afterEach(() => vi.unstubAllGlobals());

  it('saves through a native content URI and verifies byte length', async () => {
    const bytes = new Uint8Array([1, 2, 3, 4]);
    await expect(saveBlobFile(bytes, 'output.pdf')).resolves.toBe(true);
    expect(saf.pick).toHaveBeenCalledWith('output.pdf', 'application/pdf');
    expect(saf.write).toHaveBeenCalledWith(DEFAULT_DESTINATION, bytes);
    expect(saf.length).toHaveBeenCalledWith(DEFAULT_DESTINATION);
  });

  it('preserves Arabic filenames and permits external view/share only after the save verifies', async () => {
    const bytes = new Uint8Array([37, 80, 68, 70]);
    await expect(openSavedFile('content://other/never-saved')).rejects.toThrow('saved successfully');
    const result = await saveBlobFileDetailed(bytes, 'تقرير ديسمبر.pdf');
    expect(saf.pick).toHaveBeenCalledWith('تقرير ديسمبر.pdf', 'application/pdf');
    expect(result).toEqual({ status: 'saved', destination: DEFAULT_DESTINATION.uri });
    await openSavedFile(DEFAULT_DESTINATION.uri);
    await shareSavedFiles([DEFAULT_DESTINATION.uri, DEFAULT_DESTINATION.uri]);
    expect(saf.view).toHaveBeenCalledWith(DEFAULT_DESTINATION);
    expect(saf.share).toHaveBeenCalledWith([DEFAULT_DESTINATION]);
  });

  it('streams a large output as bounded chunks without passing the entire file to native IPC', async () => {
    const chunks: number[] = [];
    const close = vi.fn();
    const bytes = new Uint8Array(2 * 1024 * 1024 + 17);
    saf.length.mockResolvedValue(bytes.length);
    saf.openWrite.mockResolvedValue(new WritableStream({
      write: (chunk: Uint8Array) => { chunks.push(chunk.byteLength); },
      close,
    }));
    await expect(saveBlobFile(bytes, 'large.pdf')).resolves.toBe(true);
    expect(chunks).toEqual([1024 * 1024, 1024 * 1024, 17]);
    expect(close).toHaveBeenCalledOnce();
    expect(saf.length).toHaveBeenCalledWith(DEFAULT_DESTINATION);
    expect(saf.write).not.toHaveBeenCalled();
  });

  it('opens multiple native SAF files read-only, supports cancellation, and protects the original', async () => {
    const a = { uri: 'content://files/arabic-%D9%85.pdf', documentTopTreeUri: null };
    const b = { uri: 'content://files/other.pdf', documentTopTreeUri: null };
    saf.open.mockResolvedValueOnce([a, b]);
    await expect(openFiles([{ name: 'PDF', extensions: ['pdf'] }])).resolves.toEqual([a.uri, b.uri]);
    expect(saf.open).toHaveBeenCalledWith({ multiple: true, mimeTypes: ['application/pdf'], needWritePermission: false });
    await expect(readFileBytes(a.uri)).resolves.toEqual(new Uint8Array([1, 2, 3, 4]));
    saf.pick.mockResolvedValueOnce(a);
    await expect(saveBlobFile(new Uint8Array([1, 2, 3, 4]), 'copy.pdf')).rejects.toThrow('original');
    expect(saf.write).not.toHaveBeenCalled();
    await expect(openFiles()).resolves.toEqual([]);
  });

  it('does not open unsafe external links', async () => {
    await expect(openExternalUrl('javascript:void(0)')).resolves.toBe(false);
    await expect(openExternalUrl('file:///private.pdf')).resolves.toBe(false);
  });

  it('keeps the picker-provided URI object and its tree metadata native end to end', async () => {
    const selected = {
      uri: 'content://documents/tree/root/document/output',
      documentTopTreeUri: 'content://documents/tree/root',
    };
    saf.pick.mockResolvedValueOnce(selected);
    await expect(saveBlobFile(new Uint8Array([1, 2, 3, 4]), 'output.pdf')).resolves.toBe(true);
    expect(saf.write).toHaveBeenCalledWith(selected, new Uint8Array([1, 2, 3, 4]));
    expect(saf.length).toHaveBeenCalledWith(selected);
    await openSavedFile(selected.uri);
    expect(saf.view).toHaveBeenCalledWith(selected);
  });

  it('requires a one-time destination selection before an Android write', async () => {
    const path = 'content://documents/picker-grant';
    const bytes = new Uint8Array([1, 2, 3, 4]);
    await expect(writeFileBytes(path, bytes)).rejects.toThrow('save picker');
    saf.pick.mockResolvedValueOnce({ uri: path, documentTopTreeUri: null });
    await saveFile('output.pdf');
    await expect(writeFileBytes(path, bytes)).resolves.toBeUndefined();
    await expect(writeFileBytes(path, bytes)).rejects.toThrow('save picker');
    expect(saf.write).toHaveBeenCalledOnce();
  });

  it('does not open a second dialog while a native save is pending', async () => {
    let finish!: (value: null) => void;
    saf.pick.mockImplementationOnce(() => new Promise<null>(resolve => { finish = resolve; }));
    const first = saveBlobFile(new Uint8Array([1, 2, 3, 4]), 'first.pdf');
    await expect(saveBlobFile(new Uint8Array([1, 2, 3, 4]), 'second.pdf')).rejects.toThrow('already in progress');
    await vi.waitFor(() => expect(finish).toBeTypeOf('function'));
    finish(null);
    await expect(first).resolves.toBe(false);
    expect(saf.pick).toHaveBeenCalledOnce();
    expect(saf.write).not.toHaveBeenCalled();
  });

  it('imports Arabic-name SAF files into real File objects, respecting MIME and content size', async () => {
    const source = { uri: 'content://documents/Arabic', documentTopTreeUri: null };
    saf.open.mockResolvedValueOnce([source]);
    saf.metadata.mockResolvedValueOnce({
      type: 'File', name: 'كشف حساب.pdf', byteLength: 4, lastModified: new Date(5000),
      mimeType: 'application/octet-stream',
    });
    const [opened] = await pickAndroidFiles({ accept: ['.pdf', 'application/pdf'] });
    expect(opened).toBeInstanceOf(File);
    expect(opened.name).toBe('كشف حساب.pdf');
    expect(opened.type).toBe('application/pdf');
    expect(opened.size).toBe(4);
    expect(opened.lastModified).toBe(5000);
    expect(saf.read).toHaveBeenCalledWith(source);
    expect(saf.open).toHaveBeenCalledWith({ multiple: false, mimeTypes: ['application/pdf'], needWritePermission: false });
  });

  it('uses a bounded native read stream for large documents and handles the exact output length', async () => {
    const source = { uri: 'content://documents/Large', documentTopTreeUri: null };
    saf.open.mockResolvedValueOnce([source]);
    const chunks = [new Uint8Array(512 * 1024), new Uint8Array(512 * 1024), new Uint8Array([5])];
    const expected = 1024 * 1024 + 1;
    saf.openRead.mockResolvedValue(new ReadableStream({
      start(controller) {
        for (const chunk of chunks) controller.enqueue(chunk);
        controller.close();
      },
    }));
    saf.metadata.mockResolvedValue({
      type: 'File', name: 'Large.pdf', byteLength: expected, lastModified: new Date(),
      mimeType: 'application/pdf',
    });
    const [opened] = await pickAndroidFiles({ accept: ['application/pdf'], maxSize: expected });
    expect(opened.size).toBe(expected);
    expect(saf.openRead).toHaveBeenCalledWith(source, { bufferByteLength: 512 * 1024, signal: undefined });
    expect(saf.read).not.toHaveBeenCalled();
  });

  it('does not open a browser fallback, stat, or read when native selection is cancelled', async () => {
    await expect(pickAndroidFiles()).resolves.toEqual([]);
    expect(saf.open).toHaveBeenCalledOnce();
    expect(saf.metadata).not.toHaveBeenCalled();
    expect(saf.read).not.toHaveBeenCalled();
  });

  it('rejects unusable provider sizes and incomplete reads instead of fabricating a full file', async () => {
    saf.open.mockResolvedValue([{ uri: 'content://documents/Work', documentTopTreeUri: null }]);
    saf.metadata.mockResolvedValue({
      type: 'File', name: 'Work.pdf', byteLength: 7, lastModified: new Date(),
      mimeType: 'application/pdf',
    });
    await expect(pickAndroidFiles({ maxSize: 1 })).rejects.toThrow('size limit');
    expect(saf.read).not.toHaveBeenCalled();
    await expect(pickAndroidFiles()).rejects.toThrow('could not read');
    expect(saf.read).toHaveBeenCalledOnce();
  });

  it('uses the correct MIME type for legacy Word documents', async () => {
    await expect(saveFile('document.doc')).resolves.toBe('content://documents/123');
    expect(saf.pick).toHaveBeenCalledWith('document.doc', 'application/msword');
  });

  it('supports OpenDocument files in the native save picker', async () => {
    await expect(saveFile('report.odt')).resolves.toBe('content://documents/123');
    expect(saf.pick).toHaveBeenCalledWith('report.odt', 'application/vnd.oasis.opendocument.text');
  });

  it('saves Blob data rather than only Uint8Array input', async () => {
    const data = new Blob([new Uint8Array([1, 2, 3, 4])]);
    await expect(saveBlobFile(data, 'output.pdf')).resolves.toBe(true);
    expect(saf.write).toHaveBeenCalledWith(DEFAULT_DESTINATION, new Uint8Array([1, 2, 3, 4]));
  });

  it('does not write after the picker is cancelled', async () => {
    saf.pick.mockResolvedValue(null);
    await expect(saveBlobFile(new Uint8Array([1]), 'output.pdf')).resolves.toBe(false);
    expect(saf.write).not.toHaveBeenCalled();
  });

  it('treats a native picker cancellation exception as cancellation', async () => {
    saf.pick.mockRejectedValue(new Error('User canceled'));
    await expect(saveBlobFile(new Uint8Array([1]), 'output.pdf')).resolves.toBe(false);
    expect(saf.write).not.toHaveBeenCalled();
  });

  it('propagates provider failures instead of silently treating them as cancellation', async () => {
    saf.pick.mockRejectedValue(new Error('Cannot access provider: abortive failure'));
    await expect(saveFile('output.pdf')).rejects.toThrow('abortive failure');
  });

  it('rejects Android reads that are not selected files or content URIs', async () => {
    await expect(readFileBytes('/sdcard/private.pdf'))
      .rejects.toThrow('SAF document URIs');
  });

  it('rejects invalid native picker destinations', async () => {
    saf.pick.mockResolvedValue({ uri: 'file:///storage/emulated/0/output.pdf', documentTopTreeUri: null });
    await expect(saveFile('output.pdf')).rejects.toThrow('document URI');
    expect(saf.write).not.toHaveBeenCalled();
  });

  it('rejects truncated output instead of reporting successful save', async () => {
    saf.length.mockResolvedValue(2);
    await saveFile('output.pdf');
    await expect(writeFileBytes('content://documents/123', new Uint8Array([1, 2, 3, 4])))
      .rejects.toThrow('expected 4');
  });

  it('does not report success when the SAF provider rejects a write', async () => {
    saf.write.mockRejectedValue(new Error('Storage full'));
    await expect(saveBlobFile(new Uint8Array([1, 2, 3, 4]), 'output.pdf'))
      .rejects.toThrow('Storage full');
    expect(saf.length).not.toHaveBeenCalled();
  });

  it('rejects invalid file length responses from the SAF provider', async () => {
    saf.length.mockResolvedValue('unknown');
    await saveFile('output.pdf');
    await expect(writeFileBytes('content://documents/123', new Uint8Array([1, 2, 3, 4])))
      .rejects.toThrow('expected 4');
  });

  it('rejects a numeric string length rather than trusting coercion', async () => {
    saf.length.mockResolvedValue('4');
    await saveFile('output.pdf');
    await expect(writeFileBytes('content://documents/123', new Uint8Array([1, 2, 3, 4])))
      .rejects.toThrow('expected 4');
  });

  it('does not confuse an empty document with a failed save', async () => {
    saf.length.mockResolvedValue(0);
    await saveFile('output.pdf');
    await expect(writeFileBytes('content://documents/123', new Uint8Array()))
      .resolves.toBeUndefined();
  });

  it('reads Android content URIs through the SAF provider', async () => {
    await expect(readFileBytes('content://documents/123'))
      .resolves.toEqual(new Uint8Array([1, 2, 3, 4]));
    expect(saf.read).toHaveBeenCalledWith(DEFAULT_DESTINATION);
  });

  it('normalizes native SAF reads returned as number arrays', async () => {
    saf.read.mockResolvedValue([10, 20, 30]);
    await expect(readFileBytes('content://documents/123'))
      .resolves.toEqual(new Uint8Array([10, 20, 30]));
  });

  it('does not attempt desktop printer discovery on Android', async () => {
    await expect(getSystemPrinters()).resolves.toEqual([]);
  });

  it('rejects invalid Android printing input before invoking the platform', async () => {
    await expect(printPdfFile(new Uint8Array([1, 2, 3])))
      .resolves.toMatchObject({ success: false });
    expect(invoke).not.toHaveBeenCalled();
  });

  it('confirms only the Android print dialog launch and sends actual PDF bytes', async () => {
    const data = Uint8Array.from([37, 80, 68, 70, 45, 50, 46, 48]);
    await expect(printPdfFile(data, 'ignored desktop printer')).resolves.toEqual({ success: true });
    expect(invoke).toHaveBeenCalledWith('print_pdf_file', { data: Array.from(data), printerName: null });
    invoke.mockRejectedValueOnce('Print service disabled');
    await expect(printPdfFile(data)).resolves.toMatchObject({ success: false });
  });

  it('rejects non-content destinations for Android writes', async () => {
    await expect(writeFileBytes('/tmp/output.pdf', new Uint8Array([1])))
      .rejects.toThrow('document URI');
  });
});
