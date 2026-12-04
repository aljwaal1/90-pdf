// Bundle the pinned worker and LSTM runtime so Arabic and English OCR work offline.
import { copyFile, mkdir, readFile, rename, rm, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
const root = new URL('../', import.meta.url);
const assets = [
  ['tesseract.js/dist/worker.min.js', 'worker.min.js'],
  ['tesseract.js-core/tesseract-core-lstm.wasm.js', 'tesseract-core-lstm.wasm.js'],
  ['tesseract.js-core/tesseract-core-simd-lstm.wasm.js', 'tesseract-core-simd-lstm.wasm.js'],
  ['tesseract.js/LICENSE.md', 'LICENSE-tesseract-js'],
  ['tesseract.js-core/LICENSE', 'LICENSE-tesseract-js-core'],
];
await mkdir(new URL('public/ocr/runtime/', root), { recursive: true });
await Promise.all(assets.map(([source, output]) =>
  copyFile(new URL(`node_modules/${source}`, root), new URL(`public/ocr/runtime/${output}`, root))
));

// Both pinned npm distributions were published from naptha/tessdata
// b86746569320a6103cea84cc2b8d9ee74f0f45d3. The exact model bytes are
// verified before they reach the static app bundle.
const models = {
  ara: 'f4746c44b02342dd5b3d4f0198000f47d7c49f1a229e63e0f436c0592dcd9639',
  eng: '45b4cb346724ac1774f1c36f42f182b887bcdb28ebe63e6fff90ac41f3fcff91',
};
const modelDirectory = new URL('public/ocr/models/', root);
await mkdir(modelDirectory, { recursive: true });

function verify(bytes, digest, name) {
  if (createHash('sha256').update(bytes).digest('hex') !== digest) {
    throw new Error(`OCR model ${name} failed SHA-256 verification. Remove the bad local model and reinstall.`);
  }
}

async function stageModel(lang, digest) {
  const name = `${lang}.traineddata.gz`;
  const destination = new URL(name, modelDirectory);
  const local = await readFile(destination).catch(error => {
    if (error.code === 'ENOENT') return null;
    throw error;
  });
  if (local) {
    verify(local, digest, name);
    return;
  }
  const url = `https://cdn.jsdelivr.net/npm/@tesseract.js-data/${lang}@1.0.0/4.0.0_best_int/${name}`;
  const response = await fetch(url, { signal: AbortSignal.timeout(45_000) });
  if (!response.ok) throw new Error(`Failed to download the pinned OCR model ${name}: HTTP ${response.status}.`);
  const bytes = new Uint8Array(await response.arrayBuffer());
  verify(bytes, digest, name);
  const temp = new URL(`${name}.${process.pid}.tmp`, modelDirectory);
  try {
    await writeFile(temp, bytes);
    await rename(temp, destination);
  } finally {
    await rm(temp, { force: true });
  }
}
await Promise.all(Object.entries(models).map(([lang, digest]) => stageModel(lang, digest)));
