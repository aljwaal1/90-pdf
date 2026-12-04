import JSZip from 'jszip';
import { sanitizeFilename } from '@/lib/utils/sanitize';

function nonConflictingName(name: string, used: Set<string>): string {
  const clean = sanitizeFilename(name.normalize('NFC'), 'file');
  const dot = clean.lastIndexOf('.');
  const stem = dot > 0 ? clean.slice(0, dot) : clean;
  const ext = dot > 0 ? clean.slice(dot) : '';
  let unique = clean;
  for (let i = 2; used.has(unique.toLowerCase()); i++) unique = `${stem} (${i})${ext}`;
  used.add(unique.toLowerCase());
  return unique;
}

/** Preserve every result when basenames collide, including Arabic names. */
export async function createZip(files: File[] | { blob: Blob; filename: string }[]): Promise<Blob> {
  if (!files.length) throw new Error('No files to archive.');
  const zip = new JSZip();
  const used = new Set<string>();
  for (const file of files) {
    const blob = file instanceof File ? file : file.blob;
    const filename = file instanceof File ? file.name : file.filename;
    const data = typeof blob.arrayBuffer === 'function'
      ? await blob.arrayBuffer()
      : await new Promise<ArrayBuffer>((resolve, reject) => {
        const reader = new FileReader();
        reader.addEventListener('load', () => resolve(reader.result as ArrayBuffer), { once: true });
        reader.addEventListener('error', () => reject(new Error('Could not read the file to archive.')), { once: true });
        reader.readAsArrayBuffer(blob);
      });
    zip.file(nonConflictingName(filename, used), data);
  }
  return new Blob([await zip.generateAsync({ type: 'arraybuffer' })], { type: 'application/zip' });
}
