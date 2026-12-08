'use client';

import React, { useState, useCallback, useRef, useEffect, useMemo, useId } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { StudioFilePicker } from './StudioFilePicker';
import { StudioPageStrip } from './StudioPageStrip';
import { editStudioPages, type StudioPageEdit } from './studio-pages';
import { passStudioToolFile } from './studio-transfer';
import { takeStudioLaunch } from '@/lib/storage/studio-launch';
import { addRecentFile } from '@/lib/storage/recent-files';
import { tools } from '@/config/tools';

import {
  Undo2,
  Redo2,
  RotateCcw,
  Download,
  Printer,
  X,
  Sparkles,
  LayoutGrid,
  CheckCircle2,
  AlertCircle,
  FileText,
  Upload,
  ChevronDown,
  History,
  FileType,
  Image as ImageIcon,
  Clock,
  Loader2,
  Plus,
  Files,
} from 'lucide-react';
import JSZip from 'jszip';
import { recordToolError, getDiagnosticReport, clearDiagnosticReport } from '@/lib/diagnostics';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { StudioLeftRail } from './StudioLeftRail';
import { StudioToolDrawer } from './StudioToolDrawer';
import {
  executeStudioOperation,
  executeStudioExport,
  type StudioToolId,
  STUDIO_TOOLS,
  findStudioToolConfig,
  addStudioRecentTool,
  getToolExecutionType,
} from './studio-processors';
import { saveBlobFile, saveBlobFileDetailed, isTauri, isAndroidTauri, openSavedFile, shareSavedFiles, getSystemPrinters, printPdfFile } from '@/lib/tauri-bridge';
import { withBasePath } from '@/lib/utils/path';
import { getToolContent, type Locale } from '@/config/tool-content';

interface PDFStudioProps {
  locale?: string;
  className?: string;
  initialFile?: File | null;
}

interface HistoryItem {
  blob: Blob;
  name: string;
  action: string;
}

export interface StudioDocument {
  id: string;
  name: string;
  file: File;
  currentBlob: Blob;
  historyStack: HistoryItem[];
  redoStack: HistoryItem[];
  savedBlob?: Blob;
}

type StudioViewerWindow = Window & {
  PDFViewerApplication?: {
    pdfDocument?: {
      numPages: number;
      annotationStorage?: { size: number };
      saveDocument: () => Promise<Uint8Array>;
    };
    triggerPrinting?: () => void;
    eventBus?: { on(name: string, handler: () => void, options?: { once: boolean }): void };
  };
};

interface StudioOutput { blob: Blob; filename: string; documentId?: string }

// Kept only in this app session when the user explicitly opens a linked tool.
let suspendedWorkspace: {
  documents: StudioDocument[];
  activeDocId: string | null;
  pendingOutputs: StudioOutput[];
} | null = null;

const dirtyDocument = (doc: StudioDocument) => doc.currentBlob !== (doc.savedBlob ?? doc.file);
const historyLimit = 12;

