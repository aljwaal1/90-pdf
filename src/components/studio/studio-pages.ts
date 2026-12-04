import { loadPdfLib } from '@/lib/pdf/loader';

export type StudioPageEdit =
  | { type: 'move'; from: number; to: number }
  | { type: 'rotate' | 'duplicate' | 'delete'; pages: number[] };

export async function editStudioPages(bytes: Blob, edit: StudioPageEdit): Promise<Blob> {
  const { PDFDocument, degrees } = await loadPdfLib();
  const pdf = await PDFDocument.load(await bytes.arrayBuffer(), { updateMetadata: false });
  const count = pdf.getPageCount();
  const valid = (page: number) => Number.isInteger(page) && page >= 1 && page <= count;
  if (edit.type === 'move') {
    if (!valid(edit.from) || !valid(edit.to)) throw new Error('Invalid page number');
    if (edit.from === edit.to) return bytes;
    const page = pdf.getPage(edit.from - 1);
    // Reinsert the same object so destinations and outlines retain their references.
    pdf.removePage(edit.from - 1);
    pdf.insertPage(edit.to - 1, page);
  } else {
    const pages = Array.from(new Set(edit.pages)).sort((a, b) => b - a);
    if (!pages.length || pages.some((page) => !valid(page))) throw new Error('Invalid page selection');
    if (edit.type === 'delete' && pages.length === count) throw new Error('Keep at least one page.');
    if (edit.type === 'rotate') {
      for (const index of pages) {
        const page = pdf.getPage(index - 1);
        page.setRotation(degrees((page.getRotation().angle + 90) % 360));
      }
    } else if (edit.type === 'duplicate') {
      // Copy before inserting; references to the remaining original pages keep their order.
      const copySource = await PDFDocument.load(await bytes.arrayBuffer(), { updateMetadata: false });
      const copies = await pdf.copyPages(copySource, pages.map((page) => page - 1));
      for (const [i, index] of pages.entries()) pdf.insertPage(index, copies[i]);
    } else {
      for (const index of pages) pdf.removePage(index - 1);
    }
  }
  return new Blob([new Uint8Array(await pdf.save())], { type: 'application/pdf' });
}
