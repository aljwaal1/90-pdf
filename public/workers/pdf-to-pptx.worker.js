/**
 * PDF to PPTX Worker (via Pyodide + PyMuPDF + python-pptx)
 * 
 * Converts PDF pages to images and creates a PPTX with each page as a slide.
 */

import { loadPyodide } from '/pymupdf-wasm/pyodide.js';

let pyodide = null;
let initPromise = null;

async function init() {
    if (pyodide) return pyodide;

    self.postMessage({ type: 'status', message: 'Loading Python environment...' });

    // Initialize Pyodide
    pyodide = await loadPyodide({
        indexURL: '/pymupdf-wasm/',
        fullStdLib: false
    });

    self.postMessage({ type: 'status', message: 'Installing dependencies...' });

    const install = async (url) => {
        await pyodide.loadPackage(url);
    };

    const basePath = '/pymupdf-wasm/';

    // Mock missing non-critical dependencies
    pyodide.runPython(`
    import sys
    from types import ModuleType
    
    # Mock tqdm (used for progress bars)
    tqdm_mod = ModuleType("tqdm")
    def tqdm(iterable=None, *args, **kwargs):
        return iterable if iterable else []
    tqdm_mod.tqdm = tqdm
    sys.modules["tqdm"] = tqdm_mod
  `);

    // Install required packages
    // Install Pillow (local wheel)
    self.postMessage({ type: 'status', message: 'Installing Pillow...' });
    await install(basePath + 'pillow-11.2.1-cp313-cp313-pyodide_2025_0_wasm32.whl');

    await install(basePath + 'typing_extensions-4.12.2-py3-none-any.whl');
    await install(basePath + 'lxml-5.4.0-cp313-cp313-pyodide_2025_0_wasm32.whl');
    await install(basePath + 'pymupdf-1.26.3-cp313-none-pyodide_2025_0_wasm32.whl');

    // Install python-pptx and its dependency
    self.postMessage({ type: 'status', message: 'Installing python-pptx...' });
    await install(basePath + 'python_pptx-1.0.2-py3-none-any.whl');

    // Define the python processing script
    self.postMessage({ type: 'status', message: 'Initializing converter script...' });

    pyodide.runPython(`
import os
import io
import fitz  # PyMuPDF
from pptx import Presentation
from pptx.util import Inches, Emu

def convert_pdf_to_pptx(input_obj, dpi=150):
    """
    Convert PDF to PPTX by rendering each page as an image and adding to slides.
    """
    # Convert JsProxy to bytes
    if hasattr(input_obj, "to_py"):
        input_bytes = input_obj.to_py()
    else:
        input_bytes = input_obj

    # PPTX has one slide size for the whole presentation, not per slide.
    # Preserve the shape of mixed-layout input by letterboxing other pages.
    prs = Presentation()
    with fitz.open(stream=input_bytes, filetype="pdf") as pdf_doc:
        if not len(pdf_doc):
            raise ValueError("The PDF contains no pages.")
        first = pdf_doc[0].rect
        if not (first.width > 0 and first.height > 0):
            raise ValueError("The first PDF page has invalid dimensions.")
        # PowerPoint's slide dimensions must be between 1 and 56 inches.
        max_side = max(first.width, first.height)
        prs.slide_width = Inches(max(1, 10 * first.width / max_side))
        prs.slide_height = Inches(max(1, 10 * first.height / max_side))
        slide_width = prs.slide_width
        slide_height = prs.slide_height

        for page_num in range(len(pdf_doc)):
            page = pdf_doc[page_num]
            rect = page.rect
            if rect.is_empty:
                raise ValueError(f"Page {page_num + 1} has no renderable area.")
            # Keep raster memory bounded on Android even for poster-sized pages.
            scale = min(dpi / 72, (12_000_000 / (rect.width * rect.height)) ** 0.5,
                        8192 / max(rect.width, rect.height))
            pix = page.get_pixmap(matrix=fitz.Matrix(scale, scale), alpha=False)
            image = io.BytesIO(pix.tobytes("png"))
            blank_layout = prs.slide_layouts[6]
            slide = prs.slides.add_slide(blank_layout)
            fit = min(slide_width / rect.width, slide_height / rect.height)
            width = Emu(rect.width * fit)
            height = Emu(rect.height * fit)
            slide.shapes.add_picture(
                image,
                left=Emu((slide_width - width) / 2),
                top=Emu((slide_height - height) / 2),
                width=width,
                height=height,
            )
        # Save presentation to bytes
    output = io.BytesIO()
    prs.save(output)
    output.seek(0)
    pptx_bytes = output.read()
    
    return pptx_bytes
  `);

    return pyodide;
}

self.onmessage = async (event) => {
    const { type, id, data } = event.data;

    try {
        if (type === 'init') {
            if (!initPromise) initPromise = init();
            await initPromise;
            self.postMessage({ id, type: 'init-complete' });
            return;
        }

        if (type === 'convert') {
            if (!pyodide) {
                if (!initPromise) initPromise = init();
                await initPromise;
            }

            const { file, dpi = 150 } = data;
            const arrayBuffer = await file.arrayBuffer();
            const inputBytes = new Uint8Array(arrayBuffer);

            self.postMessage({ type: 'status', message: 'Converting PDF pages to slides...' });

            // Call Python function
            const convertFunc = pyodide.globals.get('convert_pdf_to_pptx');
            const resultProxy = convertFunc(inputBytes, dpi);
            const resultBytes = resultProxy.toJs();
            resultProxy.destroy();

            const resultBlob = new Blob([resultBytes], {
                type: 'application/vnd.openxmlformats-officedocument.presentationml.presentation'
            });

            self.postMessage({
                id,
                type: 'convert-complete',
                result: resultBlob
            });
        }

    } catch (error) {
        console.error('Worker error:', error);
        self.postMessage({
            id,
            type: 'error',
            error: error.message || String(error)
        });
    }
};
