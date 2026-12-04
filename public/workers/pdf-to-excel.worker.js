import { loadPyodide } from '/pymupdf-wasm/pyodide.js';

const basePath = '/pymupdf-wasm/';
let pyodide = null;
let initPromise = null;

async function init() {
    if (pyodide) return pyodide;

    self.postMessage({ type: 'status', message: 'Loading Python environment...' });

    pyodide = await loadPyodide({
        indexURL: basePath,
        fullStdLib: false
    });

    self.postMessage({ type: 'status', message: 'Installing dependencies...' });

    // Helper to install packages from local path
    const install = async (filename) => {
        await pyodide.loadPackage(basePath + filename);
    };

    // Install dependencies in order
    await install('six-1.17.0-py2.py3-none-any.whl');
    await install('pytz-2025.1-py2.py3-none-any.whl');
    await install('python_dateutil-2.9.0.post0-py2.py3-none-any.whl');
    await install('numpy-2.2.5-cp313-cp313-pyodide_2025_0_wasm32.whl');

    self.postMessage({ type: 'status', message: 'Installing Pandas...' });
    await install('pandas-2.2.3-cp313-cp313-pyodide_2025_0_wasm32.whl');

    await install('et_xmlfile-2.0.0-py3-none-any.whl');
    await install('openpyxl-3.1.5-py2.py3-none-any.whl');

    await install('pymupdf-1.26.3-cp313-none-pyodide_2025_0_wasm32.whl');

    // Define the python processing script
    self.postMessage({ type: 'status', message: 'Initializing converter script...' });

    pyodide.runPython(`
import fitz
import pandas as pd
import io
import js

def convert_pdf_to_excel(input_bytes, options=None):
    if hasattr(input_bytes, "to_py"):
        input_bytes = input_bytes.to_py().tobytes()

    # Find genuine tables first. Blank/scan-only input should never be
    # advertised as a successful XLSX with a placeholder "Info" sheet.
    pages = []
    with fitz.open(stream=input_bytes, filetype="pdf") as doc:
        for index, page in enumerate(doc):
            frames = [tab.to_pandas() for tab in page.find_tables().tables]
            if frames:
                pages.append((index, frames))

    if not pages:
        raise ValueError("No readable tables were found. For scanned PDFs, run OCR before exporting to Excel.")

    output = io.BytesIO()
    with pd.ExcelWriter(output, engine="openpyxl") as writer:
        for index, frames in pages:
            row = 0
            name = f"Page {index + 1}"
            for frame in frames:
                frame.to_excel(writer, sheet_name=name, startrow=row, index=False)
                row += len(frame) + 2
            # Imported table text is data, never an Excel formula.
            for cells in writer.sheets[name].iter_rows():
                for cell in cells:
                    if cell.data_type == "f":
                        cell.data_type = "s"
    return output.getvalue()
`);

    return pyodide;
}

self.onmessage = async (event) => {
    const { type, data, options } = event.data;

    try {
        if (type === 'init') {
            if (!initPromise) initPromise = init();
            await initPromise;
            self.postMessage({ type: 'ready' });
            return;
        }

        if (type === 'convert') {
            if (!pyodide) {
                if (!initPromise) initPromise = init();
                await initPromise;
            }

            self.postMessage({ type: 'status', message: 'Processing PDF...' });

            const pdfToExcel = pyodide.globals.get('convert_pdf_to_excel');
            const resultProxy = pdfToExcel(data, options);

            // Convert Python bytes to JS Uint8Array
            const excelBytes = resultProxy.toJs();
            resultProxy.destroy();

            self.postMessage({
                type: 'complete',
                data: excelBytes
            }, [excelBytes.buffer]);
        }
    } catch (error) {
        console.error('Worker error:', error);
        self.postMessage({ type: 'error', message: error.message });
    }
};
