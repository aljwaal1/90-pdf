import type * as PdfLib from 'pdf-lib';

/**
 * Drop unreachable indirect objects before a privacy-sensitive rewrite.
 * PDFDocument.save() serializes the whole pdf-lib context, not only objects
 * reachable from the trailer; unlinking a stream alone is not sanitization.
 * This walks dictionaries, arrays and stream dictionaries without parsing
 * content streams or removing anything still referenced by live structures.
 */
export function pruneUnreachablePdfObjects(
  doc: PdfLib.PDFDocument,
  { PDFRef, PDFDict, PDFArray, PDFStream }: typeof PdfLib,
): number {
  const reachable = new Set<PdfLib.PDFObject>();
  const pending = Object.values(doc.context.trailerInfo).filter(Boolean) as PdfLib.PDFObject[];
  while (pending.length) {
    const object = pending.pop()!;
    if (reachable.has(object)) continue;
    reachable.add(object);
    if (object instanceof PDFRef) {
      const actual = doc.context.lookup(object);
      if (actual) pending.push(actual);
    } else if (object instanceof PDFDict) {
      for (const [, value] of object.entries()) pending.push(value);
    } else if (object instanceof PDFArray) {
      for (const candidate of object.asArray()) pending.push(candidate);
    } else if (object instanceof PDFStream) {
      pending.push(object.dict);
    }
  }

  let count = 0;
  for (const [ref] of doc.context.enumerateIndirectObjects()) {
    if (!reachable.has(ref)) {
      doc.context.delete(ref);
      count++;
    }
  }
  return count;
}

/** Iterate all dictionaries (including direct nested annotation/action values). */
export function visitPdfDictionaries(
  doc: PdfLib.PDFDocument,
  { PDFDict, PDFArray, PDFStream }: typeof PdfLib,
  visit: (dict: PdfLib.PDFDict) => void,
): void {
  const seen = new Set<PdfLib.PDFObject>();
  const pending = doc.context.enumerateIndirectObjects().map(([, object]) => object);
  while (pending.length) {
    const object = pending.pop()!;
    if (seen.has(object)) continue;
    seen.add(object);
    if (object instanceof PDFDict) {
      for (const [, value] of object.entries()) pending.push(value);
      visit(object);
    } else if (object instanceof PDFArray) {
      pending.push(...object.asArray());
    } else if (object instanceof PDFStream) {
      pending.push(object.dict);
    }
  }
}

/** After baking all form fields, remove obsolete page-level widget references. */
export function removeFlattenedWidgets(
  doc: PdfLib.PDFDocument,
  { PDFDict, PDFArray, PDFName }: typeof PdfLib,
): void {
  for (const page of doc.getPages()) {
    const annots = page.node.lookupMaybe(PDFName.of('Annots'), PDFArray);
    if (!annots) continue;
    for (let i = annots.size() - 1; i >= 0; i--) {
      const dict = annots.lookupMaybe(i, PDFDict);
      if (!dict || dict.lookupMaybe(PDFName.of('Subtype'), PDFName)?.decodeText() === 'Widget') {
        annots.remove(i);
      }
    }
    if (annots.size() === 0) page.node.delete(PDFName.of('Annots'));
  }
}
