import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { describe, expect, it } from 'vitest';
import { BIDI_FORMATTING } from '@/lib/pdf/utils/conversion-fonts';
import { getRecognizedWords } from '@/lib/pdf/processors/ocr';

const run = promisify(execFile);

describe('bundled Tesseract OCR language data', () => {
  it('recognizes known English and Arabic text from a generated image offline', async () => {
    // The test suite normally runs inside jsdom. Launch the unmodified node
    // worker in a process with no DOM, so Tesseract resolves local file paths.
    const { stdout } = await run(process.execPath, ['--input-type=module', '-e', `
      import { resolve } from 'node:path';
      import { createWorker, OEM, PSM } from 'tesseract.js';
      const worker = await createWorker('eng+ara', OEM.LSTM_ONLY, {
        langPath: resolve('public/ocr/models'),
        cacheMethod: 'none',
      });
      try {
        await worker.setParameters({ tessedit_pageseg_mode: PSM.SINGLE_BLOCK });
        const { data } = await worker.recognize(
          resolve('src/__tests__/fixtures/conversion/ocr-en-ar-synthetic.png'),
          {},
          { text: true, blocks: true },
        );
        process.stdout.write(JSON.stringify(data));
      } finally {
        await worker.terminate();
      }
    `], { timeout: 25_000 });

    const data = JSON.parse(stdout);
    expect(data.text).toContain('INVOICE TOTAL');
    expect(data.text).toContain('مرحبا بالعالم');
    const words = getRecognizedWords(data);
    expect(words.map(word => word.text.replace(BIDI_FORMATTING, ''))).toEqual(expect.arrayContaining(['INVOICE', 'TOTAL', 'مرحبا', 'بالعالم']));
    expect(words.every(word => word.confidence! > 0 && word.bbox.x1 > word.bbox.x0)).toBe(true);
  }, 30_000);
});
