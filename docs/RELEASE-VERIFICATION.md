# 90 PDF Android release verification

This is an evidence summary, not a certificate for every tool. The generated
[tool audit](./TOOL-AUDIT.md) identifies every registered route, expected output,
processor imports and workflow availability. A routed or wired tool is not
automatically a tested tool.

## Reproducible gates

Run a clean `npm ci`, `node scripts/audit-tools.mjs --check`,
`npx tsc --noEmit`, `npm test -- --maxWorkers=2 --minWorkers=1`,
`node scripts/test-pdf-engines-wasm.cjs` and `BUILDING_TAURI=true npm run build`.
`node scripts/verify-android-assets.mjs` checks the resulting Android export
and drops two redundant compressed assets. It is intended for a fresh export.
The Android build compiles ARM64 Rust/Java, checks the package ID, launcher,
ABI, APK archive, alignment and signatures. Publication binds the identical
download to the successful source SHA and archive SHA-256.

## What has behavioral evidence

- Synthetic PDF fixtures reopen outputs and verify page count/order, rotation,
  duplicates, selection, sparse/blank pages, annotations, form appearance,
  metadata/attachments, compression and readable text. The bundled PyMuPDF
  smoke check tests baking an actual annotation and reopening optimized output.
- The Studio tests exercise undo/redo, open/import, Arabic labels,
  non-destructive page batches, PDF.js form snapshots, export results including
  ZIPs, cancellation and keeping failed/cancelled saves available to retry.
- Tests exercise the actual Android SAF object shape, empty and duplicate
  selection, cancellation, streamed reads, save verification, native open
  and share choosers, and the print adapter contract. ARM64 Rust was also
  cross-checked with locked dependencies. Native device/provider behavior
  is not established by mocked bridge tests.
- Synthetic scan tests use the bundled Arabic and English OCR model data.
  UTF-8 Arabic/English text is extracted from a real PDF output. Conversion
  tests parse actual BMP/TIFF bytes, CSV, escaped HTML and ZIP payloads.
  Browser WASM checks include editable text in DOCX and selected table cells
  in XLSX. PDF to PPTX embeds one image per page; it does not produce editable
  PowerPoint page content. Verify conversion fidelity on the source documents
  representative of the intended workflow.
- RSA detached CMS checks actual covered bytes and distinguishes altered
  signatures and trust. This is not a CA trust/revocation service. Certificate
  encryption is not equivalent to password protection and is not reported as
  completed when unsupported. Do not rely on unverified redaction, trusted
  timestamps or other compliance claims without independent validation.

## Scope and known constraints

The Android-like responsive browser checks do not replace a real Android
WebView, content provider, printer or device installation smoke test. App-facing
Arabic and English are the active locales; other catalogs are retained and
not all inherited text across 136 dedicated screens was linguistically checked.
OCR accuracy and table/column reconstruction depend on image quality and
source structure. Office layout fidelity may depend on the target WebView
honoring cross-origin isolation; some formats have reduced-fidelity
alternatives. Legacy formats such as DjVu may be unavailable in the Android
build without a permitted local converter. PDF to HTML/TXT exports selectable
text, not the original visual layout, and HTML to PDF does not fetch remote
resources. HEIC support depends on the platform decoder.

The legacy PDF.js SVG code has evaluation disabled; retaining vector SVG
output still depends on that legacy toolchain. This change does not declare
the entire dependency graph free of known advisories. Check the installed
lockfile and production dependency audit before public distribution.

A temporary CI signature is sufficient for a test install of the APK but
cannot upgrade an installed application signed with a different key.
Persistent Android signing must use the authorized existing secrets, not a
key committed to this repository. Only the main build can use those secrets.
