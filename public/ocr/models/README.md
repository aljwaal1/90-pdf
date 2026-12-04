# Bundled OCR language data

These Apache-2.0 models are the quantized LSTM data used by Tesseract.js 6. The worker can run English and Arabic without contacting a server. Selecting any of the other supported languages may require an internet connection to fetch its language model, but documents are processed locally.

The models and OCR runtime are staged by `node scripts/sync-ocr-assets.mjs` during `npm ci`. The stage verifies the SHA-256 before accepting a previously installed asset or an initial download. To pre-cache them for an offline build, put the exact verified distribution files in this directory before installing dependencies. OCR on the user's device does not download the Arabic or English models.

Source commit for both distributions: [naptha/tessdata@b867465](https://github.com/naptha/tessdata/tree/b86746569320a6103cea84cc2b8d9ee74f0f45d3).

| Model | Pinned distribution | SHA-256 |
| --- | --- | --- |
| Arabic | `@tesseract.js-data/ara@1.0.0/4.0.0_best_int/ara.traineddata.gz` | `f4746c44b02342dd5b3d4f0198000f47d7c49f1a229e63e0f436c0592dcd9639` |
| English | `@tesseract.js-data/eng@1.0.0/4.0.0_best_int/eng.traineddata.gz` | `45b4cb346724ac1774f1c36f42f182b887bcdb28ebe63e6fff90ac41f3fcff91` |

Upstream model project: https://github.com/tesseract-ocr/tessdata_best
