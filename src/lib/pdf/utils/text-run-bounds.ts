/** A conservative viewport box for a whole PDF.js text run, not averaged glyphs. */
export function getTextRunBounds(
  item: { str: string; transform: number[]; width?: number; height?: number },
  viewport: {
    width: number;
    height: number;
    convertToViewportPoint?: (x: number, y: number) => number[];
  },
) {
  const [a, b, c, d, x, y] = item.transform;
  const fontWidth = Math.hypot(a, b) || 12;
  const fontHeight = Math.hypot(c, d) || Math.abs(item.height || 0) || fontWidth;
  const width = Math.abs(item.width || 0) || fontWidth * item.str.length;
  const ux = a / fontWidth;
  const uy = b / fontWidth;
  const vx = (c || 0) / fontHeight;
  const vy = (c || d) ? d / fontHeight : 1;
  const points: number[][] = [];
  for (const w of [-fontWidth * .25, width + fontWidth * .25]) {
    for (const h of [-fontHeight * .45, fontHeight * 1.35]) {
      const px = x + w * ux + h * vx;
      const py = y + w * uy + h * vy;
      points.push(viewport.convertToViewportPoint?.(px, py) ?? [px, viewport.height - py]);
    }
  }
  const left = Math.max(0, Math.min(...points.map(p => p[0])));
  const right = Math.min(viewport.width, Math.max(...points.map(p => p[0])));
  const top = Math.max(0, Math.min(...points.map(p => p[1])));
  const bottom = Math.min(viewport.height, Math.max(...points.map(p => p[1])));
  if (![left, right, top, bottom].every(Number.isFinite) || right <= left || bottom <= top) {
    throw new Error('Unable to verify an on-page box for a matched text run.');
  }
  return { x: left, y: top, width: right - left, height: bottom - top };
}
