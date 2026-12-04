/** Classify a rendered page conservatively. Uniform dark/colored backgrounds
 * are content, and sparse marks should not be lost just because entropy is low. */
export function measurePageInk(
  image: Pick<ImageData, 'data' | 'width' | 'height'>,
  margin = 0,
): number {
  const { data, width, height } = image;
  if (!width || !height || data.length !== width * height * 4) return 100;
  const inset = Math.min(Math.max(0, Math.floor(margin)), Math.floor((Math.min(width, height) - 1) / 2));
  let dark = 0;
  let severe = 0;
  let examined = 0;
  for (let y = inset; y < height - inset; y++) {
    for (let x = inset; x < width - inset; x++) {
      const i = (y * width + x) * 4;
      const darkness = (255 - Math.min(data[i], data[i + 1], data[i + 2])) * data[i + 3] / 255;
      if (darkness >= 28) dark++;
      if (darkness >= 110) severe++;
      examined++;
    }
  }
  // Strong isolated marks (page numbers, initials) take precedence over a
  // mostly-white background. Ignore single noisy pixels on larger rasters.
  if (severe >= (examined > 8_000 ? 3 : 1)) return 100;
  return dark / examined * 100;
}

export function isVisuallyBlank(inkPercent: number, threshold: number, hasStructuralContent: boolean): boolean {
  if (hasStructuralContent || !Number.isFinite(inkPercent)) return false;
  const whiteness = Number.isFinite(threshold) ? Math.min(100, Math.max(0, threshold)) : 99;
  // Suppress faint paper texture; never treat more than 1% marked as blank.
  return inkPercent <= Math.min((100 - whiteness) * .035, 1);
}
