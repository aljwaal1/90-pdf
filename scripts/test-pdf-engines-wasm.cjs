/**
 * Offline smoke checks against the PyMuPDF wheel actually shipped in the APK.
 * Run after the project's normal postinstall asset preparation.
 */
const { strict: assert } = require('node:assert');
const path = require('node:path');
const wasmDirectory = path.resolve(__dirname, '../public/pymupdf-wasm');
global.require ??= require; // The generated Pyodide glue uses global require in Node.
global.__dirname ??= wasmDirectory;
const { loadPyodide } = require(path.join(wasmDirectory, 'pyodide.js'));

(async () => {
  const pyodide = await loadPyodide({ indexURL: wasmDirectory + '/', fullStdLib: false });
  for (const wheel of [
    'packaging-24.1-py3-none-any.whl',
    'pymupdf-1.26.3-cp313-none-pyodide_2025_0_wasm32.whl',
  ]) {
    await pyodide.loadPackage(path.join(wasmDirectory, wheel), { checkIntegrity: false });
  }
  const json = await pyodide.runPythonAsync(`
import json
import pymupdf

with pymupdf.open() as original:
    page = original.new_page(width=320, height=440)
    page.insert_text((32, 60), "Synthetic original text")
    page.add_freetext_annot(pymupdf.Rect(20, 85, 200, 125), "Retained note")
    original.set_metadata({"author": "private-metadata"})
    original_bytes = original.tobytes()

with pymupdf.open(stream=original_bytes, filetype="pdf") as source:
    source.bake(annots=True, widgets=False)
    baked_bytes = source.tobytes(garbage=4, deflate=True)

with pymupdf.open(stream=baked_bytes, filetype="pdf") as baked:
    page = baked[0]
    summary = {
        "pages": baked.page_count,
        "annotations": len(tuple(page.annots())),
        "text": page.get_text(),
        "dimensions": [page.rect.width, page.rect.height],
    }

with pymupdf.open(stream=original_bytes, filetype="pdf") as source:
    source.set_metadata({})
    compressed = source.tobytes(garbage=4, deflate=True, use_objstms=1)

with pymupdf.open(stream=compressed, filetype="pdf") as reopened:
    summary["compressedPages"] = reopened.page_count
    summary["compressedAuthor"] = reopened.metadata["author"]
    summary["compressedText"] = reopened[0].get_text()

json.dumps(summary)
  `);
  const summary = JSON.parse(json);
  assert.equal(summary.pages, 1);
  assert.equal(summary.annotations, 0);
  assert.match(summary.text, /Synthetic original text/);
  assert.match(summary.text, /Retained note/);
  assert.deepEqual(summary.dimensions, [320, 440]);
  assert.equal(summary.compressedPages, 1);
  assert.equal(summary.compressedAuthor, '');
  assert.match(summary.compressedText, /Synthetic original text/);
  console.log('Bundled PyMuPDF verified: retained annotation appearance and readable optimized PDF.');
})().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
