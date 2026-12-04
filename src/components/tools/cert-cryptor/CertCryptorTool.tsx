'use client';

import React, { useRef, useState } from 'react';
import { useLocale, useTranslations } from 'next-intl';
import { FileUploader } from '../FileUploader';
import { FilePreview } from '../FilePreview';
import { ProcessingProgress, type ProcessingStatus } from '../ProcessingProgress';
import { DownloadButton } from '../DownloadButton';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { createCertCryptorProcessor } from '@/lib/pdf/processors/cert-cryptor';

export function CertCryptorTool() {
  const t = useTranslations('common');
  const ar = useLocale() === 'ar';
  const copy = ar ? {
    pdf: 'اختر ملف PDF',
    description: 'أضف ختمًا بصريًا أو وقّع الملف رقميًا بشهادتك. الختم وحده لا يوقّع الملف ولا يشفّره.',
    certificate: 'ملف شهادة P12 أو PFX (اختياري)',
    password: 'كلمة مرور الشهادة',
    wax: 'لون الختم',
    gold: 'ذهبي', red: 'أحمر', bronze: 'برونزي',
    start: 'احفظ نسخة مختومة',
    sign: 'وقّع واحفظ نسخة جديدة',
    done: 'أُضيف الختم البصري. الملف غير موقّع وغير مشفّر.',
    signed: 'أُضيف الختم والتوقيع الرقمي بالشهادة التي اخترتها.',
    failed: 'تعذّر إنشاء النسخة المختومة. تحقق من الملف والشهادة وكلمة مرورها.',
  } : {
    pdf: 'Choose a PDF',
    description: 'Add a visual seal or sign the PDF with your own certificate. A seal alone does not sign or encrypt the file.',
    certificate: 'P12 or PFX certificate file (optional)',
    password: 'Certificate password',
    wax: 'Seal colour',
    gold: 'Gold', red: 'Red', bronze: 'Bronze',
    start: 'Save a sealed copy',
    sign: 'Sign and save a copy',
    done: 'The visual seal was added. This file is not signed or encrypted.',
    signed: 'The seal and a digital signature from your certificate were added.',
    failed: 'Could not create the sealed copy. Check your PDF, certificate, and certificate password.',
  };

  const [file, setFile] = useState<File | null>(null);
  const [certificate, setCertificate] = useState<File | null>(null);
  const [password, setPassword] = useState('');
  const [waxColor, setWaxColor] = useState<'gold' | 'red' | 'bronze'>('gold');
  const [currentPage, setCurrentPage] = useState(1);
  const [status, setStatus] = useState<ProcessingStatus>('idle');
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState<{ file: Blob; name: string; signed: boolean } | null>(null);
  const active = useRef<ReturnType<typeof createCertCryptorProcessor> | null>(null);
  const busy = status === 'processing';

  async function handleProcess() {
    if (!file || active.current) return;
    const processor = createCertCryptorProcessor();
    active.current = processor;
    setError(null);
    setSaved(null);
    setProgress(0);
    setStatus('processing');
    try {
      const result = await processor.process({
        files: certificate ? [file, certificate] : [file],
        options: { waxColor, sealPage: currentPage - 1, pfxPassword: password },
      }, value => { if (active.current === processor) setProgress(value); });
      if (active.current !== processor) return;
      if (!result.success || !(result.result instanceof Blob) || !result.filename) {
        setError(copy.failed);
        setStatus('error');
        return;
      }
      setSaved({ file: result.result, name: result.filename, signed: result.metadata?.signed === true });
      setStatus('complete');
    } catch {
      if (active.current === processor) {
        setError(copy.failed);
        setStatus('error');
      }
    } finally {
      if (active.current === processor) {
        active.current = null;
        setPassword('');
      }
    }
  }

  return (
    <div className="space-y-4">
      <p className="text-sm text-[hsl(var(--color-muted-foreground))]">{copy.description}</p>
      <FileUploader accept={['application/pdf', '.pdf']} maxFiles={1} label={copy.pdf}
        disabled={busy} onError={setError}
        onFilesSelected={files => { setFile(files[0] ?? null); setCurrentPage(1); setSaved(null); setError(null); }}
      />
      {error && <p role="alert" className="text-sm text-red-600 dark:text-red-300">{error}</p>}
      {file && (
        <>
          <FilePreview file={file} filename={file.name} onPageChange={page => {
            if (!busy) { setCurrentPage(page); setSaved(null); }
          }} />
          <Card variant="outlined">
            <div className="grid gap-3">
              <label className="grid gap-1">
                {copy.wax}
                <select className="rounded border bg-transparent p-2" value={waxColor} disabled={busy}
                  onChange={event => {
                    setWaxColor(event.target.value as typeof waxColor);
                    setSaved(null);
                  }}>
                  {(['gold', 'red', 'bronze'] as const).map(colour => (
                    <option key={colour} value={colour}>{copy[colour]}</option>
                  ))}
                </select>
              </label>
              <label className="grid gap-1">
                {copy.certificate}
                <input type="file" accept=".p12,.pfx,application/x-pkcs12" disabled={busy}
                  onChange={event => {
                    setCertificate(event.target.files?.[0] ?? null);
                    setPassword('');
                    setSaved(null);
                  }} />
              </label>
              {certificate && <label className="grid gap-1">
                {copy.password}
                <input className="rounded border bg-transparent p-2" type="password"
                  autoComplete="off" disabled={busy} value={password}
                  onChange={event => setPassword(event.target.value)} />
              </label>}
            </div>
          </Card>
          {busy ? <ProcessingProgress progress={progress} status={status} showPercentage
            onCancel={() => { active.current?.cancel(); active.current = null; setPassword(''); setStatus('idle'); }} />
            : <Button onClick={handleProcess}>{certificate ? copy.sign : copy.start}</Button>}
          {saved && <div role="status" className="space-y-2">
            <p>{saved.signed ? copy.signed : copy.done}</p>
            <DownloadButton file={saved.file} filename={saved.name} />
          </div>}
          {!busy && <Button variant="ghost" onClick={() => {
            setFile(null); setCertificate(null); setPassword(''); setSaved(null); setError(null); setStatus('idle');
          }}>{t('buttons.remove')}</Button>}
        </>
      )}
    </div>
  );
}

export default CertCryptorTool;
