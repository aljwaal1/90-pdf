/**
 * Tauri Bridge
 * Provides a unified interface for file operations in both Tauri and Browser environments.
 */

import { recordToolError } from '@/lib/diagnostics';
import { sanitizeFilename } from '@/lib/utils/sanitize';
import type { FsUri } from 'tauri-plugin-android-fs-api';

export interface FileFilter {
  name: string;
  extensions: string[];
}

const browserFileStore = new Map<string, File>();
const originalAndroidUris = new Map<string, FsUri>();
const pendingAndroidSaves = new Map<string, FsUri>();
const savedAndroidUris = new Map<string, FsUri>();
const MAX_SESSION_FILES = 32;
let nativeSaveInFlight = false;

function remember<T>(map: Map<string, T>, key: string, value: T): void {
  // Reinsert an existing key to keep the newest session handles available.
  map.delete(key);
  map.set(key, value);
  while (map.size > MAX_SESSION_FILES) {
    const oldest = map.keys().next().value;
    if (oldest === undefined) break;
    map.delete(oldest);
  }
}

const mimeByExtension: Readonly<Record<string, string>> = {
  pdf: 'application/pdf', zip: 'application/zip', cbz: 'application/vnd.comicbook+zip',
  txt: 'text/plain', md: 'text/markdown', markdown: 'text/markdown', html: 'text/html',
  htm: 'text/html', svg: 'image/svg+xml', xls: 'application/vnd.ms-excel',
  doc: 'application/msword', ppt: 'application/vnd.ms-powerpoint',
  json: 'application/json', csv: 'text/csv', png: 'image/png',
  jpg: 'image/jpeg', jpeg: 'image/jpeg', webp: 'image/webp',
  bmp: 'image/bmp', tif: 'image/tiff', tiff: 'image/tiff', eml: 'message/rfc822',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  odt: 'application/vnd.oasis.opendocument.text',
  ods: 'application/vnd.oasis.opendocument.spreadsheet',
  odp: 'application/vnd.oasis.opendocument.presentation',
};

function normalizeContentUri(value: unknown): FsUri {
  // android-fs 29 returns an FsUri object, not a string or wrapper with a
  // custom toString(). Keep the tree metadata when one is present.
  const input = typeof value === 'string' ? { uri: value, documentTopTreeUri: null } : value;
  if (!input || typeof input !== 'object') throw new Error('Android SAF document URI required');
  const { uri, documentTopTreeUri } = input as Partial<FsUri>;
  const isContentUri = (path: unknown): path is string => {
    if (typeof path !== 'string' || /[\u0000-\u0020\u007f]/.test(path)) return false;
    try {
      const parsed = new URL(path);
      return parsed.protocol === 'content:' && !!parsed.hostname && !parsed.username && !parsed.password && !parsed.hash;
    } catch { return false; }
  };
  if (!isContentUri(uri) || !(documentTopTreeUri === null || isContentUri(documentTopTreeUri))) {
    throw new Error('Android SAF document URI required');
  }
  return { uri, documentTopTreeUri };
}

function isPickerCancelled(error: unknown): boolean {
  const message = error instanceof Error ? error.message : String(error);
  return /^(?:user\s+)?(?:cancelled|canceled|dismissed|aborted)(?:\s+(?:by\s+user|picker))?\.?$/i.test(message.trim());
}

async function blobBytes(value: Blob | Uint8Array): Promise<Uint8Array> {
  if (value instanceof Uint8Array) return value;
  if (typeof value.arrayBuffer === 'function') return new Uint8Array(await value.arrayBuffer());
  return new Uint8Array(await new Promise<ArrayBuffer>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as ArrayBuffer);
    reader.onerror = () => reject(new Error('Could not read the generated file'));
    reader.onabort = () => reject(new Error('Reading the generated file was interrupted'));
    reader.readAsArrayBuffer(value);
  }));
}

function downloadInBrowser(file: Blob | Uint8Array, filename: string): void {
  const body = file instanceof Blob ? file : new Blob([Uint8Array.from(file).buffer]);
  const url = URL.createObjectURL(body);
  const a = document.createElement('a');
  a.href = url;
  a.download = sanitizeFilename(filename, 'download.bin');
  a.style.display = 'none';
  try {
    document.body.appendChild(a);
    a.click();
  } finally {
    if (a.parentNode) document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 60_000);
  }
}

