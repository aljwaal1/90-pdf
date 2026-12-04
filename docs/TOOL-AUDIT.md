# 90 PDF tool audit inventory

Regenerate with `node scripts/audit-tools.mjs`; check registry/dispatch consistency with `--check`.

136 registered tools have dedicated UI routes. 87 are wired in the batch workflow executor. An implementation link is not proof of correct Android execution.

Evidence not listed in the verification summary is **not individually certified**. Expected result formats are registry claims; some tools export multiple files or a ZIP at runtime. Arabic UI keys do not prove document shaping, translation completeness or Android SAF behavior.

| Tool | Route | UI component | Engine import clue | Workflow | Expected output | Android runtime | Arabic output | Individual verification |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| pdf-to-html | /[locale]/tools/pdf-to-html | portable-conversion/PortableConversionTool | portable-conversion | wired | html | not individually run | not individually verified | see verification summary |
| pdf-to-txt | /[locale]/tools/pdf-to-txt | portable-conversion/PortableConversionTool | portable-conversion | wired | txt | not individually run | not individually verified | see verification summary |
| pdf-to-csv | /[locale]/tools/pdf-to-csv | portable-conversion/PortableConversionTool | portable-conversion | wired | csv | not individually run | not individually verified | see verification summary |
| html-to-pdf | /[locale]/tools/html-to-pdf | portable-conversion/PortableConversionTool | portable-conversion | wired | pdf | not individually run | not individually verified | see verification summary |
| pdf-multi-tool | /[locale]/tools/pdf-multi-tool | pdf-multi-tool | inline / delegated; inspect component | standalone only | pdf | not individually run | not individually verified | see verification summary |
| merge-pdf | /[locale]/tools/merge-pdf | merge | inline / delegated; inspect component | wired | pdf | not individually run | not individually verified | see verification summary |
| split-pdf | /[locale]/tools/split-pdf | split | inline / delegated; inspect component | wired | pdf | not individually run | not individually verified | see verification summary |
| compress-pdf | /[locale]/tools/compress-pdf | compress | compress | wired | pdf | not individually run | not individually verified | see verification summary |
| edit-pdf | /[locale]/tools/edit-pdf | edit-pdf | replace-existing-text | standalone only | pdf | not individually run | not individually verified | see verification summary |
| jpg-to-pdf | /[locale]/tools/jpg-to-pdf | image-to-pdf | image-to-pdf | wired | pdf | not individually run | not individually verified | see verification summary |
| sign-pdf | /[locale]/tools/sign-pdf | sign | signature-extractor | standalone only | pdf | not individually run | not individually verified | see verification summary |
| crop-pdf | /[locale]/tools/crop-pdf | crop | crop | standalone only | pdf | not individually run | not individually verified | see verification summary |
| extract-pages | /[locale]/tools/extract-pages | extract | extract | wired | pdf | not individually run | not individually verified | see verification summary |
| organize-pdf | /[locale]/tools/organize-pdf | organize | organize | wired | pdf | not individually run | not individually verified | see verification summary |
| delete-pages | /[locale]/tools/delete-pages | delete | delete | wired | pdf | not individually run | not individually verified | see verification summary |
| bookmark | /[locale]/tools/bookmark | bookmark | bookmark | standalone only | pdf | not individually run | not individually verified | see verification summary |
| table-of-contents | /[locale]/tools/table-of-contents | table-of-contents | table-of-contents | wired | pdf | not individually run | not individually verified | see verification summary |
| page-numbers | /[locale]/tools/page-numbers | page-numbers | page-numbers | wired | pdf | not individually run | not individually verified | see verification summary |
| add-watermark | /[locale]/tools/add-watermark | watermark | watermark, extract | wired | pdf | not individually run | not individually verified | see verification summary |
| header-footer | /[locale]/tools/header-footer | header-footer | header-footer | wired | pdf | not individually run | not individually verified | see verification summary |
| invert-colors | /[locale]/tools/invert-colors | invert-colors | invert-colors | wired | pdf | not individually run | not individually verified | see verification summary |
| background-color | /[locale]/tools/background-color | background-color | background-color | wired | pdf | not individually run | not individually verified | see verification summary |
| text-color | /[locale]/tools/text-color | text-color | text-color | wired | pdf | not individually run | not individually verified | see verification summary |
| add-stamps | /[locale]/tools/add-stamps | stamps | inline / delegated; inspect component | wired | pdf | not individually run | not individually verified | see verification summary |
| remove-annotations | /[locale]/tools/remove-annotations | remove-annotations | remove-annotations | wired | pdf | not individually run | not individually verified | see verification summary |
| form-filler | /[locale]/tools/form-filler | form-filler | form-filler | standalone only | pdf | not individually run | not individually verified | see verification summary |
| form-creator | /[locale]/tools/form-creator | form-creator | form-creator | standalone only | pdf | not individually run | not individually verified | see verification summary |
| remove-blank-pages | /[locale]/tools/remove-blank-pages | remove-blank-pages | remove-blank-pages | wired | pdf | not individually run | not individually verified | see verification summary |
| image-to-pdf | /[locale]/tools/image-to-pdf | image-to-pdf | image-to-pdf | wired | pdf | not individually run | not individually verified | see verification summary |
| png-to-pdf | /[locale]/tools/png-to-pdf | image-to-pdf | image-to-pdf | wired | pdf | not individually run | not individually verified | see verification summary |
| webp-to-pdf | /[locale]/tools/webp-to-pdf | image-to-pdf | image-to-pdf | wired | pdf | not individually run | not individually verified | see verification summary |
| svg-to-pdf | /[locale]/tools/svg-to-pdf | image-to-pdf | image-to-pdf | wired | pdf | not individually run | not individually verified | see verification summary |
| bmp-to-pdf | /[locale]/tools/bmp-to-pdf | image-to-pdf | image-to-pdf | wired | pdf | not individually run | not individually verified | see verification summary |
| heic-to-pdf | /[locale]/tools/heic-to-pdf | image-to-pdf | image-to-pdf | wired | pdf | not individually run | not individually verified | see verification summary |
| tiff-to-pdf | /[locale]/tools/tiff-to-pdf | image-to-pdf | image-to-pdf | wired | pdf | not individually run | not individually verified | see verification summary |
| txt-to-pdf | /[locale]/tools/txt-to-pdf | text-to-pdf | text-to-pdf | wired | pdf | not individually run | not individually verified | see verification summary |
| json-to-pdf | /[locale]/tools/json-to-pdf | json-to-pdf | json-to-pdf | wired | pdf | not individually run | not individually verified | see verification summary |
| psd-to-pdf | /[locale]/tools/psd-to-pdf | psd-to-pdf | image-to-pdf | wired | pdf | not individually run | not individually verified | see verification summary |
| word-to-pdf | /[locale]/tools/word-to-pdf | word-to-pdf | word-to-pdf | wired | pdf | not individually run | not individually verified | see verification summary |
| excel-to-pdf | /[locale]/tools/excel-to-pdf | excel-to-pdf | excel-to-pdf, excel-to-pdf-pyodide | wired | pdf | not individually run | not individually verified | see verification summary |
| pptx-to-pdf | /[locale]/tools/pptx-to-pdf | pptx-to-pdf | pptx-to-pdf | wired | pdf | not individually run | not individually verified | see verification summary |
| xps-to-pdf | /[locale]/tools/xps-to-pdf | xps-to-pdf | xps-to-pdf | wired | pdf | not individually run | not individually verified | see verification summary |
| rtf-to-pdf | /[locale]/tools/rtf-to-pdf | rtf-to-pdf | rtf-to-pdf | wired | pdf | not individually run | not individually verified | see verification summary |
| epub-to-pdf | /[locale]/tools/epub-to-pdf | epub-to-pdf | epub-to-pdf | wired | pdf | not individually run | not individually verified | see verification summary |
| mobi-to-pdf | /[locale]/tools/mobi-to-pdf | mobi-to-pdf | mobi-to-pdf | wired | pdf | not individually run | not individually verified | see verification summary |
| djvu-to-pdf | /[locale]/tools/djvu-to-pdf | djvu-to-pdf | djvu-to-pdf | wired | pdf | not individually run | not individually verified | see verification summary |
| fb2-to-pdf | /[locale]/tools/fb2-to-pdf | fb2-to-pdf | fb2-to-pdf | wired | pdf | not individually run | not individually verified | see verification summary |
| pdf-to-jpg | /[locale]/tools/pdf-to-jpg | pdf-to-image | pdf-to-image | wired | jpg | not individually run | not individually verified | see verification summary |
| pdf-to-png | /[locale]/tools/pdf-to-png | pdf-to-image | pdf-to-image | wired | png | not individually run | not individually verified | see verification summary |
| pdf-to-webp | /[locale]/tools/pdf-to-webp | pdf-to-image | pdf-to-image | wired | webp | not individually run | not individually verified | see verification summary |
| pdf-to-bmp | /[locale]/tools/pdf-to-bmp | pdf-to-image | pdf-to-image | wired | bmp | not individually run | not individually verified | see verification summary |
| pdf-to-tiff | /[locale]/tools/pdf-to-tiff | pdf-to-tiff/PDFToTIFFTool | pdf-to-tiff | wired | tiff | not individually run | not individually verified | see verification summary |
| pdf-to-cbz | /[locale]/tools/pdf-to-cbz | pdf-to-cbz/PDFToCBZTool | pdf-to-cbz | wired | cbz | not individually run | not individually verified | see verification summary |
| pdf-to-svg | /[locale]/tools/pdf-to-svg | pdf-to-svg | pdf-to-svg | wired | svg | not individually run | not individually verified | see verification summary |
| pdf-to-greyscale | /[locale]/tools/pdf-to-greyscale | pdf-to-greyscale | pdf-to-greyscale | wired | pdf | not individually run | not individually verified | see verification summary |
| pdf-to-json | /[locale]/tools/pdf-to-json | pdf-to-json | pdf-to-json | wired | json | not individually run | not individually verified | see verification summary |
| pdf-to-docx | /[locale]/tools/pdf-to-docx | pdf-to-docx | pdf-to-docx | wired | docx | not individually run | not individually verified | see verification summary |
| pdf-to-pptx | /[locale]/tools/pdf-to-pptx | pdf-to-pptx | pdf-to-pptx | wired | pptx | not individually run | not individually verified | see verification summary |
| pdf-to-excel | /[locale]/tools/pdf-to-excel | pdf-to-excel | pdf-to-excel | wired | xlsx | not individually run | not individually verified | see verification summary |
| pdf-to-markdown | /[locale]/tools/pdf-to-markdown | pdf-to-markdown | pdf-to-markdown | wired | md | not individually run | not individually verified | see verification summary |
| ocr-pdf | /[locale]/tools/ocr-pdf | ocr | ocr | wired | pdf | not individually run | not individually verified | see verification summary |
| alternate-merge | /[locale]/tools/alternate-merge | alternate-merge | inline / delegated; inspect component | wired | pdf | not individually run | not individually verified | see verification summary |
| add-attachments | /[locale]/tools/add-attachments | add-attachments | attachments | standalone only | pdf | not individually run | not individually verified | see verification summary |
| extract-attachments | /[locale]/tools/extract-attachments | extract-attachments | attachments | wired | zip | not individually run | not individually verified | see verification summary |
| extract-images | /[locale]/tools/extract-images | extract-images | extract-images | wired | zip | not individually run | not individually verified | see verification summary |
| edit-attachments | /[locale]/tools/edit-attachments | edit-attachments | attachments | standalone only | pdf | not individually run | not individually verified | see verification summary |
| divide-pages | /[locale]/tools/divide-pages | divide | divide | wired | pdf | not individually run | not individually verified | see verification summary |
| add-blank-page | /[locale]/tools/add-blank-page | add-blank-page | add-blank-page | wired | pdf | not individually run | not individually verified | see verification summary |
| reverse-pages | /[locale]/tools/reverse-pages | reverse | reverse | wired | pdf | not individually run | not individually verified | see verification summary |
| rotate-custom | /[locale]/tools/rotate-custom | rotate-custom/RotateCustomTool | rotate-custom-processor | standalone only | pdf | not individually run | not individually verified | see verification summary |
| rotate-pdf | /[locale]/tools/rotate-pdf | rotate | rotate | wired | pdf | not individually run | not individually verified | see verification summary |
| overlay-pdf | /[locale]/tools/overlay-pdf | overlay/OverlayPDFTool | overlay | standalone only | pdf | not individually run | not individually verified | see verification summary |
| add-page-labels | /[locale]/tools/add-page-labels | page-labels/AddPageLabelsTool | page-labels | standalone only | pdf | not individually run | not individually verified | see verification summary |
| timestamp-pdf | /[locale]/tools/timestamp-pdf | timestamp/TimestampPDFTool | timestamp | standalone only | pdf | not individually run | not individually verified | see verification summary |
| n-up-pdf | /[locale]/tools/n-up-pdf | n-up | n-up | wired | pdf | not individually run | not individually verified | see verification summary |
| grid-combine | /[locale]/tools/grid-combine | grid-combine | grid-combine | wired | pdf | not individually run | not individually verified | see verification summary |
| combine-single-page | /[locale]/tools/combine-single-page | combine-single-page | combine-single-page | wired | pdf | not individually run | not individually verified | see verification summary |
| view-metadata | /[locale]/tools/view-metadata | view-metadata | inline / delegated; inspect component | standalone only | json | not individually run | not individually verified | see verification summary |
| edit-metadata | /[locale]/tools/edit-metadata | edit-metadata | edit-metadata | wired | pdf | not individually run | not individually verified | see verification summary |
| pdf-to-zip | /[locale]/tools/pdf-to-zip | pdf-to-zip | pdf-to-zip | wired | zip | not individually run | not individually verified | see verification summary |
| compare-pdfs | /[locale]/tools/compare-pdfs | compare-pdfs | inline / delegated; inspect component | standalone only | pdf | not individually run | not individually verified | see verification summary |
| posterize-pdf | /[locale]/tools/posterize-pdf | posterize | posterize | wired | pdf | not individually run | not individually verified | see verification summary |
| fix-page-size | /[locale]/tools/fix-page-size | fix-page-size | fix-page-size | wired | pdf | not individually run | not individually verified | see verification summary |
| linearize-pdf | /[locale]/tools/linearize-pdf | linearize | linearize | wired | pdf | not individually run | not individually verified | see verification summary |
| page-dimensions | /[locale]/tools/page-dimensions | page-dimensions | page-dimensions | standalone only | json | not individually run | not individually verified | see verification summary |
| remove-restrictions | /[locale]/tools/remove-restrictions | remove-restrictions | remove-restrictions | wired | pdf | not individually run | not individually verified | see verification summary |
| repair-pdf | /[locale]/tools/repair-pdf | repair | repair | wired | pdf | not individually run | not individually verified | see verification summary |
| encrypt-pdf | /[locale]/tools/encrypt-pdf | encrypt | encrypt | wired | pdf | not individually run | not individually verified | see verification summary |
| sanitize-pdf | /[locale]/tools/sanitize-pdf | sanitize | sanitize | wired | pdf | not individually run | not individually verified | see verification summary |
| find-and-redact | /[locale]/tools/find-and-redact | find-and-redact | find-and-redact | standalone only | pdf | not individually run | not individually verified | see verification summary |
| redact-pdf | /[locale]/tools/redact-pdf | redact | redact | standalone only | pdf | not individually run | not individually verified | see verification summary |
| decrypt-pdf | /[locale]/tools/decrypt-pdf | decrypt | decrypt | wired | pdf | not individually run | not individually verified | see verification summary |
| flatten-pdf | /[locale]/tools/flatten-pdf | flatten | flatten | wired | pdf | not individually run | not individually verified | see verification summary |
| remove-metadata | /[locale]/tools/remove-metadata | remove-metadata | remove-metadata | wired | pdf | not individually run | not individually verified | see verification summary |
| change-permissions | /[locale]/tools/change-permissions | change-permissions | change-permissions | wired | pdf | not individually run | not individually verified | see verification summary |
| digital-sign-pdf | /[locale]/tools/digital-sign-pdf | digital-sign | digital-sign | wired | pdf | not individually run | not individually verified | see verification summary |
| validate-signature | /[locale]/tools/validate-signature | validate-signature | validate-signature | standalone only | json | not individually run | not individually verified | see verification summary |
| deskew-pdf | /[locale]/tools/deskew-pdf | deskew | deskew | wired | pdf | not individually run | not individually verified | see verification summary |
| pdf-booklet | /[locale]/tools/pdf-booklet | pdf-booklet | booklet | wired | pdf | not individually run | not individually verified | see verification summary |
| rasterize-pdf | /[locale]/tools/rasterize-pdf | rasterize | rasterize | wired | image | not individually run | not individually verified | see verification summary |
| markdown-to-pdf | /[locale]/tools/markdown-to-pdf | markdown-to-pdf | markdown-to-pdf | wired | pdf | not individually run | not individually verified | see verification summary |
| email-to-pdf | /[locale]/tools/email-to-pdf | email-to-pdf | email-to-pdf | wired | pdf | not individually run | not individually verified | see verification summary |
| cbz-to-pdf | /[locale]/tools/cbz-to-pdf | cbz-to-pdf | cbz-to-pdf | wired | pdf | not individually run | not individually verified | see verification summary |
| pdf-to-pdfa | /[locale]/tools/pdf-to-pdfa | pdf-to-pdfa | pdf-to-pdfa | wired | pdf | not individually run | not individually verified | see verification summary |
| font-to-outline | /[locale]/tools/font-to-outline | font-to-outline | font-to-outline | wired | pdf | not individually run | not individually verified | see verification summary |
| extract-tables | /[locale]/tools/extract-tables | extract-tables | extract-tables | wired | data | not individually run | not individually verified | see verification summary |
| ocg-manager | /[locale]/tools/ocg-manager | ocg-manager | ocg-manager | standalone only | .pdf | not individually run | not individually verified | see verification summary |
| pdf-reader | /[locale]/tools/pdf-reader | pdf-reader | inline / delegated; inspect component | standalone only | view | not individually run | not individually verified | see verification summary |
| ai-pdf-reflower | /[locale]/tools/ai-pdf-reflower | ai-pdf-reflower/AIPDFReflowerTool | ai-pdf-reflower | standalone only | md | not individually run | not individually verified | see verification summary |
| citation-linker | /[locale]/tools/citation-linker | citation-linker/CitationLinkerTool | citation-linker | standalone only | pdf | not individually run | not individually verified | see verification summary |
| vector-extractor | /[locale]/tools/vector-extractor | vector-extractor/PDFVectorExtractorTool | vector-extractor | standalone only | svg | not individually run | not individually verified | see verification summary |
| deep-sanitize | /[locale]/tools/deep-sanitize | deep-sanitize/DeepSanitizeTool | deep-sanitize | standalone only | pdf | not individually run | not individually verified | see verification summary |
| booklet-folding-simulator | /[locale]/tools/booklet-folding-simulator | booklet-folding-simulator/BookletFoldingSimulatorTool | booklet-folding-simulator | standalone only | pdf | not individually run | not individually verified | see verification summary |
| pdf-to-slide | /[locale]/tools/pdf-to-slide | pdf-to-slide/PDFToSlideTool | pdf-to-slide | standalone only | pptx | not individually run | not individually verified | see verification summary |
| form-logic-designer | /[locale]/tools/form-logic-designer | form-logic-designer/FormLogicDesignerTool | form-logic-designer | standalone only | pdf | not individually run | not individually verified | see verification summary |
| eink-optimizer | /[locale]/tools/eink-optimizer | eink-optimizer/EinkOptimizerTool | eink-optimizer | standalone only | pdf | not individually run | not individually verified | see verification summary |
| cert-cryptor | /[locale]/tools/cert-cryptor | cert-cryptor/CertCryptorTool | cert-cryptor | standalone only | pdf | not individually run | not individually verified | see verification summary |
| passport-id-composer | /[locale]/tools/passport-id-composer | passport-id-composer/PassportIdComposerTool | passport-id-composer | standalone only | pdf | not individually run | not individually verified | see verification summary |
| annotation-exporter | /[locale]/tools/annotation-exporter | annotation-exporter/AnnotationExporterTool | annotation-exporter | standalone only | md | not individually run | not individually verified | see verification summary |
| batch-watermark-remover | /[locale]/tools/batch-watermark-remover | batch-watermark-remover/BatchWatermarkRemoverTool | batch-watermark-remover | standalone only | pdf | not individually run | not individually verified | see verification summary |
| smart-data-redactor | /[locale]/tools/smart-data-redactor | smart-data-redactor/SmartDataRedactorTool | smart-data-redactor | standalone only | pdf | not individually run | not individually verified | see verification summary |
| bookmarks-auto-generator | /[locale]/tools/bookmarks-auto-generator | bookmarks-auto-generator/BookmarksAutoGeneratorTool | bookmarks-auto-generator | standalone only | pdf | not individually run | not individually verified | see verification summary |
| batch-barcode-injector | /[locale]/tools/batch-barcode-injector | batch-barcode-injector/BatchBarcodeInjectorTool | batch-barcode-injector | standalone only | pdf | not individually run | not individually verified | see verification summary |
| signature-ink-optimizer | /[locale]/tools/signature-ink-optimizer | signature-ink-optimizer/SignatureInkOptimizerTool | signature-ink-optimizer | standalone only | png | not individually run | not individually verified | see verification summary |
| dead-link-debugger | /[locale]/tools/dead-link-debugger | dead-link-debugger/DeadLinkDebuggerTool | dead-link-debugger | standalone only | pdf | not individually run | not individually verified | see verification summary |
| interactive-toc-generator | /[locale]/tools/interactive-toc-generator | interactive-toc-generator/InteractiveTocGeneratorTool | interactive-toc-generator | standalone only | pdf | not individually run | not individually verified | see verification summary |
| global-invoice-parser | /[locale]/tools/global-invoice-parser | global-invoice-parser/GlobalInvoiceParserTool | global-invoice-parser | standalone only | pdf | not individually run | not individually verified | see verification summary |
| pdf-deskew-aligner | /[locale]/tools/pdf-deskew-aligner | pdf-deskew-aligner/PdfDeskewAlignerTool | pdf-deskew-aligner | standalone only | pdf | not individually run | not individually verified | see verification summary |
| pdf-two-column-reflower | /[locale]/tools/pdf-two-column-reflower | pdf-two-column-reflower/PdfTwoColumnReflowerTool | pdf-two-column-reflower | standalone only | pdf | not individually run | not individually verified | see verification summary |
| pdf-page-resizer-uniform | /[locale]/tools/pdf-page-resizer-uniform | pdf-page-resizer-uniform/PdfPageResizerUniformTool | pdf-page-resizer-uniform | standalone only | pdf | not individually run | not individually verified | see verification summary |
| handwriting-ink-contrast-booster | /[locale]/tools/handwriting-ink-contrast-booster | handwriting-ink-contrast-booster/HandwritingInkContrastBoosterTool | handwriting-ink-contrast-booster | standalone only | pdf | not individually run | not individually verified | see verification summary |
| pdf-spine-bookbinder | /[locale]/tools/pdf-spine-bookbinder | pdf-spine-bookbinder/PdfSpineBookbinderTool | pdf-spine-bookbinder | standalone only | pdf | not individually run | not individually verified | see verification summary |
| pdf-signature-anchor-helper | /[locale]/tools/pdf-signature-anchor-helper | pdf-signature-anchor-helper/PdfSignatureAnchorHelperTool | pdf-signature-anchor-helper | standalone only | pdf | not individually run | not individually verified | see verification summary |
| pdf-lossless-slicer | /[locale]/tools/pdf-lossless-slicer | pdf-lossless-slicer/PdfLosslessSlicerTool | pdf-lossless-slicer | standalone only | pdf | not individually run | not individually verified | see verification summary |
| pdf-scratchpad-canvas | /[locale]/tools/pdf-scratchpad-canvas | pdf-scratchpad-canvas/PdfScratchpadCanvasTool | pdf-scratchpad-canvas | standalone only | pdf | not individually run | not individually verified | see verification summary |
| photo-tiling-prepress | /[locale]/tools/photo-tiling-prepress | photo-tiling-prepress/PhotoTilingPrepressTool | photo-tiling-prepress | standalone only | pdf | not individually run | not individually verified | see verification summary |
