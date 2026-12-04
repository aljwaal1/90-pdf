import { existsSync, openSync, readSync, closeSync, rmSync, statSync } from 'node:fs';

function requireAsset(path, minimum = 1) {
  if (!existsSync(path) || statSync(path).size < minimum) throw new Error(`Missing packaged asset: ${path}`);
}

requireAsset('out/index.html');
requireAsset('out/en/tools/merge-pdf/index.html');
requireAsset('out/ar/studio/index.html');
requireAsset('out/workers/pdf.worker.min.mjs', 100000);
requireAsset('out/ocr/runtime/worker.min.js', 10000);
requireAsset('out/ocr/models/ara.traineddata.gz', 1000000);
requireAsset('out/ocr/models/eng.traineddata.gz', 1000000);

for (const name of ['soffice.wasm.bin', 'soffice.data.bin']) {
  const full = `out/libreoffice-wasm/${name}`;
  const gz = `${full}.gz`;
  requireAsset(full, 20000000);
  requireAsset(gz);
  const marker = Buffer.alloc(4);
  const fd = openSync(gz, 'r');
  try {
    const n = readSync(fd, marker, 0, 4, statSync(gz).size - 4);
    if (n !== 4 || marker.readUInt32LE() !== statSync(full).size) {
      throw new Error(`Invalid LibreOffice asset: ${name}`);
    }
  } finally { closeSync(fd); }
  // Android's local converter uses the uncompressed names. Keep compressed
  // copies only for web hosting; shipping duplicates wastes storage.
  rmSync(gz);
}
console.log('Android startup, PDF worker, Arabic/English OCR and LibreOffice assets verified.');