export const isTauri = (): boolean => {
  return (
    typeof window !== 'undefined' &&
    ('__TAURI__' in window || '__TAURI_INTERNALS__' in window)
  );
};

/**
 * Dynamically import Tauri invoke to avoid build-time issues in non-Tauri environments
 */
async function getTauriInvoke() {
  const { invoke } = await import('@tauri-apps/api/core');
  return invoke;
}

/**
 * Android's native chooser returns content:// URIs, not paths. Use the
 * plugin's runtime flag when available and keep UA detection for older builds.
 */
export const isAndroidTauri = (): boolean => {
  if (!isTauri()) return false;
  const android = window.__TAURI_ANDROID_FS_PLUGIN_INTERNALS__?.isAndroid;
  return android ?? (typeof navigator !== 'undefined' && /Android/i.test(navigator.userAgent));
};

function androidMimeTypes(accept: readonly string[]): string[] {
  const values = accept.map(value => {
    const normalized = value.trim().toLowerCase();
    if (normalized.includes('/')) return normalized;
    return mimeByExtension[normalized.replace(/^\./, '')] ?? '*/*';
  });
  return !values.length || values.includes('*/*') ? ['*/*'] : [...new Set(values)];
}

let androidOpenInFlight = false;

/** Read-only, system Storage Access Framework chooser. No Android path guesses. */
async function pickNativeAndroidDocuments(multiple: boolean, accept: readonly string[]): Promise<FsUri[]> {
  if (!isAndroidTauri()) throw new Error('Android system documents are unavailable.');
  if (androidOpenInFlight) throw new Error('A file dialog is already open.');
  androidOpenInFlight = true;
  try {
    const { showOpenFilePicker } = await import('tauri-plugin-android-fs-api');
    const documents = await showOpenFilePicker({
      multiple, mimeTypes: androidMimeTypes(accept), needWritePermission: false,
    });
    if (!Array.isArray(documents)) throw new Error('Android SAF returned an invalid file selection');
    const sources = [...new Map(documents.map(value => {
      const document = normalizeContentUri(value);
      return [document.uri, document] as const;
    })).values()];
    for (const source of sources) remember(originalAndroidUris, source.uri, source);
    return sources;
  } catch (error) {
    if (isPickerCancelled(error)) return [];
    throw error;
  } finally {
    androidOpenInFlight = false;
  }
}

export interface PickAndroidFilesOptions {
  multiple?: boolean;
  accept?: readonly string[];
  maxFiles?: number;
  maxSize?: number;
  signal?: AbortSignal;
}

/** Preserve the provider's metadata and stream large inputs using bounded IPC. */
export async function pickAndroidFiles({
  multiple = false, accept = [], maxFiles = 32, maxSize = Infinity, signal,
}: PickAndroidFilesOptions = {}): Promise<File[]> {
  if (signal?.aborted) return [];
  const sources = await pickNativeAndroidDocuments(multiple, accept);
  if (!sources.length || signal?.aborted) return [];
  try {
    const { getMetadata, openReadFileStream, readFile } = await import('tauri-plugin-android-fs-api');
    const files: File[] = [];
    // The PDF engines consume whole documents in memory. Guard the aggregate
    // working set before a multi-file selection overwhelms mobile WebView.
    const maxSelectionBytes = 128 * 1024 * 1024;
    let selectedBytes = 0;
    const maxCount = multiple ? Math.max(0, maxFiles) : 1;
    if (sources.length > maxCount) throw new RangeError(`The Android picker accepts at most ${maxCount} files for this action.`);
    for (const source of sources) {
      if (signal?.aborted) return [];
      const metadata = await getMetadata(source);
      if (metadata.type !== 'File') throw new Error('Select documents, not folders.');
      const budget = Math.min(maxSize, maxSelectionBytes - selectedBytes);
      if (metadata.byteLength > budget) throw new RangeError('The selected documents exceed the Android import size limit.');
      const name = sanitizeFilename(metadata.name, 'document');
      const ext = name.includes('.') ? name.split('.').pop()?.toLowerCase() || '' : '';
      const originalType = metadata.mimeType;
      const mimeType = originalType && originalType !== 'application/octet-stream'
        ? originalType : mimeByExtension[ext] || 'application/octet-stream';
      const lastModified = metadata.lastModified?.getTime();
      const parts: BlobPart[] = [];
      let actual = 0;
      if (metadata.byteLength > 0 && metadata.byteLength <= 1024 * 1024) {
        const bytes = await readFile(source);
        actual = bytes.byteLength;
        if (actual > budget) throw new RangeError('The selected documents exceed the Android import size limit.');
        parts.push(Uint8Array.from(bytes).buffer);
      } else {
        const reader = (await openReadFileStream(source, { bufferByteLength: 512 * 1024, signal })).getReader();
        try {
          while (true) {
            const { value, done } = await reader.read();
            if (done) break;
            actual += value.byteLength;
            if (actual > budget) throw new RangeError('The selected documents exceed the Android import size limit.');
            parts.push(value);
          }
        } catch (error) {
          await reader.cancel().catch(() => undefined);
          throw error;
        } finally {
          reader.releaseLock();
        }
      }
      if (signal?.aborted) return [];
      if (metadata.byteLength > 0 && actual !== metadata.byteLength) throw new Error('The selected document changed or could not be read completely.');
      files.push(new File(parts, name, {
        type: mimeType,
        ...(lastModified !== undefined && Number.isFinite(lastModified) ? { lastModified } : {}),
      }));
      selectedBytes += actual;
    }
    return files;
  } catch (error) {
    if (signal?.aborted) return [];
    if (error instanceof RangeError) throw error;
    throw new Error('Android could not read the selected document. Try choosing it again.');
  }
}

