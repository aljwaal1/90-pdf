import { describe, expect, it } from 'vitest';
import { encodeBMP } from '@/lib/pdf/processors/pdf-to-image';
import { encodeMultiPageTIFF } from '@/lib/pdf/processors/pdf-to-tiff';

const testPixels = new Uint8ClampedArray([
  255, 0, 0, 255, 0, 255, 0, 255,
  0, 0, 255, 255, 255, 255, 255, 255,
]);

describe('binary raster conversion formats', () => {
  it('creates a genuine 24-bit BMP with bottom-up BGR pixels and row padding', () => {
    const bmp = encodeBMP(2, 2, testPixels);
    const header = new DataView(bmp);
    expect(String.fromCharCode(...new Uint8Array(bmp, 0, 2))).toBe('BM');
    expect(header.getUint32(2, true)).toBe(bmp.byteLength);
    expect(header.getInt32(18, true)).toBe(2);
    expect(header.getInt32(22, true)).toBe(2);
    expect(header.getUint16(28, true)).toBe(24);
    const pixelOffset = header.getUint32(10, true);
    expect(Array.from(new Uint8Array(bmp, pixelOffset))).toEqual([
      255, 0, 0, 255, 255, 255, 0, 0, // blue / white
      0, 0, 255, 0, 255, 0, 0, 0, // red / green
    ]);
  });

  for (const mode of ['color', 'grayscale', 'mono'] as const) {
    it(`links two real ${mode} TIFF pages with valid IFD offsets and image strips`, () => {
      const fixture = { width: 2, height: 2, getContext: () => ({ getImageData: () => ({ data: testPixels }) }) } as unknown as HTMLCanvasElement;
      const tiff = encodeMultiPageTIFF([fixture, fixture], { colorMode: mode, dpi: 144 });
      const view = new DataView(tiff);
      expect(view.getUint16(0, true)).toBe(0x4949);
      expect(view.getUint16(2, true)).toBe(42);
      let offset = view.getUint32(4, true);
      for (let page = 0; page < 2; page++) {
        expect(offset).toBeGreaterThanOrEqual(8);
        const count = view.getUint16(offset, true);
        const tags = new Map<number, number>();
        for (let i = 0; i < count; i++) {
          const slot = offset + 2 + i * 12;
          tags.set(view.getUint16(slot, true), view.getUint32(slot + 8, true));
        }
        expect(tags.get(0x100)).toBe(2);
        expect(tags.get(0x101)).toBe(2);
        expect(tags.get(0x128)).toBe(2);
        const position = tags.get(0x111)!;
        const length = tags.get(0x117)!;
        expect(position + length).toBeLessThanOrEqual(tiff.byteLength);
        const strip = Array.from(new Uint8Array(tiff, position, length));
        expect(strip).toEqual(mode === 'color'
          ? [255, 0, 0, 0, 255, 0, 0, 0, 255, 255, 255, 255]
          : mode === 'grayscale' ? [76, 150, 29, 255] : [64, 64]);
        offset = view.getUint32(offset + 2 + count * 12, true);
      }
      expect(offset).toBe(0);
    });
  }
});
