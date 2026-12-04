'use client';

import { useEffect, useRef, useState, type ReactNode } from 'react';
import { isAndroidTauri, pickAndroidFiles } from '@/lib/tauri-bridge';

interface Props {
  accept: ReadonlyArray<string>;
  maxFiles: number;
  ar: boolean;
  onSelected: (files: File[]) => void;
  className?: string;
  children: ReactNode;
}

/** One picker at a time; application never reopens a picker after cancellation. */
export function StudioFilePicker({ accept, maxFiles, ar, onSelected, className, children }: Props) {
  const ref = useRef<HTMLInputElement>(null);
  const pending = useRef<AbortController | null>(null);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  useEffect(() => () => { pending.current?.abort(); }, []);
  const select = async () => {
    if (pending.current) return;
    setFailed(false);
    if (!isAndroidTauri()) {
      ref.current?.click();
      return;
    }
    const controller = new AbortController();
    pending.current = controller;
    setBusy(true);
    try {
      const files = await pickAndroidFiles({ multiple: maxFiles > 1, maxFiles, accept, signal: controller.signal });
      if (!controller.signal.aborted && files.length) onSelected(files);
    } catch {
      if (!controller.signal.aborted) setFailed(true);
    } finally {
      pending.current = null;
      if (!controller.signal.aborted) setBusy(false);
    }
  };
  return <>
    <button type="button" disabled={busy} onClick={() => void select()} className={className}>{children}</button>
    <input ref={ref} type="file" accept={accept.join(',')} multiple={maxFiles > 1}
      className="hidden" onChange={(event) => {
        const input = event.currentTarget;
        const files = Array.from(input.files ?? []).slice(0, maxFiles);
        input.value = '';
        if (files.length) onSelected(files);
      }} />
    {failed && <p role="alert" className="text-xs text-red-600">{ar ? 'تعذر فتح الملفات. تحقق من صلاحيات الوصول أو جرّب مجلدًا آخر.' : 'Unable to open the files. Check access or try another folder.'}</p>}
  </>;
}