export async function openFiles(filters: FileFilter[] = []): Promise<string[]> {
  if (isAndroidTauri()) {
    const extensions = filters.flatMap(filter => filter.extensions);
    return (await pickNativeAndroidDocuments(true, extensions)).map(source => source.uri);
  }

  if (isTauri()) {
    const invoke = await getTauriInvoke();
    const paths = await invoke<string[]>('open_files', { filters });
    if (!Array.isArray(paths) || !paths.every(path => typeof path === 'string')) {
      throw new Error('Native file picker returned invalid paths');
    }
    return paths;
  }

  return new Promise((resolve, reject) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.multiple = true;
    input.style.display = 'none';
    const exts = filters.flatMap(f =>
      f.extensions.filter(ext => ext !== '*').map(ext => `.${ext.replace(/^\./, '')}`)
    );
    if (exts.length && !filters.some(f => f.extensions.includes('*'))) {
      input.accept = [...new Set(exts)].join(',');
    }

    let settled = false;
    let focusTimeout: ReturnType<typeof setTimeout> | undefined;
    const finish = (paths: string[], error?: Error) => {
      if (settled) return;
      settled = true;
      if (focusTimeout !== undefined) clearTimeout(focusTimeout);
      window.removeEventListener('focus', onFocus);
      input.remove();
      if (error) reject(error);
      else resolve(paths);
    };
    const onFocus = () => {
      // Some WebViews don't dispatch 'cancel'. After returning from the
      // picker, give the 'change' event time to deliver the selected files.
      if (focusTimeout !== undefined) clearTimeout(focusTimeout);
      focusTimeout = setTimeout(() => {
        if (!settled && (!input.files || input.files.length === 0)) finish([]);
      }, 500);
    };
    input.addEventListener('change', () => {
      const paths = Array.from(input.files ?? []).map(file => {
        const browserPath = `__browser__/${typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function' ? crypto.randomUUID() : String(Date.now()) + '-' + String(browserFileStore.size) + '-' + String(Math.floor(Math.random() * 1000000))}/${file.name}`;
        remember(browserFileStore, browserPath, file);
        return browserPath;
      });
      finish(paths);
    }, { once: true });
    input.addEventListener('cancel', () => finish([]), { once: true });
    window.addEventListener('focus', onFocus);
    document.body.appendChild(input);
    try {
      input.click();
    } catch {
      finish([], new Error('The system file picker could not be opened.'));
    }
  });
}

