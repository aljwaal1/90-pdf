'use client';

import { useRef, useState } from 'react';
import { useLocale } from 'next-intl';
import { FileUploader } from '../FileUploader';
import { DownloadButton } from '../DownloadButton';
import { Button } from '../../ui/Button';
import {
  createPortableConversionProcessor,
  type PortableConversionMode,
} from '@/lib/pdf/processors/portable-conversion';

const notes = {
  'pdf-to-html': {
    en: 'Extracts readable text into an HTML page. Images and the original PDF layout are not retained.',
    ar: 'تستخرج النص المقروء إلى HTML. لا تُحفظ الصور ولا التنسيقات الأصلية لملف PDF.',
  },
  'pdf-to-txt': {
    en: 'Extracts readable text into a UTF-8 text file. Run OCR first if the PDF is a scan.',
    ar: 'تستخرج النص المقروء إلى ملف UTF-8. شغّل التعرف الضوئي أولًا إذا كان الملف مسحًا ضوئيًا.',
  },
  'pdf-to-csv': {
    en: 'Extracts tables based on text alignment. Check the columns after export; scanned documents need OCR first.',
    ar: 'تستخرج الجداول بناءً على محاذاة النص. راجع الأعمدة بعد التصدير، وشغّل التعرف الضوئي أولًا للصور الممسوحة.',
  },
  'html-to-pdf': {
    en: 'Converts the readable text of an HTML file to PDF. Styles, scripts, images, and external resources are not loaded.',
    ar: 'تحوّل النص المقروء في ملف HTML إلى PDF. لا تُحمّل التنسيقات الخارجية أو السكربتات أو الصور.',
  },
} as const;

export function PortableConversionTool({ mode }: { mode: PortableConversionMode }) {
  const locale = useLocale() === 'ar' ? 'ar' : 'en';
  const [file, setFile] = useState<File | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [output, setOutput] = useState<{ file: Blob; name: string } | null>(null);
  const [progress, setProgress] = useState<number | null>(null);
  const processing = useRef(false);
  const inputHtml = mode === 'html-to-pdf';

  async function convert() {
    if (!file || processing.current) return;
    processing.current = true;
    setError(null);
    setOutput(null);
    setProgress(0);
    try {
      const processor = createPortableConversionProcessor(mode);
      const result = await processor.process({ files: [file], options: {} }, setProgress);
      if (result.success && result.result && !Array.isArray(result.result) && result.result.size && result.filename) {
        setOutput({ file: result.result, name: result.filename });
      } else {
        const message = result.error?.message;
        const noText = message?.startsWith('No readable') || message?.includes('contains no readable text');
        const noTable = message?.startsWith('No tables');
        setError(locale === 'ar'
          ? noTable
            ? 'لم يُعثر على جداول. جرّب التعرف الضوئي إذا كان الملف ممسوحًا.'
            : noText
              ? 'لم يُعثر على نص قابل للقراءة. جرّب التعرف الضوئي للمستندات الممسوحة.'
              : 'تعذّر تحويل الملف. تحقّق من نوعه ومن أنه قابل للفتح.'
          : message || 'Could not convert the file.');
      }
    } catch {
      setError(locale === 'ar' ? 'تعذّر تحويل الملف.' : 'Could not convert the file.');
    } finally {
      setProgress(null);
      processing.current = false;
    }
  }

  return <section className="space-y-4">
    <p className="text-sm">{notes[mode][locale]}</p>
    <FileUploader
      accept={inputHtml ? ['.html', '.htm', 'text/html'] : ['.pdf', 'application/pdf']}
      multiple={false}
      maxFiles={1}
      maxSize={inputHtml ? 5 * 1024 * 1024 : undefined}
      disabled={progress !== null}
      onFilesSelected={files => { setFile(files[0] ?? null); setError(null); setOutput(null); }}
      onError={setError}
    />
    {file && <p className="break-all" dir="auto">{file.name}</p>}
    <Button onClick={convert} disabled={!file || progress !== null}>
      {locale === 'ar' ? 'تحويل الملف' : 'Convert file'}
    </Button>
    {progress !== null && <progress
      className="block h-2 w-full" value={progress} max={100}
      aria-label={locale === 'ar' ? 'تقدم التحويل' : 'Conversion progress'}
    />}
    {error && <p role="alert" className="text-red-600 dark:text-red-400">{error}</p>}
    {output && <DownloadButton file={output.file} filename={output.name} />}
  </section>;
}