export const PDFStudio: React.FC<PDFStudioProps> = ({
  locale = 'en',
  className = '',
  initialFile = null,
}) => {
  const router = useRouter();
  const validLocale: Locale = locale === 'ar' ? 'ar' : 'en';
  const isZh = validLocale === 'ar';

  // Multi-document states
  const [documents, setDocuments] = useState<StudioDocument[]>(() => {
    if (initialFile) {
      return [
        {
          id: 'doc-init',
          name: initialFile.name,
          file: initialFile,
          currentBlob: initialFile,
          historyStack: [],
          redoStack: [],
        },
      ];
    }
    return [];
  });
  const [activeDocId, setActiveDocId] = useState<string | null>(() => {
    return initialFile ? 'doc-init' : null;
  });

  const activeDoc = useMemo(() => {
    return documents.find((d) => d.id === activeDocId) || documents[0] || null;
  }, [documents, activeDocId]);

  const file = activeDoc ? activeDoc.file : null;
  const currentBlob = activeDoc ? activeDoc.currentBlob : null;
  const historyStack = activeDoc ? activeDoc.historyStack : [];
  const redoStack = activeDoc ? activeDoc.redoStack : [];

  const availableDocuments = useMemo(() => {
    if (!activeDoc) return [];
    return documents.filter((d) => d.id !== activeDoc.id);
  }, [documents, activeDoc]);

  const [pdfUrl, setPdfUrl] = useState<string | null>(null);

  // Studio UI states
  const [activeToolId, setActiveToolId] = useState<StudioToolId | null>(null);
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState<boolean>(false);
  const [isApplying, setIsApplying] = useState(false);
  const [progress, setProgress] = useState<number | null>(null);
  const [totalPages, setTotalPages] = useState(1);
  const [organizerOpen, setOrganizerOpen] = useState(false);
  const [mobileToolsOpen, setMobileToolsOpen] = useState(false);
  const mobileToolsId = useId();
  const mobileToolsButton = useRef<HTMLButtonElement>(null);
  const mobileToolsClose = useRef<HTMLButtonElement>(null);
  const toolPanel = useRef<HTMLDivElement>(null);
  const focusAfterTools = useRef<'trigger' | 'settings' | null>(null);

  const closeMobileTools = useCallback((focus: 'trigger' | 'settings' = 'trigger') => {
    focusAfterTools.current = focus;
    setMobileToolsOpen(false);
  }, []);
  useEffect(() => {
    if (mobileToolsOpen) {
      // Focus the visible exit, not the search field: don't summon the keyboard.
      mobileToolsClose.current?.focus();
    } else if (focusAfterTools.current) {
      const target = focusAfterTools.current === 'settings' ? toolPanel.current : mobileToolsButton.current;
      focusAfterTools.current = null;
      target?.focus();
    }
  }, [mobileToolsOpen]);
  useEffect(() => {
    const desktop = window.matchMedia?.('(min-width: 48rem)');
    if (!desktop) return;
    const onLayoutChange = (event: MediaQueryListEvent) => {
      if (event.matches) {
        focusAfterTools.current = null;
        setMobileToolsOpen(false);
      }
    };
    desktop.addEventListener('change', onLayoutChange);
    return () => desktop.removeEventListener('change', onLayoutChange);
  }, []);
  const [viewerPage, setViewerPage] = useState(1);
  const operationRef = useRef<AbortController | null>(null);
  const startOperation = useCallback(() => {
    if (operationRef.current) return null;
    const controller = new AbortController();
    operationRef.current = controller;
    setProgress(null);
    setIsApplying(true);
    return controller;
  }, []);
  const endOperation = useCallback((controller: AbortController) => {
    if (operationRef.current !== controller) return;
    operationRef.current = null;
    setProgress(null);
    setIsApplying(false);
  }, []);
  useEffect(() => () => { operationRef.current?.abort(); }, []);
  useEffect(() => { setViewerPage(1); }, [activeDoc?.id]);
  const [isHistoryOpen, setIsHistoryOpen] = useState<boolean>(false);
  const [isExportMenuOpen, setIsExportMenuOpen] = useState<boolean>(false);

  // Feedback notifications
  const [debugOpen, setDebugOpen] = useState(false);
  const [debugEntries, setDebugEntries] = useState<string[]>([]);
  const [pendingOutputs, setPendingOutputs] = useState<StudioOutput[]>([]);
  const pendingExport = pendingOutputs[0];
  const [androidOutput, setAndroidOutput] = useState<{ destination: string; filename: string } | null>(null);
  const writeOutput = async (item: StudioOutput) => {
    const result = await saveBlobFileDetailed(item.blob, item.filename);
    if (result.status === 'saved' && isAndroidTauri()) {
      setAndroidOutput({ destination: result.destination, filename: item.filename });
    }
    if (result.status === 'download-requested') {
      notify('success', isZh ? 'طُلب التنزيل. تحقق من قائمة التنزيلات.' : 'Download requested. Check your downloads.');
    }
    return result;
  };
  const pendingOutputFor = (item: StudioOutput) => {
    setPendingOutputs((previous) => previous.some((entry) => entry.blob === item.blob && entry.filename === item.filename)
      ? previous : [...previous, item]);
  };
  const removePending = (item: StudioOutput) => {
    setPendingOutputs((previous) => previous.filter((entry) => entry.blob !== item.blob || entry.filename !== item.filename));
  };
  const markSaved = (item: StudioOutput) => {
    if (item.documentId) setDocuments((previous) => previous.map((entry) =>
      entry.id === item.documentId ? { ...entry, savedBlob: item.blob } : entry));
  };
  const [notification, setNotification] = useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(null);

  const iframeRef = useRef<HTMLIFrameElement>(null);
  const mountedViewer = () => (iframeRef.current?.contentWindow as StudioViewerWindow | null)?.PDFViewerApplication;
  const viewerHasEdits = () => Boolean(mountedViewer()?.pdfDocument?.annotationStorage?.size);


  // Restore sidebar collapse state
  useEffect(() => {
    try {
      const saved = localStorage.getItem('pdfcraft_studio_sidebar_collapsed');
      if (saved !== null) {
        setIsSidebarCollapsed(saved === 'true');
      }
    } catch {}
  }, []);

  const toggleSidebarCollapse = useCallback(() => {
    setIsSidebarCollapsed((prev) => {
      const next = !prev;
      try {
        localStorage.setItem('pdfcraft_studio_sidebar_collapsed', String(next));
      } catch {}
      return next;
    });
  }, []);

  // Update object URL when currentBlob changes
  useEffect(() => {
    if (!currentBlob) {
      if (pdfUrl) {
        URL.revokeObjectURL(pdfUrl);
        setPdfUrl(null);
      }
      return;
    }

    const newUrl = URL.createObjectURL(currentBlob);
    setPdfUrl(newUrl);

    return () => {
      URL.revokeObjectURL(newUrl);
    };
  }, [currentBlob]);

  // Show auto-dismiss notifications
  const notify = useCallback((type: 'success' | 'error', message: string) => {
    setNotification({ type, message });
    // Keep diagnostics free of document names, passwords and processor text.
    setDebugEntries(prev => [...prev.slice(-199), `[${new Date().toISOString()}] ${type.toUpperCase()}: Studio operation`]);
    if (type === 'error') recordToolError('PDF Studio', 'operation', 'Studio operation failed');
    if (type === 'success') {
      setTimeout(() => {
        setNotification((curr) => (curr?.type === 'success' && curr.message === message ? null : curr));
      }, 5000);
    }
  }, []);

  // Handle loading multiple files (or single file)
  const handleAddFiles = useCallback(
    async (incomingFiles: FileList | File[]) => {
      if (operationRef.current) return;
      if (viewerHasEdits()) {
        notify('error', isZh ? 'احفظ تعديلات المعاينة قبل فتح ملف جديد.' : 'Save preview edits before opening another file.');
        return;
      }
      const candidates = Array.from(incomingFiles);
      const validPdfs: File[] = [];
      for (const candidate of candidates) {
        try {
          const firstBytes = candidate.slice(0, 1024);
          const prefix = typeof firstBytes.text === 'function' ? await firstBytes.text() : await new Promise<string>((resolve, reject) => {
            const reader = new FileReader();
            reader.onload = () => resolve(String(reader.result ?? ''));
            reader.onerror = reject;
            reader.readAsText(firstBytes);
          });
          if (prefix.includes('%PDF-')) validPdfs.push(candidate);
        } catch { /* unreadable candidates are skipped */ }
      }

      if (validPdfs.length === 0) {
        notify('error', isZh ? 'يرجى اختيار ملف PDF صالح' : 'Please select a valid PDF file');
        return;
      }

      const newDocs: StudioDocument[] = validPdfs.map((f, idx) => ({
        id: `doc_${Date.now()}_${idx}_${Math.random().toString(36).slice(2, 7)}`,
        name: f.name,
        file: f,
        currentBlob: f,
        historyStack: [],
        redoStack: [],
      }));

      for (const doc of newDocs) addRecentFile(doc.name, doc.file.size, 'studio', isZh ? 'استوديو PDF' : 'PDF Studio');
      setDocuments((prev) => [...prev, ...newDocs]);
      setActiveDocId(newDocs[0].id);
      setActiveToolId(null);
      const skipped = candidates.length - validPdfs.length;
      notify(skipped > 0 ? 'error' : 'success', isZh
        ? `أضيف ${newDocs.length} من ملفات PDF${skipped ? `؛ لم يُفتح ${skipped} ملف` : ''}.`
        : `Added ${newDocs.length} PDF file(s)${skipped ? `; skipped ${skipped} unreadable or non-PDF file(s)` : ''}.`);

    },
    [notify, isZh]
  );

  useEffect(() => {
    if (suspendedWorkspace) {
      const session = suspendedWorkspace;
      suspendedWorkspace = null;
      setDocuments(session.documents);
      setActiveDocId(session.activeDocId);
      setPendingOutputs(session.pendingOutputs);
    }
    const selected = takeStudioLaunch();
    if (selected) handleAddFiles([selected]);
  }, [handleAddFiles]);

  const hasUnsavedWork = pendingOutputs.length > 0 || documents.some(dirtyDocument);
  useEffect(() => {
    const preventLeaving = (event: BeforeUnloadEvent) => {
      if (!hasUnsavedWork && !viewerHasEdits()) return;
      event.preventDefault();
      event.returnValue = '';
    };
    window.addEventListener('beforeunload', preventLeaving);
    return () => window.removeEventListener('beforeunload', preventLeaving);
  }, [hasUnsavedWork]);
  const guardExit = (event: React.MouseEvent) => {
    if (operationRef.current || ((hasUnsavedWork || viewerHasEdits()) && !window.confirm(isZh
      ? 'هناك تعديلات أو نتائج لم تُحفظ. هل تريد مغادرة الاستوديو؟'
      : 'There are unsaved changes or outputs. Leave Studio?'))) event.preventDefault();
  };

  const handleSelectDocument = useCallback((docId: string) => {
    if (operationRef.current) return;
    if (docId !== activeDoc?.id && viewerHasEdits()) {
      notify('error', isZh ? 'احفظ تعديلات المعاينة قبل تبديل المستند.' : 'Save preview edits before switching documents.');
      return;
    }
    setActiveDocId(docId);
    setActiveToolId(null);
  }, [activeDoc?.id, notify, isZh]);

  const handleCloseDocument = useCallback(
    (docId: string, e?: React.MouseEvent) => {
      if (e) e.stopPropagation();
      if (operationRef.current) return;
      const target = documents.find((doc) => doc.id === docId);
      if (target && (dirtyDocument(target) || (activeDocId === docId && viewerHasEdits())) && !window.confirm(isZh
        ? `المستند «${target.name}» يحتوي على تعديلات غير محفوظة. هل تريد إغلاقه؟`
        : `Document "${target.name}" contains unsaved changes. Close it?`)) return;
      const remaining = documents.filter((doc) => doc.id !== docId);
      setDocuments(remaining);
      if (activeDocId === docId) {
        const previousIndex = documents.findIndex((doc) => doc.id === docId);
        setActiveDocId(remaining[Math.min(previousIndex, remaining.length - 1)]?.id ?? null);
        setActiveToolId(null);
      }
    },
    [documents, activeDocId, isZh]
  );

  const commitRevision = useCallback((docId: string, previous: Blob, next: Blob, action: string) => {
    setDocuments((list) => list.map((doc) => {
      if (doc.id !== docId || doc.currentBlob !== previous || previous === next) return doc;
      return {
        ...doc,
        currentBlob: next,
        historyStack: [...doc.historyStack, { blob: previous, name: doc.name, action }].slice(-historyLimit),
        redoStack: [],
      };
    }));
  }, []);

  const resolveViewerEdits = useCallback(async (original: Blob, docId: string): Promise<Blob> => {
    const pdf = mountedViewer()?.pdfDocument;
    if (!pdf?.annotationStorage?.size) return original;
    const updated = new Blob([new Uint8Array(await pdf.saveDocument())], { type: 'application/pdf' });
    if (updated.size === 0) throw new Error(isZh ? 'تعذر حفظ تعديلات المعاينة.' : 'Could not save preview edits.');
    commitRevision(docId, original, updated, isZh ? 'تعديلات المعاينة والنماذج' : 'Preview annotations and forms');
    return updated;
  }, [commitRevision, isZh]);

  const handlePageEdit = useCallback(async (edit: StudioPageEdit) => {
    if (!activeDoc || !currentBlob) return;
    const operation = startOperation();
    if (!operation) return;
    try {
      const latest = await resolveViewerEdits(currentBlob, activeDoc.id);
      const result = await editStudioPages(latest, edit);
      if (operation.signal.aborted) return;
      const name = isZh
        ? { move: 'ترتيب الصفحات', rotate: 'تدوير الصفحات', delete: 'حذف الصفحات', duplicate: 'تكرار الصفحات' }[edit.type]
        : { move: 'Reorder pages', rotate: 'Rotate pages', delete: 'Delete pages', duplicate: 'Duplicate pages' }[edit.type];
      commitRevision(activeDoc.id, latest, result, name);
      if (edit.type === 'move') setViewerPage(edit.to);
    } catch {
      if (!operation.signal.aborted) notify('error', isZh ? 'تعذر تعديل الصفحات. تحقق من حماية الملف وصحته.' : 'Page editing failed. Check whether the file is protected or invalid.');
    } finally { endOperation(operation); }
  }, [activeDoc, currentBlob, commitRevision, resolveViewerEdits, startOperation, endOperation, isZh, notify]);

  const navigateToTool = useCallback((toolId: string) => {
    if (operationRef.current || !activeDoc) return;
    if (viewerHasEdits()) {
      notify('error', isZh ? 'احفظ تعديلات المعاينة قبل فتح أداة أخرى.' : 'Save preview edits before opening another tool.');
      return;
    }
    const config = tools.find((tool) => tool.id === toolId && !tool.disabled);
    if (!config) return;
    if (config.acceptedFormats.includes('.pdf')) {
      passStudioToolFile(config.id, new File([activeDoc.currentBlob], activeDoc.name, { type: 'application/pdf' }));
    }
    suspendedWorkspace = { documents, activeDocId, pendingOutputs };
    router.push(`/${validLocale}/tools/${config.slug}`);
  }, [activeDoc, activeDocId, documents, pendingOutputs, router, validLocale, isZh, notify]);

  // Handle Drag & Drop on Empty State and View Area
  const handleDrop = useCallback(
    (e: React.DragEvent) => {
      e.preventDefault();
      e.stopPropagation();
      if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
        handleAddFiles(e.dataTransfer.files);
      }
    },
    [handleAddFiles]
  );

  // Apply a tool operation in-place on current active document
  const handleApplyTool = useCallback(
    async (toolId: StudioToolId, options: Record<string, any> = {}) => {
      if (!currentBlob || !file || !activeDoc) return;

      if (getToolExecutionType(toolId) === 'navigate') {
        navigateToTool(toolId);
        return;
      }
      const operation = startOperation();
      if (!operation) return;
      try {
        const latest = await resolveViewerEdits(currentBlob, activeDoc.id);
        const tempFile = new File([latest], file.name, { type: 'application/pdf' });
        const newBlob = await executeStudioOperation(tempFile, toolId, options, operation.signal, (value) => {
          if (!operation.signal.aborted && Number.isFinite(value)) setProgress(Math.round(Math.min(100, Math.max(0, value))));
        });
        if (operation.signal.aborted) return;

        const toolConfig = findStudioToolConfig(toolId);
        const localizedContent = getToolContent(validLocale as Locale, toolId);
        const toolName = localizedContent?.title || toolConfig?.name || toolId;
        commitRevision(activeDoc.id, latest, newBlob, toolName);
        setActiveToolId(null); // Close drawer
        addStudioRecentTool(toolId);
        notify(
          'success',
          isZh
            ? `تم تطبيق «${toolName}» بنجاح. يمكنك اختيار أداة أخرى.`
            : `Applied "${toolName}" in-place. Select another action on the left`
        );
      } catch (err: any) {
        if (operation.signal.aborted) return;
        notify(
          'error',
          err?.message || (isZh ? 'فشل تطبيق العملية. تحقق من الخيارات' : 'Failed to apply operation. Please check options')
        );
      } finally {
        endOperation(operation);
      }
    },
    [currentBlob, file, activeDoc, notify, validLocale, isZh, endOperation, startOperation, commitRevision, resolveViewerEdits, navigateToTool]
  );

  // Handle export/convert operation without altering central PDF viewer
  const handleExportTool = useCallback(
    async (toolId: StudioToolId, options: Record<string, any> = {}) => {
      if (!currentBlob || !file || !activeDoc) return;

      const operation = startOperation();
      if (!operation) return;
      try {
        const latest = await resolveViewerEdits(currentBlob, activeDoc.id);
        const tempFile = new File([latest], file.name, { type: 'application/pdf' });
        const { blob, filename } = await executeStudioExport(tempFile, toolId, options, operation.signal, (value) => {
          if (!operation.signal.aborted && Number.isFinite(value)) setProgress(Math.round(Math.min(100, Math.max(0, value))));
        });
        if (operation.signal.aborted) return;
        const item = { blob, filename };
        pendingOutputFor(item);

        const saved = await writeOutput(item);
        if (saved.status === 'download-requested') { removePending(item); return; }
        if (saved.status === 'cancelled') {
          notify('error', isZh
            ? `تم إنشاء «${filename}» ولكن لم يُحفظ. يمكنك إعادة المحاولة من لوحة النتائج.`
            : `Created "${filename}" but not saved. Retry from the results panel.`);
          return;
        }
        removePending(item);
        setActiveToolId(null);
        addStudioRecentTool(toolId);
        notify('success', isZh
          ? `تم حفظ «${filename}» في الموقع الذي اخترته.`
          : `Saved "${filename}" in your selected location.`);
      } catch (err: any) {
        if (operation.signal.aborted) return;
        notify('error', err?.message || (isZh ? 'فشل تحويل الملف وتصديره' : 'Export conversion failed'));
      } finally {
        endOperation(operation);
      }
    },
    [currentBlob, file, activeDoc, notify, isZh, startOperation, endOperation, resolveViewerEdits]
  );

  // Undo last operation on active document
  const handleUndo = useCallback(() => {
    if (operationRef.current || !activeDoc || activeDoc.historyStack.length === 0) return;
    if (viewerHasEdits()) {
      notify('error', isZh ? 'احفظ تعديلات المعاينة قبل تغيير سجل المستند.' : 'Save preview edits before changing Studio history.');
      return;
    }

    const previousItem = activeDoc.historyStack[activeDoc.historyStack.length - 1];
    const newHistory = activeDoc.historyStack.slice(0, -1);

    setDocuments((prev) =>
      prev.map((doc) => {
        if (doc.id === activeDoc.id) {
          return {
            ...doc,
            currentBlob: previousItem.blob,
            historyStack: newHistory,
            redoStack: [
              ...doc.redoStack,
              { blob: doc.currentBlob, name: doc.name, action: previousItem.action },
            ],
          };
        }
        return doc;
      })
    );
    notify('success', isZh ? `تم التراجع عن«${previousItem.action}»` : `Undone "${previousItem.action}"`);
  }, [activeDoc, notify, isZh]);

  // Redo operation on active document
  const handleRedo = useCallback(() => {
    if (operationRef.current || !activeDoc || activeDoc.redoStack.length === 0) return;
    if (viewerHasEdits()) {
      notify('error', isZh ? 'احفظ تعديلات المعاينة قبل تغيير سجل المستند.' : 'Save preview edits before changing Studio history.');
      return;
    }

    const nextItem = activeDoc.redoStack[activeDoc.redoStack.length - 1];
    const newRedo = activeDoc.redoStack.slice(0, -1);

    setDocuments((prev) =>
      prev.map((doc) => {
        if (doc.id === activeDoc.id) {
          return {
            ...doc,
            currentBlob: nextItem.blob,
            historyStack: [
              ...doc.historyStack,
              { blob: doc.currentBlob, name: doc.name, action: nextItem.action },
            ],
            redoStack: newRedo,
          };
        }
        return doc;
      })
    );
    notify('success', isZh ? `تمت إعادة«${nextItem.action}»` : `Redone "${nextItem.action}"`);
  }, [activeDoc, notify, isZh]);

  // Revert all changes on active document back to initial version
  const handleRevert = useCallback(() => {
    if (operationRef.current || !activeDoc || activeDoc.currentBlob === activeDoc.file) return;
    if (
      window.confirm(
        isZh
          ? `هل تريد تجاهل جميع تعديلات «${activeDoc.name}» واستعادة النسخة الأصلية؟`
          : `Discard all changes to "${activeDoc.name}" and revert to the original version?`
      )
    ) {
      setDocuments((prev) =>
        prev.map((doc) => {
          if (doc.id === activeDoc.id) {
            return {
              ...doc,
              currentBlob: doc.file,
              historyStack: [],
              redoStack: [],
            };
          }
          return doc;
        })
      );
      setActiveToolId(null);
      setIsHistoryOpen(false);
      notify(
        'success',
        isZh ? `تمت استعادة«${activeDoc.name}»إلى نسخته الأصلية` : `Reverted "${activeDoc.name}" to original version`
      );
    }
  }, [activeDoc, notify, isZh]);

  // Batch Export all opened documents as a single ZIP archive
  const handleExportAllZip = useCallback(async () => {
    if (documents.length === 0) return;
    const operation = startOperation();
    if (!operation) return;
    try {
      const zip = new JSZip();
      for (let i = 0; i < documents.length; i++) {
        const doc = documents[i];
        const cleanName = doc.name.replace(/\.pdf$/i, '');
        const filename = `${i + 1}_${cleanName.replace(/[\\/]/g, '_')}_edited.pdf`;
        const latest = doc.id === activeDocId ? await resolveViewerEdits(doc.currentBlob, doc.id) : doc.currentBlob;
        zip.file(filename, await latest.arrayBuffer());
      }
      const zipBlob = await zip.generateAsync({ type: 'blob' });
      const zipName = `pdfcraft_studio_batch_${Date.now()}.zip`;
      if (operation.signal.aborted) return;
      const item = { blob: zipBlob, filename: zipName };
      pendingOutputFor(item);
      const saved = await writeOutput(item);
      if (saved.status === 'download-requested') { removePending(item); return; }
      if (saved.status === 'cancelled') {
        notify('error', isZh ? 'تم تجهيز ZIP ولم يُحفظ. أعد المحاولة من لوحة النتائج.' : 'ZIP created but not saved. Retry from results.');
        return;
      }
      removePending(item);
      notify(
        'success',
        isZh
          ? `تم حفظ الملف المضغوط الذي يحتوي على ${documents.length} مستندات`
          : `Packaged and exported all ${documents.length} documents`
      );
    } catch (err: any) {
      notify('error', err?.message || (isZh ? 'فشل تصدير الملفات المضغوطة' : 'Failed to package export'));
    } finally {
      endOperation(operation);
      setIsExportMenuOpen(false);
    }
  }, [documents, activeDocId, notify, isZh, startOperation, endOperation, resolveViewerEdits]);

  // Export / Save final document
  const handleExport = useCallback(async () => {
    if (!currentBlob || !file || !activeDoc) return;
    const operation = startOperation();
    if (!operation) return;
    try {
      const fileName = `${file.name.replace(/\.pdf$/i, '')}_edited.pdf`;
      const latest = await resolveViewerEdits(currentBlob, activeDoc.id);
      if (operation.signal.aborted) return;
      const item = { blob: latest, filename: fileName, documentId: activeDoc.id };
      pendingOutputFor(item);
      const saved = await writeOutput(item);
      if (saved.status === 'download-requested') { removePending(item); return; }
      if (saved.status === 'saved') {
        removePending(item);
        markSaved(item);
        notify(
          'success',
          isZh ? `تم حفظ المستند وتصديره«${fileName}»` : `Document saved and exported as "${fileName}"`
        );
      } else {
        notify('error', isZh ? 'لم يُحفظ المستند. يمكنك إعادة المحاولة من لوحة النتائج.' : 'Document not saved. Retry from the results panel.');
      }
    } catch (err: any) {
      notify('error', err?.message || (isZh ? 'فشل حفظ المستند وتصديره' : 'Failed to save and export document'));
    } finally { endOperation(operation); }
  }, [currentBlob, file, activeDoc, notify, isZh, startOperation, endOperation, resolveViewerEdits]);

  // Print current in-memory document
  const handlePrint = useCallback(async () => {
    if (!currentBlob) return;

    try {
      if (isTauri()) {
        const printers = await getSystemPrinters();
        const result = await printPdfFile(currentBlob, printers.find((printer) => printer.is_default)?.name);
        if (!result.success) {
          notify('error', isZh
            ? 'الطباعة غير متاحة من هذا الجهاز. احفظ نسخة PDF واطبعها من تطبيق يدعم الطباعة.'
            : 'Printing is unavailable on this device. Save a PDF copy and print it in an app that supports printing.');
          return;
        }
        notify('success', isAndroidTauri() ? (isZh ? 'فُتحت نافذة الطباعة' : 'Print dialog opened') : (isZh ? 'أُرسلت مهمة الطباعة' : 'Print job sent'));
        return;
      }
      const viewer = mountedViewer();
      if (!viewer?.triggerPrinting) {
        notify('error', isZh ? 'انتظر تحميل المستند قبل الطباعة.' : 'Wait for the document to load before printing.');
        return;
      }
      await viewer.triggerPrinting();
    } catch (err: any) {
      notify('error', err?.message || (isZh ? 'فشل بدء الطباعة' : 'Failed to trigger print'));
    }
  }, [currentBlob, notify, isZh]);

  // Keyboard shortcuts (Ctrl+Z, Ctrl+Y, Ctrl+S, Ctrl+P, Escape, /)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (mobileToolsOpen) {
        if (e.key === 'Escape') {
          e.preventDefault();
          closeMobileTools();
        }
        return;
      }
      if ((e.target as HTMLElement)?.closest('input, textarea, select, [contenteditable="true"]') &&
          ['z', 'y'].includes(e.key.toLowerCase())) return;
      const isMac = navigator.platform.toUpperCase().indexOf('MAC') >= 0;
      const modKey = isMac ? e.metaKey : e.ctrlKey;

      if (modKey && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        if (e.shiftKey) {
          handleRedo();
        } else {
          handleUndo();
        }
      } else if (modKey && e.key.toLowerCase() === 'y') {
        e.preventDefault();
        handleRedo();
      } else if (modKey && e.key.toLowerCase() === 's') {
        e.preventDefault();
        handleExport();
      } else if (modKey && e.key.toLowerCase() === 'p') {
        e.preventDefault();
        handlePrint();
      } else if (e.key === 'Escape') {
        setActiveToolId(null);
        setIsHistoryOpen(false);
        setIsExportMenuOpen(false);
      } else if (
        (modKey && e.key.toLowerCase() === 'k') ||
        (e.key === '/' && document.activeElement?.tagName !== 'INPUT' && document.activeElement?.tagName !== 'TEXTAREA')
      ) {
        e.preventDefault();
        const searchInput = document.querySelector<HTMLInputElement>('input[data-testid="studio-tool-search"]');
        searchInput?.focus();
        searchInput?.select();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [handleUndo, handleRedo, handleExport, handlePrint, mobileToolsOpen, closeMobileTools]);

  return (
    <div dir={isZh ? 'rtl' : 'ltr'} className={`h-[100dvh] max-h-[100dvh] pb-[var(--app-safe-bottom)] box-border flex flex-col bg-[hsl(var(--color-background))] select-none ${className}`.trim()}>
      {/* Studio Header (Compact Toolbar - 52px) */}
      <header inert={mobileToolsOpen} className="h-[52px] flex-shrink-0 border-b border-[hsl(var(--color-border))] bg-[hsl(var(--color-card)/0.9)] backdrop-blur-md px-1 sm:px-4 flex items-center justify-between z-30 relative">
        {/* Left: Brand & File Info */}
        <div className="flex items-center gap-3 min-w-0">
          <Link
            href={`/${locale}`}
            onClick={guardExit}
            className="flex items-center gap-2 hover:opacity-80 transition-opacity shrink-0"
            title={isZh ? 'العودة للرئيسية' : 'Home'}
          >
            <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-gradient-to-br from-[hsl(var(--color-primary))] to-[hsl(var(--color-accent))] shadow-sm">
              <Sparkles className="h-4 w-4 text-white" />
            </div>
            <span className="font-bold text-sm tracking-tight hidden sm:inline text-[hsl(var(--color-foreground))]">
              PDFCraft <span className="text-[hsl(var(--color-primary))] font-medium">Studio</span>
            </span>
          </Link>

          {file && (
            <>
              <span className="text-[hsl(var(--color-border))] shrink-0">|</span>
              <div className="flex items-center gap-2">
                {/* History Badge button */}
                <button
                  type="button"
                  onClick={() => setIsHistoryOpen((prev) => !prev)}
                  className={`text-[10px] px-2 py-0.5 rounded-full font-medium flex-shrink-0 flex items-center gap-1 transition-all ${
                    historyStack.length > 0
                      ? 'bg-[hsl(var(--color-primary)/0.15)] text-[hsl(var(--color-primary))] hover:bg-[hsl(var(--color-primary)/0.25)]'
                      : 'bg-[hsl(var(--color-muted))] text-[hsl(var(--color-muted-foreground))]'
                  }`}
                  title={isZh ? 'عرض سجل العمليات' : 'View Action History'}
                >
                  <History className="w-2.5 h-2.5" />
                  <span>+{historyStack.length} {isZh ? 'عمليات' : 'action(s)'}</span>
                </button>
              </div>
            </>
          )}
        </div>

        {/* Center: Undo / Redo & Revert Controls */}
        {file && (
          <div className="flex items-center gap-1 bg-[hsl(var(--color-muted)/0.5)] p-1 rounded-xl border border-[hsl(var(--color-border)/0.6)]">
            <button
              onClick={handleUndo}
              disabled={isApplying || historyStack.length === 0}
              className="p-1.5 rounded-lg text-[hsl(var(--color-foreground))] hover:bg-[hsl(var(--color-background))] disabled:opacity-30 disabled:hover:bg-transparent transition-all"
              title={isZh ? 'تراجع (Ctrl+Z)' : 'Undo (Ctrl+Z)'}
              aria-label={isZh ? 'تراجع' : 'Undo'}
            >
              <Undo2 className="w-4 h-4" />
            </button>
            <button
              onClick={handleRedo}
              disabled={isApplying || redoStack.length === 0}
              className="p-1.5 rounded-lg text-[hsl(var(--color-foreground))] hover:bg-[hsl(var(--color-background))] disabled:opacity-30 disabled:hover:bg-transparent transition-all"
              title={isZh ? 'إعادة (Ctrl+Y)' : 'Redo (Ctrl+Y)'}
              aria-label={isZh ? 'إعادة' : 'Redo'}
            >
              <Redo2 className="w-4 h-4" />
            </button>
            {activeDoc && activeDoc.currentBlob !== activeDoc.file && (
              <>
                <div className="w-[1px] h-3.5 bg-[hsl(var(--color-border))] mx-1" />
                <button
                  onClick={handleRevert}
                  className="px-2 py-1 text-[11px] font-medium text-[hsl(var(--color-muted-foreground))] hover:text-red-500 rounded-lg hover:bg-[hsl(var(--color-background))] transition-all flex items-center gap-1"
                  title={isZh ? 'استعادة النسخة الأصلية' : 'Revert to Initial Version'}
                >
                  <RotateCcw className="w-3 h-3" />
                  <span className="hidden md:inline">{isZh ? 'استعادة الأصل' : 'Revert'}</span>
                </button>
              </>
            )}
          </div>
        )}

        <button type="button" onClick={() => setDebugOpen(true)} aria-label="Open debug log" className="hidden lg:block shrink-0 rounded-lg border border-[hsl(var(--color-border))] px-2 py-1.5 text-xs font-semibold">{isZh ? 'سجل الأخطاء' : 'Debug Log'} ({debugEntries.length})</button>

        {/* Right: Actions & Mode Switch */}
        <div className="flex items-center gap-2 shrink-0">
          {file ? (
            <>
              <Button
                variant="ghost"
                size="sm"
                onClick={handlePrint}
                title={isZh ? 'طباعة المستند (Ctrl+P)' : 'Print Document (Ctrl+P)'}
                className="h-8 px-2.5 text-xs gap-1.5"
              >
                <Printer className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">{isZh ? 'طباعة' : 'Print'}</span>
              </Button>

              {/* Split Export Button */}
              <div className="relative inline-flex items-center shadow-sm rounded-lg">
                <Button
                  variant="primary"
                  size="sm"
                  onClick={handleExport}
                  disabled={isApplying}
                  title={isZh ? 'حفظ وتصدير PDF النهائي (Ctrl+S)' : 'Save & Export Final PDF (Ctrl+S)'}
                  className="h-8 px-3 text-xs gap-1.5 rounded-r-none border-r border-white/20"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>{isZh ? 'حفظ وتصدير' : 'Save & Export'}</span>
                </Button>
                <button
                  type="button"
                  onClick={() => setIsExportMenuOpen((prev) => !prev)}
                  className="h-8 px-1.5 rounded-r-lg bg-[hsl(var(--color-primary))] text-white hover:bg-[hsl(var(--color-primary-hover))] transition-colors flex items-center justify-center border-l border-white/20"
                  title={isZh ? 'المزيد من صيغ التصدير' : 'More Export Formats'}
                  aria-label="More export formats"
                >
                  <ChevronDown className="w-3.5 h-3.5" />
                </button>

                {/* Export Dropdown Popover */}
                {isExportMenuOpen && (
                  <div className="absolute end-0 top-10 w-56 bg-[hsl(var(--color-card))] border border-[hsl(var(--color-border))] rounded-xl shadow-2xl p-1.5 z-50 animate-in fade-in zoom-in-95 duration-150">
                    <button
                      onClick={() => {
                        setIsExportMenuOpen(false);
                        handleExport();
                      }}
                      className="w-full flex items-center gap-2.5 px-2.5 py-2 text-xs text-left rounded-lg hover:bg-[hsl(var(--color-muted))] text-[hsl(var(--color-foreground))] font-medium transition-colors"
                    >
                      <Download className="w-3.5 h-3.5 text-[hsl(var(--color-primary))]" />
                      <span>{isZh ? 'حفظ PDF المعدّل (Ctrl+S)' : 'Save Edited PDF (Ctrl+S)'}</span>
                    </button>
                    <button
                      onClick={() => {
                        setIsExportMenuOpen(false);
                        handleExportTool('pdf-to-docx', {});
                      }}
                      className="w-full flex items-center gap-2.5 px-2.5 py-2 text-xs text-left rounded-lg hover:bg-[hsl(var(--color-muted))] text-[hsl(var(--color-foreground))] font-medium transition-colors"
                    >
                      <FileType className="w-3.5 h-3.5 text-blue-500" />
                      <span>{isZh ? 'تصدير إلى Word (.docx)' : 'Export as Word (.docx)'}</span>
                    </button>
                    <button
                      onClick={() => {
                        setIsExportMenuOpen(false);
                        handleExportTool('pdf-to-image', { quality: 0.9 });
                      }}
                      className="w-full flex items-center gap-2.5 px-2.5 py-2 text-xs text-left rounded-lg hover:bg-[hsl(var(--color-muted))] text-[hsl(var(--color-foreground))] font-medium transition-colors"
                    >
                      <ImageIcon className="w-3.5 h-3.5 text-amber-500" />
                      <span>{isZh ? 'تصدير الصور (.zip)' : 'Export as Images (.zip)'}</span>
                    </button>
                    {documents.length > 1 && (
                      <>
                        <div className="my-1 border-t border-[hsl(var(--color-border)/0.5)]" />
                        <button
                          onClick={handleExportAllZip}
                          className="w-full flex items-center gap-2.5 px-2.5 py-2 text-xs text-left rounded-lg hover:bg-[hsl(var(--color-muted))] text-emerald-600 dark:text-emerald-400 font-semibold transition-colors"
                        >
                          <Download className="w-3.5 h-3.5" />
                          <span>
                            {isZh
                              ? `تصدير جميع المستندات (${documents.length} ملفات .zip)`
                              : `Export All Documents (${documents.length} files .zip)`}
                          </span>
                        </button>
                      </>
                    )}
                    <div className="my-1 border-t border-[hsl(var(--color-border)/0.5)]" />
                    <button
                      onClick={() => {
                        setIsExportMenuOpen(false);
                        handlePrint();
                      }}
                      className="w-full flex items-center gap-2.5 px-2.5 py-2 text-xs text-left rounded-lg hover:bg-[hsl(var(--color-muted))] text-[hsl(var(--color-foreground))] font-medium transition-colors"
                    >
                      <Printer className="w-3.5 h-3.5 text-zinc-400" />
                      <span>{isZh ? 'طباعة (Ctrl+P)' : 'Native Print (Ctrl+P)'}</span>
                    </button>
                  </div>
                )}
              </div>

              <button
                onClick={() => {
                  if (activeDoc) {
                    handleCloseDocument(activeDoc.id);
                  }
                }}
                className="p-1.5 rounded-lg text-[hsl(var(--color-muted-foreground))] hover:text-red-500 hover:bg-[hsl(var(--color-muted))] transition-colors ml-1"
                title={isZh ? 'إغلاق المستند' : 'Close document'}
                aria-label="Close file"
              >
                <X className="w-4 h-4" />
              </button>
            </>
          ) : (
            <Link
              href={`/${locale}`}
            onClick={guardExit}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-[hsl(var(--color-border))] text-xs font-medium text-[hsl(var(--color-muted-foreground))] hover:text-[hsl(var(--color-foreground))] hover:bg-[hsl(var(--color-muted))] transition-all"
              title={isZh ? 'التبديل إلى عرض الأدوات' : 'Classic Tool Grid View'}
            >
              <LayoutGrid className="w-3.5 h-3.5" />
              <span>{isZh ? 'عرض الأدوات' : 'Classic Grid View'}</span>
            </Link>
          )}
        </div>

        {/* History Timeline Popover */}
        {isHistoryOpen && file && (
          <div className="absolute top-14 left-1/2 -translate-x-1/2 w-80 bg-[hsl(var(--color-card))] border border-[hsl(var(--color-border))] rounded-2xl shadow-2xl p-3 z-50 animate-in fade-in zoom-in-95 duration-150">
            <div className="flex items-center justify-between pb-2 mb-2 border-b border-[hsl(var(--color-border))]">
              <div className="flex items-center gap-1.5 text-xs font-bold text-[hsl(var(--color-foreground))]">
                <History className="w-3.5 h-3.5 text-[hsl(var(--color-primary))]" />
                <span>{isZh ? 'سجل العمليات' : 'Operation Timeline'}</span>
              </div>
              <button
                onClick={() => setIsHistoryOpen(false)}
                className="p-1 rounded-md text-[hsl(var(--color-muted-foreground))] hover:bg-[hsl(var(--color-muted))]"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
            <div className="space-y-1.5 max-h-64 overflow-y-auto">
              <div className="flex items-center justify-between p-2 rounded-xl text-xs bg-[hsl(var(--color-muted)/0.3)]">
                <div className="flex items-center gap-2 truncate">
                  <FileText className="w-3.5 h-3.5 text-[hsl(var(--color-muted-foreground))] shrink-0" />
                  <span className="truncate font-medium">{file.name} ({isZh ? 'الأصل' : 'Original'})</span>
                </div>
                {historyStack.length > 0 && (
                  <button
                    onClick={handleRevert}
                    className="text-[10px] text-[hsl(var(--color-primary))] font-semibold hover:underline"
                  >
                    {isZh ? 'استعادة' : 'Revert'}
                  </button>
                )}
              </div>
              {historyStack.map((item, idx) => (
                <div
                  key={idx}
                  className="flex items-center justify-between p-2 rounded-xl text-xs bg-[hsl(var(--color-muted)/0.5)] border border-[hsl(var(--color-border)/0.4)]"
                >
                  <div className="flex items-center gap-2 truncate">
                    <span className="w-4 h-4 rounded-full bg-[hsl(var(--color-primary)/0.2)] text-[hsl(var(--color-primary))] text-[10px] font-bold flex items-center justify-center shrink-0">
                      {idx + 1}
                    </span>
                    <span className="truncate font-semibold text-[hsl(var(--color-foreground))]">
                      {item.action}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </header>

      {/* Multi-Document Tabs Bar */}
      {documents.length > 0 && (
        <div inert={mobileToolsOpen} className="h-10 flex-shrink-0 border-b border-[hsl(var(--color-border)/0.8)] bg-[hsl(var(--color-muted)/0.35)] px-3 flex items-center justify-between z-20">
          {/* Scrollable Document Tabs */}
          <div className="flex items-center gap-1.5 overflow-x-auto scrollbar-none py-1 flex-1 min-w-0 mr-2">
            {documents.map((doc) => {
              const isActive = doc.id === activeDoc?.id;
              const isModified = dirtyDocument(doc);
              return (
                <div
                  key={doc.id}
                  onClick={() => handleSelectDocument(doc.id)}
                  className={`group flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs font-medium cursor-pointer transition-all border shrink-0 max-w-[220px] select-none ${
                    isActive
                      ? 'bg-[hsl(var(--color-card))] text-[hsl(var(--color-primary))] border-[hsl(var(--color-border))] shadow-xs font-semibold'
                      : 'bg-transparent text-[hsl(var(--color-muted-foreground))] border-transparent hover:bg-[hsl(var(--color-card)/0.6)] hover:text-[hsl(var(--color-foreground))]'
                  }`}
                  title={isZh ? `المستند: ${doc.name}${isModified ? ' (معدل)' : ''}` : `Document: ${doc.name}${isModified ? ' (Modified)' : ''}`}
                >
                  <FileText
                    className={`w-3.5 h-3.5 shrink-0 ${
                      isActive ? 'text-[hsl(var(--color-primary))]' : 'text-[hsl(var(--color-muted-foreground))]'
                    }`}
                  />
                  <span className="truncate">{doc.name}</span>
                  {isModified && (
                    <span
                      className="w-1.5 h-1.5 rounded-full bg-[hsl(var(--color-primary))] shrink-0"
                      title={isZh ? 'توجد تعديلات غير محفوظة' : 'Unsaved changes'}
                    />
                  )}
                  <button
                    type="button"
                    onClick={(e) => handleCloseDocument(doc.id, e)}
                    className="p-0.5 rounded-md hover:bg-[hsl(var(--color-muted))] text-[hsl(var(--color-muted-foreground))] hover:text-red-500 opacity-60 group-hover:opacity-100 transition-all ml-0.5"
                    title={isZh ? 'إغلاق المستند' : 'Close document'}
                    aria-label={`Close ${doc.name}`}
                  >
                    <X className="w-3 h-3" />
                  </button>
                </div>
              );
            })}
          </div>

          {/* Right Action: Import More Documents */}
          <div className="flex items-center gap-2 shrink-0">
            <StudioFilePicker accept={['.pdf']} maxFiles={32} ar={isZh} onSelected={handleAddFiles}
              className="flex items-center gap-1 px-2.5 py-1 rounded-lg border border-dashed text-xs min-h-9">
              <Plus className="w-3.5 h-3.5" />
              <span>{isZh ? 'استيراد PDF' : 'Import PDFs'}</span>
            </StudioFilePicker>
            {documents.length > 1 && (
              <span className="text-[10px] font-medium text-[hsl(var(--color-muted-foreground))] px-1.5 py-0.5 rounded bg-[hsl(var(--color-muted))]">
                {isZh ? `عدد المستندات: ${documents.length} مستندات` : `${documents.length} Documents`}
              </span>
            )}
          </div>
        </div>
      )}

      {/* Main Workspace Body */}
      <div className="flex-1 min-h-0 flex overflow-hidden relative">
        {file && pdfUrl ? (
          <>
            {/* Left Rail Toolbar */}
            {mobileToolsOpen && (
              <button type="button" className="absolute inset-0 z-20 bg-black/45 md:hidden"
                tabIndex={-1} aria-hidden="true" onClick={() => closeMobileTools()} />
            )}
            <div
              id={mobileToolsId}
              role={mobileToolsOpen ? 'dialog' : undefined}
              aria-modal={mobileToolsOpen || undefined}
              aria-label={mobileToolsOpen ? (isZh ? 'أدوات الاستوديو' : 'Studio Toolbox') : undefined}
              className={mobileToolsOpen
                ? 'absolute inset-y-0 start-0 z-30 flex w-full max-w-sm md:static md:w-auto'
                : 'hidden md:flex min-w-0'}
              onKeyDown={(event) => {
                if (!mobileToolsOpen || event.key !== 'Tab') return;
                const items = Array.from(event.currentTarget.querySelectorAll<HTMLElement>(
                  'button:not([disabled]), input:not([disabled]), a[href], [tabindex="0"]'
                )).filter((item) => item.getClientRects().length > 0);
                const target = event.shiftKey ? items[0] : items.at(-1);
                if (items.length && document.activeElement === target) {
                  event.preventDefault();
                  (event.shiftKey ? items.at(-1) : items[0])?.focus();
                }
              }}
            >
              <StudioLeftRail
                activeToolId={activeToolId}
                onSelectTool={(toolId) => {
                  setActiveToolId(toolId);
                  if (mobileToolsOpen) closeMobileTools(toolId ? 'settings' : 'trigger');
                }}
                isCollapsed={!mobileToolsOpen && isSidebarCollapsed}
                onToggleCollapse={toggleSidebarCollapse}
                onCloseMobile={mobileToolsOpen ? () => closeMobileTools() : undefined}
                closeButtonRef={mobileToolsClose}
                disabled={isApplying}
                locale={validLocale}
                onQuickApply={(toolId) => {
                  if (mobileToolsOpen) closeMobileTools();
                  void handleApplyTool(toolId, {});
                }}
              />
            </div>

            {/* Center: Single Seamless PDF Viewer */}
            <main inert={mobileToolsOpen} className="flex flex-col flex-1 min-w-0 min-h-0 relative bg-zinc-900/10 dark:bg-black/40 overflow-hidden">
              <div className="flex shrink-0 gap-2 p-1 bg-[hsl(var(--color-card))] border-b">
                <button type="button" ref={mobileToolsButton}
                  className="md:hidden inline-flex min-h-11 items-center gap-2 rounded-lg bg-[hsl(var(--color-primary))] px-3 py-1 text-sm font-semibold text-white focus-visible:outline-2 focus-visible:outline-offset-2"
                  aria-haspopup="dialog" aria-controls={mobileToolsId} aria-expanded={mobileToolsOpen}
                  onClick={() => setMobileToolsOpen(true)}>
                  <LayoutGrid className="size-4 shrink-0" aria-hidden="true" />{isZh ? 'الأدوات' : 'Tools'}
                </button>
                <button type="button" className="min-h-11 rounded-lg border border-[hsl(var(--color-border))] px-3 py-1 text-sm font-medium md:min-h-9"
                  aria-expanded={organizerOpen} onClick={() => setOrganizerOpen(!organizerOpen)}>{isZh ? 'الصفحات' : 'Pages'}</button>
              </div>
              {organizerOpen && currentBlob && (
                <StudioPageStrip key={activeDoc?.id} blob={currentBlob} ar={isZh} disabled={isApplying} onNavigate={setViewerPage} onEdit={handlePageEdit} />
              )}
              <iframe
                ref={iframeRef}
                key={pdfUrl}
                src={withBasePath(`/pdfjs-viewer/viewer.html?file=${encodeURIComponent(pdfUrl)}#page=${viewerPage}&locale=${validLocale}`)}
                className="w-full min-h-0 flex-1 border-0"
                title={file.name}
                onLoad={() => {
                  const viewer = mountedViewer();
                  if (!viewer) return;
                  const update = () => setTotalPages(viewer.pdfDocument?.numPages ?? 1);
                  update();
                  viewer.eventBus?.on('pagesinit', update, { once: true });
                }}
              />

              {/* Processing Overlay Feedback */}
              {isApplying && (
                <div className="absolute inset-0 bg-background/50 backdrop-blur-xs z-30 flex flex-col items-center justify-center animate-in fade-in duration-200">
                  <div className="flex flex-col items-center gap-3 p-6 rounded-2xl bg-[hsl(var(--color-card)/0.95)] border border-[hsl(var(--color-border))] shadow-2xl">
                    <Loader2 className="w-8 h-8 text-[hsl(var(--color-primary))] animate-spin" />
                    <div className="text-center">
                      <p className="text-xs font-bold text-[hsl(var(--color-foreground))]">{isZh ? 'جارٍ معالجة المستند...' : 'Processing document in-place...'}</p>
                      {progress !== null && <progress aria-label={isZh ? 'تقدّم المعالجة' : 'Processing progress'} value={progress} max={100} />}
                      <p className="text-[10px] text-[hsl(var(--color-muted-foreground))] mt-0.5">{isZh ? 'لا يُرفع المستند أثناء العمل في الاستوديو' : 'Studio does not upload the PDF'}</p>
                    </div>
                  </div>
                    <button type="button" className="rounded border bg-background px-3 py-2 text-sm"
                      onClick={() => operationRef.current?.abort()}>{isZh ? 'إلغاء المعالجة' : 'Cancel processing'}</button>
                </div>
              )}
            </main>

            {/* Right: Context Tool Parameter Drawer */}
            <div ref={toolPanel} tabIndex={-1} className={activeToolId ? 'absolute inset-0 z-40 flex justify-end bg-black/40 md:bg-transparent md:static md:inset-auto md:z-auto' : 'hidden'}>
            <StudioToolDrawer
              key={activeToolId ?? 'no-tool'}
              toolId={activeToolId}
              onClose={() => setActiveToolId(null)}
              onNavigate={navigateToTool}
              onCancel={() => operationRef.current?.abort()}
              onApply={(tid: StudioToolId, opts: Record<string, any>) => handleApplyTool(tid, opts)}
              onExport={(tid: StudioToolId, opts: Record<string, any>) => handleExportTool(tid, opts)}
              isApplying={isApplying}
              locale={validLocale}
              availableDocuments={availableDocuments}
              totalPages={totalPages}
              progress={progress}
            />
            </div>
          </>
        ) : (
          /* Empty Workspace Welcome & Import Screen */
          <div
            onDragOver={(e) => e.preventDefault()}
            onDrop={handleDrop}
            className="flex-1 flex flex-col items-center justify-center p-6 text-center"
          >

            <div className="max-w-md w-full p-8 rounded-3xl border-2 border-dashed border-[hsl(var(--color-border))] bg-[hsl(var(--color-card)/0.4)] backdrop-blur-md flex flex-col items-center shadow-xl hover:border-[hsl(var(--color-primary))] transition-all duration-300 group">
              <div className="w-16 h-16 rounded-2xl bg-gradient-to-br from-[hsl(var(--color-primary)/0.2)] to-[hsl(var(--color-accent))] text-[hsl(var(--color-primary))] flex items-center justify-center mb-6 group-hover:scale-110 transition-transform">
                <Upload className="w-8 h-8" />
              </div>

              <h2 className="text-xl font-bold text-[hsl(var(--color-foreground))] mb-2">
                {isZh ? 'استورد PDF لبدء العمل' : 'Import PDF to Launch Studio Workspace'}
              </h2>
              <p className="text-xs text-[hsl(var(--color-muted-foreground))] mb-6 leading-relaxed">
                {isZh
                  ? 'اعمل على ملف PDF في مكان واحد: تدوير الصفحات، وإضافة العلامات المائية، والضغط، والتوقيع، واستخراج الصفحات دون إعادة رفع الملف.'
                  : 'No more jumping between tools or re-uploading. Rotate, watermark, compress, sign, and organize pages seamlessly in a single in-place view.'}
              </p>

              <div className="flex flex-col sm:flex-row gap-3 w-full">
                <StudioFilePicker accept={['.pdf']} maxFiles={32} ar={isZh} onSelected={handleAddFiles}
                  className="inline-flex items-center justify-center rounded-xl bg-[hsl(var(--color-primary))] text-white flex-1 gap-2 text-xs font-semibold py-2.5 px-3 min-h-10">
                  <FileText className="w-4 h-4" />
                  <span>{isZh ? 'اختر ملفات PDF (اختيار متعدد)' : 'Select PDF Files (Multi-Select)'}</span>
                </StudioFilePicker>

                <Link
                  href={`/${locale}`}
            onClick={guardExit}
                  className="flex-1 flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl border border-[hsl(var(--color-border))] text-xs font-semibold text-[hsl(var(--color-muted-foreground))] hover:text-[hsl(var(--color-foreground))] hover:bg-[hsl(var(--color-muted))] transition-all"
                >
                  <LayoutGrid className="w-4 h-4" />
                  <span>{isZh ? 'العودة إلى جميع الأدوات' : 'Back to All Tools'}</span>
                </Link>
              </div>

              <div className="mt-6 flex items-center gap-4 text-[11px] text-[hsl(var(--color-muted-foreground)/0.7)]">
                <span>{isZh ? 'يمكنك سحب عدة ملفات PDF هنا' : 'Drag & drop multiple PDFs here'}</span>
                <span>•</span>
                <span>{isZh ? 'معالجة الملفات على الجهاز' : 'On-device file processing'}</span>
                <span>•</span>
                <span>{isZh ? 'التبديل السريع بين الملفات' : 'Multi-Tab Document Switch'}</span>
              </div>
            </div>
          </div>
        )}
      </div>

      {debugOpen && (
        <div role="dialog" aria-label="Debug Log" className="fixed inset-0 z-[200] bg-black/80 flex items-center justify-center p-3 app-mobile-safe-dialog" style={{ paddingBottom: 'calc(3rem + env(safe-area-inset-bottom, 0px))' }}>
          <div className="bg-[hsl(var(--color-card))] text-[hsl(var(--color-foreground))] rounded-xl w-full max-w-2xl max-h-[85vh] flex flex-col p-4 gap-3">
            <h2 className="font-bold">{isZh ? 'سجل العمليات والأخطاء' : 'Operations & Error Log'}</h2>
            <textarea readOnly aria-label="Debug log content" className="w-full flex-1 min-h-[45vh] text-xs font-mono p-2 border rounded bg-[hsl(var(--color-background))]" value={[getDiagnosticReport(), ...debugEntries].join('\n') || (isZh ? 'لا توجد أحداث بعد' : 'No events yet')} />
            <div className="flex gap-2 flex-wrap">
              <button type="button" className="border rounded px-3 py-2" onClick={() => { void navigator.clipboard?.writeText([getDiagnosticReport(), ...debugEntries].join('\n')).catch(() => {}); }}>{isZh ? 'نسخ السجل' : 'Copy Log'}</button>
              <button type="button" className="border rounded px-3 py-2" onClick={() => { const blob = new Blob([[getDiagnosticReport(), ...debugEntries].join('\n')], { type: 'text/plain' }); void saveBlobFile(blob, '90-pdf-debug-log.txt').catch(err => notify('error', String(err))); }}>{isZh ? 'حفظ السجل' : 'Save Log'}</button>
              <button type="button" className="border rounded px-3 py-2" onClick={() => { setDebugEntries([]); clearDiagnosticReport(); }}>{isZh ? 'مسح' : 'Clear'}</button>
              <button type="button" className="border rounded px-3 py-2" onClick={() => setDebugOpen(false)}>{isZh ? 'إغلاق' : 'Close'}</button>
            </div>
          </div>
        </div>
      )}

      {pendingExport && !mobileToolsOpen && (
        <div role="region" aria-label={isZh ? 'نتيجة جاهزة للحفظ' : 'Output ready to save'} className="fixed z-[150] left-3 right-3 sm:left-auto sm:right-6 sm:max-w-md rounded-xl border bg-[hsl(var(--color-card))] text-[hsl(var(--color-foreground))] shadow-xl p-3 flex flex-col gap-2" style={{ bottom: 'calc(10rem + var(--app-safe-bottom, 24px))' }}>
          <div className="font-semibold text-sm">{isZh ? 'ملف جاهز للحفظ' : 'Output ready to save'}{pendingOutputs.length > 1 ? ` (${pendingOutputs.length})` : ''}</div>
          <div className="text-xs break-all">{pendingExport.filename} · {(pendingExport.blob.size / 1024).toFixed(1)} KB</div>
          <div className="flex gap-2 flex-wrap">
            <button type="button" disabled={isApplying} className="rounded bg-[hsl(var(--color-primary))] text-white px-3 py-2 text-sm disabled:opacity-50" onClick={async () => {
              const operation = startOperation();
              if (!operation) return;
              try {
                const saved = await writeOutput(pendingExport);
                if (saved.status === 'download-requested') { removePending(pendingExport); return; }
                if (saved.status === 'saved') {
                  removePending(pendingExport);
                  markSaved(pendingExport);
                  notify('success', isZh ? 'تم حفظ الملف' : 'File saved');
                } else notify('error', isZh ? 'لم يتم حفظ الملف' : 'File was not saved');
              } catch { notify('error', isZh ? 'تعذرت كتابة الملف' : 'Could not write the file'); }
              finally { endOperation(operation); }
            }}>{isZh ? 'إعادة الحفظ' : 'Retry save'}</button>
            <button type="button" disabled={isApplying} className="rounded border px-3 py-2 text-sm" onClick={() => removePending(pendingExport)}>{isZh ? 'تجاهل النتيجة' : 'Discard output'}</button>
          </div>
        </div>
      )}

      {androidOutput && !pendingExport && !mobileToolsOpen && (
        <div role="region" aria-label={isZh ? 'آخر ملف محفوظ' : 'Last saved file'} className="fixed z-[110] start-3 end-3 sm:start-auto sm:w-96 sm:end-6 rounded-xl border bg-[hsl(var(--color-card))] p-3 shadow-xl" style={{ bottom: 'calc(10rem + var(--app-safe-bottom, 24px))' }}>
          <div className="flex items-center justify-between gap-2">
            <bdi className="min-w-0 truncate text-sm font-medium">{androidOutput.filename}</bdi>
            <button type="button" className="p-2" aria-label={isZh ? 'إغلاق' : 'Close'} onClick={() => setAndroidOutput(null)}><X size={14} /></button>
          </div>
          <div className="flex gap-2">
            <button type="button" className="rounded border px-3 py-2 text-sm" onClick={() => void openSavedFile(androidOutput.destination).catch(() => notify('error', isZh ? 'تعذر فتح الملف' : 'Could not open the file'))}>{isZh ? 'فتح' : 'Open'}</button>
            <button type="button" className="rounded border px-3 py-2 text-sm" onClick={() => void shareSavedFiles([androidOutput.destination]).catch(() => notify('error', isZh ? 'تعذرت مشاركة الملف' : 'Could not share the file'))}>{isZh ? 'مشاركة' : 'Share'}</button>
          </div>
        </div>
      )}

      {/* Toast Notification */}
      {notification && !mobileToolsOpen && (
        <div
          role="status"
          style={{ bottom: 'calc(6rem + env(safe-area-inset-bottom, 0px))' }}
          className={`fixed left-3 right-3 sm:left-auto sm:right-6 px-4 py-3 max-w-[calc(100vw-1.5rem)] max-h-[45vh] overflow-y-auto break-words rounded-xl shadow-2xl flex items-start gap-2.5 text-sm font-medium z-[100] animate-in fade-in slide-in-from-bottom-4 duration-300 ${
            notification.type === 'success'
              ? 'bg-emerald-600 text-white shadow-emerald-600/20'
              : 'bg-red-600 text-white shadow-red-600/20'
          }`}
        >
          {notification.type === 'success' ? (
            <CheckCircle2 className="w-4 h-4 flex-shrink-0" />
          ) : (
            <AlertCircle className="w-4 h-4 flex-shrink-0" />
          )}
          <span className="flex-1 whitespace-pre-wrap select-text">{notification.message}</span>
          <button type="button" aria-label="Copy notification" onClick={() => { void navigator.clipboard?.writeText(notification.message).catch(() => {}); }} className="shrink-0 rounded border border-white/50 px-2 py-1 text-xs">نسخ</button>
          <button type="button" aria-label="Dismiss notification" onClick={() => setNotification(null)} className="shrink-0 rounded border border-white/50 px-2 py-1 text-xs">إغلاق</button>
        </div>
      )}
    </div>
  );
};