export function getFiltersForFilename(filename: string): FileFilter[] {
  const parts = filename.split('.');
  const ext = parts.length > 1 ? parts.pop()?.toLowerCase() : undefined;
  if (!ext) {
    return [{ name: 'All Files', extensions: ['*'] }];
  }

  const extMap: Record<string, string> = {
    pdf: 'PDF Document',
    xlsx: 'Excel Spreadsheet',
    xls: 'Excel Spreadsheet',
    docx: 'Word Document',
    doc: 'Word Document',
    pptx: 'PowerPoint Presentation',
    ppt: 'PowerPoint Presentation',
    png: 'PNG Image',
    jpg: 'JPEG Image',
    jpeg: 'JPEG Image',
    webp: 'WebP Image',
    svg: 'SVG Image',
    zip: 'ZIP Archive',
    txt: 'Text Document',
    json: 'JSON Document',
    csv: 'CSV Document',
  };

  const label = extMap[ext] || `${ext.toUpperCase()} File`;
  return [
    { name: label, extensions: [ext] },
    { name: 'All Files', extensions: ['*'] },
  ];
}

export async function saveFile(suggestedName: string, filters: FileFilter[] = []): Promise<string | null> {
  suggestedName = sanitizeFilename(suggestedName, 'download.bin');
  if (isAndroidTauri()) {
    const { showSaveFilePicker } = await import('tauri-plugin-android-fs-api');
    const ext = suggestedName.includes('.') ? suggestedName.split('.').pop()?.toLowerCase() || '' : '';
    try {
      const destination = await showSaveFilePicker(suggestedName, mimeByExtension[ext] || 'application/octet-stream');
      if (destination == null) return null;
      const selection = normalizeContentUri(destination);
      if (originalAndroidUris.has(selection.uri)) {
        throw new Error('Choose a new file to keep the original document unchanged.');
      }
      remember(pendingAndroidSaves, selection.uri, selection);
      return selection.uri;
    } catch (error) {
      if (isPickerCancelled(error)) return null;
      throw error;
    }
  }
  if (isTauri()) {
    try {
      const invoke = await getTauriInvoke();
      const destination = await invoke<unknown>('save_file', { suggestedName, filters });
      if (typeof destination !== 'string' || !destination.trim()) {
        throw new Error('Native save dialog returned an invalid destination');
      }
      return destination;
    } catch (err: unknown) {
      const errMsg = err instanceof Error ? err.message : String(err);
      if (
        errMsg.includes('No file selected') ||
        errMsg.includes('canceled') ||
        errMsg.includes('cancelled')
      ) {
        return null;
      }
      // Only use the dialog fallback when the native command is unavailable.
      // A real write/picker error must not be silently replaced by another dialog.
      if (!/unknown command|command .*not found|not registered/i.test(errMsg)) {
        throw err;
      }
      const { save } = await import('@tauri-apps/plugin-dialog');
      const validFilters = filters
        .map(f => ({ name: f.name, extensions: f.extensions.filter(ext => ext !== '*') }))
        .filter(f => f.extensions.length > 0);
      return save({ defaultPath: suggestedName, filters: validFilters });
    }
  }

  // Browser fallback: no native save path API, use filename as virtual path.
  return suggestedName.replace(/^[/\\]+/, '');
}

export async function readFileBytes(path: string): Promise<Uint8Array> {
  // Files selected through Android's WebView picker live in the in-memory
  // browser store even though the surrounding app is a Tauri application.
  const selectedFile = browserFileStore.get(path);
  if (selectedFile) {
    return blobBytes(selectedFile);
  }
  if (isAndroidTauri() && path.startsWith('content://')) {
    const { readFile } = await import('tauri-plugin-android-fs-api');
    const document = originalAndroidUris.get(path) ?? savedAndroidUris.get(path) ?? normalizeContentUri(path);
    const result = await readFile(document);
    return result instanceof Uint8Array ? result : new Uint8Array(result);
  }
  if (isAndroidTauri()) {
    throw new Error('Android can only read selected files or SAF document URIs');
  }
  if (isTauri()) {
    const invoke = await getTauriInvoke();
    const data = await invoke<number[]>('read_file', { path });
    return new Uint8Array(data);
  }

  throw new Error('Selected file is no longer available. Open it again.');
}

