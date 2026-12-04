import { withBasePath } from '../../utils/path';

/** Fonts bundled with the app; do not make a network request on Android. */
export const ARABIC_FONT_PATH = '/fonts/NotoSansArabic-Regular.ttf';

export async function readBundledConversionFont(path: string): Promise<Uint8Array> {
  const res = await fetch(withBasePath(path));
  if (!res.ok) throw new Error('The bundled font could not be loaded.');
  return new Uint8Array(await res.arrayBuffer());
}

/** Unicode scripts used both by Text → PDF and the searchable OCR text layer. */
export const ARABIC_SCRIPT = /[\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF\uFB50-\uFDFF\uFE70-\uFEFF]/;

/** Direction marks Tesseract inserts at word boundaries, not searchable glyphs. */
export const BIDI_FORMATTING = /[\u061C\u200E\u200F\u202A-\u202E\u2066-\u2069]/g;
