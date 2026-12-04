import { loadPyodide } from '/pymupdf-wasm/pyodide.js';

self.onmessage = async ({ data }) => {
    try {
        const py = await loadPyodide({ indexURL: '/pymupdf-wasm/', fullStdLib: false });
        await py.loadPackage('/pymupdf-wasm/pillow-11.2.1-cp313-cp313-pyodide_2025_0_wasm32.whl');
        py.FS.writeFile('/input.tiff', new Uint8Array(data));
        py.runPython(`
from PIL import Image, ImageOps
frames = 0
total_pixels = 0
with Image.open('/input.tiff') as image:
    while True:
        try:
            image.seek(frames)
        except EOFError:
            break
        width, height = image.size
        total_pixels += width * height
        if frames >= 100 or width > 8192 or height > 8192 or width * height > 12_000_000 or total_pixels > 36_000_000:
            raise ValueError('TIFF contains too much pixel data. Export smaller TIFF files.')
        frame = ImageOps.exif_transpose(image)
        try:
            frame.convert('RGBA').save(f'/frame-{frames}.png', format='PNG')
        finally:
            frame.close()
        frames += 1
if not frames:
    raise ValueError('The TIFF contains no renderable pages.')
`);
        const frames = py.globals.get('frames');
        const images = Array.from({ length: frames }, (_, i) => py.FS.readFile(`/frame-${i}.png`));
        self.postMessage({ images }, images.map(image => image.buffer));
    } catch (error) {
        self.postMessage({ error: error.message || 'TIFF decoding failed.' });
    }
};