export async function writeFileBytes(path: string, data: Uint8Array): Promise<void> {
  if (isAndroidTauri()) {
    normalizeContentUri(path);
    if (originalAndroidUris.has(path)) {
      throw new Error('Choose a new file to keep the original document unchanged.');
    }
    const document = pendingAndroidSaves.get(path);
    if (!document) throw new Error('Choose a destination using the Android save picker before writing.');
    pendingAndroidSaves.delete(path);
    savedAndroidUris.delete(path);
    const { writeFile, getFileByteLength, openWriteFileStream } = await import('tauri-plugin-android-fs-api');
    try {
      // Small files use one binary call; large files are written in chunks
      // rather than one massive Android WebView IPC payload.
      const chunkSize = 1024 * 1024;
      if (data.byteLength <= chunkSize) {
        await writeFile(document, data);
      } else {
        const writer = (await openWriteFileStream(document)).getWriter();
        try {
          for (let offset = 0; offset < data.byteLength; offset += chunkSize) {
            await writer.write(data.subarray(offset, offset + chunkSize));
          }
          await writer.close();
        } catch (error) {
          await writer.abort().catch(() => undefined);
          throw error;
        } finally {
          writer.releaseLock();
        }
      }
    } catch (error) {
      recordToolError('Android SAF', 'write', 'The storage provider rejected the write.');
      throw error;
    }
    let length: unknown;
    try {
      length = await getFileByteLength(document);
    } catch (error) {
      recordToolError('Android SAF', 'verify-size', 'The storage provider did not return a length.');
      // The write itself succeeded. Do not imply that it failed or retry
      // automatically: the provider may have persisted the full document.
      throw new Error('Android SAF write completed, but the saved size could not be verified. Check the file before retrying.');
    }
    if (typeof length !== 'number' || !Number.isSafeInteger(length) || length !== data.byteLength) {
      const reported = typeof length === 'number' && Number.isSafeInteger(length) ? length : 'an unknown number of';
      const message = `Android SAF reported ${reported} bytes; expected ${data.byteLength}`;
      recordToolError('Android SAF', 'verify-size', message);
      throw new Error(message);
    }
    remember(savedAndroidUris, path, document);
    return;
  }
  if (isTauri()) {
    try {
      const invoke = await getTauriInvoke();
      await invoke('write_file', { path, data: Array.from(data) });
      return;
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      // Do not retry real filesystem failures (permissions, full disk, etc.)
      // through a second API: it can obscure the original failure.
      if (!/unknown command|command .*not found|not registered/i.test(message)) {
        throw err;
      }
      const { writeFile } = await import('@tauri-apps/plugin-fs');
      await writeFile(path, data);
      return;
    }
  }

  const filename = path.split(/[/\\]/).pop() || 'download.bin';
  downloadInBrowser(data, filename);
}

export type SaveBlobResult =
  | { status: 'saved'; destination: string }
  | { status: 'cancelled' }
  | { status: 'download-requested' };

/** A browser initiation, cancellation and verified native save are separate outcomes. */
export async function saveBlobFileDetailed(
  fileData: Blob | Uint8Array,
  suggestedName: string,
  filters?: FileFilter[],
): Promise<SaveBlobResult> {
  const name = sanitizeFilename(suggestedName, 'download.bin');
  const activeFilters = filters?.length ? filters : getFiltersForFilename(name);
  if (!isTauri()) {
    downloadInBrowser(fileData, name);
    return { status: 'download-requested' };
  }

  if (nativeSaveInFlight) throw new Error('Another save is already in progress.');
  nativeSaveInFlight = true;
  try {
    // Read generated data first, so a failed Blob read cannot leave a zero-byte
    // document created by the native picker.
    const bytes = await blobBytes(fileData);
    const destination = await saveFile(name, activeFilters);
    if (!destination) return { status: 'cancelled' };
    await writeFileBytes(destination, bytes);
    return { status: 'saved', destination };
  } finally {
    nativeSaveInFlight = false;
  }
}

/** Backwards-compatible: true means a verified native save. */
export async function saveBlobFile(
  fileData: Blob | Uint8Array,
  suggestedName: string,
  filters?: FileFilter[],
): Promise<boolean> {
  return (await saveBlobFileDetailed(fileData, suggestedName, filters)).status === 'saved';
}

function savedAndroidDocument(destination: string): FsUri {
  const saved = savedAndroidUris.get(destination);
  if (!isAndroidTauri() || !saved) throw new Error('Only files saved successfully in this Android session can be opened or shared.');
  return saved;
}

/** Show an Android ACTION_VIEW chooser for a file created in this session. */
export async function openSavedFile(destination: string): Promise<void> {
  const document = savedAndroidDocument(destination);
  const { showViewFileAppChooser } = await import('tauri-plugin-android-fs-api');
  await showViewFileAppChooser(document);
}

