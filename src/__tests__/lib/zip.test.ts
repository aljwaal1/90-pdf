import { describe, expect, it } from 'vitest';
import JSZip from 'jszip';
import { createZip } from '@/lib/zip';

describe('ZIP result downloads', () => {
  it('preserves both same-named Arabic outputs and strips directory separators', async () => {
    const blob = await createZip([
      {filename: '../تقرير.pdf', blob: new Blob(['first'])},
      {filename: 'تقرير.pdf', blob: new Blob(['second'])},
    ]);
    const binary = await new Promise<ArrayBuffer>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result as ArrayBuffer);
      reader.onerror = reject;
      reader.readAsArrayBuffer(blob);
    });
    const archive = await JSZip.loadAsync(binary);
    expect(Object.keys(archive.files)).toEqual(['تقرير.pdf', 'تقرير (2).pdf']);
    expect(await archive.file('تقرير.pdf')?.async('text')).toBe('first');
    expect(await archive.file('تقرير (2).pdf')?.async('text')).toBe('second');
  });

  it('does not package zero results as a successful download', async () => {
    await expect(createZip([])).rejects.toThrow('No files');
  });
});
