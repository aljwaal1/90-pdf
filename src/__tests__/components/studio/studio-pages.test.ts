import "./blob-compat";
import { describe, expect, it } from 'vitest';
import { PDFDocument } from 'pdf-lib';
import { editStudioPages } from '@/components/studio/studio-pages';

async function fixture() {
  const pdf = await PDFDocument.create();
  pdf.setTitle('حساب مصطنع');
  for (const width of [250, 300, 490]) pdf.addPage([width, 500]);
  return new Blob([new Uint8Array(await pdf.save())], { type: 'application/pdf' });
}
const load = async (blob: Blob) => PDFDocument.load(await blob.arrayBuffer());
const widths = (pdf: PDFDocument) => pdf.getPages().map((page) => page.getWidth());

describe('Studio page editing with real PDF documents', () => {
  it('moves a page forward and back without changing original bytes or metadata', async () => {
    const original = await fixture();
    const moved = await editStudioPages(original, { type: 'move', from: 1, to: 3 });
    const parsed = await load(moved);
    expect(widths(parsed)).toEqual([300, 490, 250]);
    expect(parsed.getTitle()).toBe('حساب مصطنع');
    expect(widths(await load(original))).toEqual([250, 300, 490]);
    expect(widths(await load(await editStudioPages(moved, { type: 'move', from: 3, to: 1 })))).toEqual([250, 300, 490]);
  });

  it('rotates a multi-selection and reopens its duplicate/delete output', async () => {
    const original = await fixture();
    const rotated = await editStudioPages(original, { type: 'rotate', pages: [3, 1, 1] });
    expect((await load(rotated)).getPages().map((page) => page.getRotation().angle)).toEqual([90, 0, 90]);
    const duplicated = await editStudioPages(rotated, { type: 'duplicate', pages: [1, 3] });
    expect(widths(await load(duplicated))).toEqual([250, 250, 300, 490, 490]);
    const deleted = await editStudioPages(duplicated, { type: 'delete', pages: [2, 4] });
    expect(widths(await load(deleted))).toEqual([250, 300, 490]);
    await expect(editStudioPages(deleted, { type: 'delete', pages: [1, 2, 3] })).rejects.toThrow('Keep at least one');
  });

  it('rejects invalid page indexes and corrupted bytes without an output', async () => {
    await expect(editStudioPages(await fixture(), { type: 'move', from: 99, to: 1 })).rejects.toThrow('Invalid');
    await expect(editStudioPages(new Blob(['invalid']), { type: 'rotate', pages: [1] })).rejects.toThrow();
  });
});