/** Show the user Android's share chooser; no transfer is performed by 90 PDF. */
export async function shareSavedFiles(destinations: readonly string[]): Promise<void> {
  if (!destinations.length) throw new Error('No saved files selected.');
  const documents = [...new Set(destinations)].map(savedAndroidDocument);
  const { showShareFileAppChooser } = await import('tauri-plugin-android-fs-api');
  await showShareFileAppChooser(documents);
}

/**
 * Opens a URL in the system's default web browser.
 * In a desktop Tauri environment, it invokes the native open_url command.
 * In a standard browser environment, it falls back to window.open or anchor click.
 */
export async function openExternalUrl(url: string): Promise<boolean> {
  try {
    if (/[\u0000-\u0020\u007f]/.test(url)) return false;
    const parsed = new URL(url);
    if (!['https:', 'http:'].includes(parsed.protocol) || parsed.username || parsed.password) return false;
    url = parsed.href;
  } catch { return false; }

  if (isTauri()) {
    try {
      const invoke = await getTauriInvoke();
      await invoke('open_url', { url });
      return true;
    } catch {
      return false;
    }
  }

  if (typeof window !== 'undefined') {
    try {
      const win = window.open(url, '_blank', 'noopener,noreferrer');
      if (win) return true;
    } catch {
      // ignore
    }

    try {
      const a = document.createElement('a');
      a.href = url;
      a.target = '_blank';
      a.rel = 'noopener noreferrer';
      document.body.appendChild(a);
      a.click();
      setTimeout(() => {
        document.body.removeChild(a);
      }, 100);
      return true;
    } catch (e) {
      console.error('Failed to open link via fallback anchor:', e);
    }
  }

  return false;
}

export interface SystemPrinter {
  name: string;
  is_default: boolean;
  port_name?: string | null;
}

/**
 * Fetch installed system printers.
 * In a desktop Tauri environment: queries real OS printers (local, network, USB).
 * In a standard browser environment: returns empty array.
 */
export async function getSystemPrinters(): Promise<SystemPrinter[]> {
  if (isAndroidTauri()) return [];
  if (isTauri()) {
    try {
      const invoke = await getTauriInvoke();
      return await invoke<SystemPrinter[]>('get_system_printers');
    } catch (err) {
      console.warn('Failed to get system printers via Tauri:', err);
    }
  }
  return [];
}

/**
 * Print a PDF document natively or via browser fallback.
 * In desktop Tauri environment: invokes native print to specific printer or default printer.
 * In browser environment: falls back to window.print().
 */
export async function printPdfFile(
  fileData: Blob | Uint8Array,
  printerName?: string
): Promise<{ success: boolean; error?: string }> {
  if (isAndroidTauri()) {
    const size = fileData instanceof Uint8Array ? fileData.byteLength : fileData.size;
    if (size > 32 * 1024 * 1024) return { success: false, error: 'Android printing supports PDF files up to 32 MB' };
    try {
      const bytes = await blobBytes(fileData);
      if (bytes.length < 5 || bytes[0] !== 37 || bytes[1] !== 80 || bytes[2] !== 68 || bytes[3] !== 70 || bytes[4] !== 45) {
        return { success: false, error: 'The print document is not a PDF' };
      }
      const invoke = await getTauriInvoke();
      await invoke('print_pdf_file', { data: Array.from(bytes), printerName: null });
      return { success: true };
    } catch {
      return { success: false, error: 'Could not open the Android print dialog' };
    }
  }
  if (isTauri()) {
    try {
      const invoke = await getTauriInvoke();
      let bytes: Uint8Array;
      if (fileData instanceof Uint8Array) {
        bytes = fileData;
      } else {
        const buffer = await fileData.arrayBuffer();
        bytes = new Uint8Array(buffer);
      }
      await invoke('print_pdf_file', {
        data: Array.from(bytes),
        printerName: printerName || null,
      });
      return { success: true };
    } catch (err: unknown) {
      const errMsg = err instanceof Error ? err.message : String(err);
      return { success: false, error: errMsg };
    }
  }

  // Browser fallback
  if (typeof window !== 'undefined') {
    window.print();
    return { success: true };
  }

  return { success: false, error: 'Environment does not support printing' };
}

