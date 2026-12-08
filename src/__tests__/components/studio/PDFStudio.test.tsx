import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor, cleanup, within } from '@testing-library/react';
import React from 'react';
import { PDFDocument } from 'pdf-lib';
import { PDFStudio } from '@/components/studio/PDFStudio';
import * as tauriBridge from '@/lib/tauri-bridge';
import { takeStudioToolFile } from '@/components/studio/studio-transfer';
import * as studioProcessors from '@/components/studio/studio-processors';

const { push } = vi.hoisted(() => ({ push: vi.fn() }));
// Mock next/navigation
vi.mock('next/navigation', () => ({
  useRouter: () => ({
    push,
    replace: vi.fn(),
    prefetch: vi.fn(),
  }),
}));

// Mock next/link
vi.mock('next/link', () => ({
  default: ({ children, href, ...props }: any) => (
    <a href={href} {...props}>
      {children}
    </a>
  ),
}));

// Mock next-intl
vi.mock('next-intl', () => ({
  useTranslations: () => (key: string) => key,
}));

// Mock path util
vi.mock('@/lib/utils/path', () => ({
  withBasePath: (path: string) => path,
}));

// Mock tauri-bridge
vi.mock('@/lib/tauri-bridge', () => ({
  isTauri: vi.fn(() => false),
  isAndroidTauri: vi.fn(() => false),
  pickAndroidFiles: vi.fn(),
  saveBlobFileDetailed: vi.fn().mockResolvedValue({status: "saved", destination: "mock.pdf"}),
  openSavedFile: vi.fn(),
  shareSavedFiles: vi.fn(),
  saveBlobFile: vi.fn().mockResolvedValue(true),
  getSystemPrinters: vi.fn().mockResolvedValue([]),
  printPdfFile: vi.fn().mockResolvedValue(true),
}));

const originalCreateObjectURL = URL.createObjectURL;
const originalRevokeObjectURL = URL.revokeObjectURL;

describe('PDFStudio Component', () => {
  beforeEach(() => {
    localStorage.clear();
    URL.createObjectURL = vi.fn(() => 'blob:mock-studio-url');
    URL.revokeObjectURL = vi.fn();
    vi.clearAllMocks();
  });

  afterEach(() => {
    localStorage.clear();
    URL.createObjectURL = originalCreateObjectURL;
    URL.revokeObjectURL = originalRevokeObjectURL;
    cleanup();
  });

  const createDummyPdfFile = (name = 'test-doc.pdf') => {
    return new File(['%PDF-1.4 dummy content'], name, { type: 'application/pdf' });
  };

  it('renders initial empty workspace in Arabic', () => {
    render(<PDFStudio locale="ar" />);

    expect(screen.getByText(/PDFCraft/i)).toBeInTheDocument();
    expect(screen.getByText(/استورد PDF لبدء العمل/i)).toBeInTheDocument();
    expect(screen.getByText(/اختر ملفات PDF/i)).toBeInTheDocument();
    expect(screen.getByText(/عرض الأدوات/i)).toBeInTheDocument();
  });

  it('defaults to English when locale prop is omitted or unsupported', () => {
    render(<PDFStudio />);

    expect(screen.getByText(/PDFCraft/i)).toBeInTheDocument();
    expect(screen.getByText(/Import PDF to Launch Studio Workspace/i)).toBeInTheDocument();
    expect(screen.getByText(/Select PDF Files/i)).toBeInTheDocument();
    expect(screen.getByText(/Back to All Tools/i)).toBeInTheDocument();
  });

  it('renders English UI when locale="en" with initialFile', () => {
    const file = createDummyPdfFile('my-invoice.pdf');
    render(<PDFStudio locale="en" initialFile={file} />);

    expect(screen.getByText('my-invoice.pdf')).toBeInTheDocument();
    expect(screen.getByText('Print')).toBeInTheDocument();
    expect(screen.getByText('Save & Export')).toBeInTheDocument();
  });

  it('renders central viewer and toolbar controls when loaded with initialFile', () => {
    const file = createDummyPdfFile('my-invoice.pdf');
    render(<PDFStudio locale="ar" initialFile={file} />);

    // Shows file name in header
    expect(screen.getByText('my-invoice.pdf')).toBeInTheDocument();

    // Undo and Redo buttons exist and disabled initially
    const undoBtn = screen.getByLabelText('تراجع');
    const redoBtn = screen.getByLabelText('إعادة');
    expect(undoBtn).toBeDisabled();
    expect(redoBtn).toBeDisabled();

    // Print and Export buttons
    expect(screen.getByText('طباعة')).toBeInTheDocument();
    expect(screen.getByText('حفظ وتصدير')).toBeInTheDocument();

    // Iframe with viewer src and title matching file name
    const iframe = screen.getByTitle('my-invoice.pdf');
    expect(iframe).toBeInTheDocument();
    expect(iframe).toHaveAttribute('src', expect.stringContaining('viewer.html'));
  });

  it('collapses and expands left toolbar rail', () => {
    const file = createDummyPdfFile();
    render(<PDFStudio locale="ar" initialFile={file} />);

    const collapseBtn = screen.getByLabelText('Collapse sidebar');
    fireEvent.click(collapseBtn);

    // After collapsing, button should have Expand sidebar label
    expect(screen.getByLabelText('Expand sidebar')).toBeInTheDocument();

    // Expand again
    const expandBtn = screen.getByLabelText('Expand sidebar');
    fireEvent.click(expandBtn);
    expect(screen.getByLabelText('Collapse sidebar')).toBeInTheDocument();
  });

  it('can dismiss the Arabic full-width mobile toolbox without selecting a tool', () => {
    render(<PDFStudio locale="ar" initialFile={createDummyPdfFile('invoice.pdf')} />);
    const trigger = screen.getByRole('button', { name: /^الأدوات$/ });
    fireEvent.click(trigger);

    const dialog = screen.getByRole('dialog', { name: 'أدوات الاستوديو' });
    const close = within(dialog).getByRole('button', { name: 'إغلاق قائمة الأدوات' });
    expect(close).toHaveFocus();
    fireEvent.click(close);

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(trigger).toHaveFocus();
    expect(trigger).toHaveAttribute('aria-expanded', 'false');
    expect(screen.getByTitle('invoice.pdf')).toBeInTheDocument();
  });

  it('keeps file import notifications from covering the active mobile toolbox', async () => {
    const { container } = render(<PDFStudio locale="ar" />);
    fireEvent.change(container.querySelector('input[type="file"]')!, {
      target: { files: [createDummyPdfFile()] },
    });
    const trigger = await screen.findByRole('button', { name: /^الأدوات$/ });
    const notice = await screen.findByText(/أضيف 1 من ملفات PDF/);
    expect(notice).toBeVisible();
    fireEvent.click(trigger);

    expect(screen.getByRole('dialog', { name: 'أدوات الاستوديو' })).toBeVisible();
    expect(screen.queryByText(/أضيف 1 من ملفات PDF/)).not.toBeInTheDocument();
  });

  it('supports keyboard dismissal after navigating within the mobile toolbox', () => {
    render(<PDFStudio locale="ar" initialFile={createDummyPdfFile()} />);
    const trigger = screen.getByRole('button', { name: /^الأدوات$/ });
    fireEvent.click(trigger);

    const dialog = screen.getByRole('dialog', { name: 'أدوات الاستوديو' });
    const search = within(dialog).getByRole('textbox', { name: 'ابحث في أدوات الاستوديو' });
    search.focus();
    fireEvent.change(search, { target: { value: 'علامة مائية' } });
    expect(within(dialog).getAllByText(/إضافة علامة مائية/i).length).toBeGreaterThan(0);
    fireEvent.keyDown(search, { key: 'Escape' });

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(trigger).toHaveFocus();
  });

  it('opens tool drawer when clicking a tool icon on the left rail', () => {
    const file = createDummyPdfFile();
    render(<PDFStudio locale="ar" initialFile={file} />);

    // Click rotate tool (matches تدويرPDF in featured)
    const rotateBtn = screen.getAllByRole('button', { name: /تدوير/i })[0];
    fireEvent.click(rotateBtn);

    // Tool drawer should open with Apply button and Cancel button
    expect(screen.getByText('تطبيق التغييرات')).toBeInTheDocument();
    expect(screen.getByText('إلغاء')).toBeInTheDocument();

    // Click cancel in drawer
    const cancelBtn = screen.getByText('إلغاء');
    fireEvent.click(cancelBtn);
    expect(screen.queryByText('تطبيق التغييرات')).not.toBeInTheDocument();
  });

  it('executes operation, updates history stack, enables undo and export', async () => {
    const mockOutputBlob = new Blob(['%PDF-1.4 modified'], { type: 'application/pdf' });
    vi.spyOn(studioProcessors, 'executeStudioOperation').mockResolvedValue(mockOutputBlob);

    const file = createDummyPdfFile('sample.pdf');
    render(<PDFStudio locale="ar" initialFile={file} />);

    // Open Rotate tool
    const rotateBtn = screen.getAllByRole('button', { name: /تدوير/i })[0];
    fireEvent.click(rotateBtn);

    // Click Apply
    const applyBtn = screen.getByText('تطبيق التغييرات');
    fireEvent.click(applyBtn);

    // Wait for operation to complete
    await waitFor(() => {
      expect(studioProcessors.executeStudioOperation).toHaveBeenCalled();
    });

    // Undo button should now be enabled
    const undoBtn = screen.getByLabelText('تراجع');
    await waitFor(() => {
      expect(undoBtn).not.toBeDisabled();
    });

    // Click Undo
    fireEvent.click(undoBtn);

    // Redo button should now be enabled
    const redoBtn = screen.getByLabelText('إعادة');
    await waitFor(() => {
      expect(redoBtn).not.toBeDisabled();
    });

    // Export document
    const exportBtn = screen.getByText('حفظ وتصدير');
    fireEvent.click(exportBtn);

    await waitFor(() => {
      expect(tauriBridge.saveBlobFileDetailed).toHaveBeenCalled();
    });
  });

  it('filters tools by search query in the left rail', () => {
    const file = createDummyPdfFile();
    render(<PDFStudio locale="ar" initialFile={file} />);

    const searchInput = screen.getByPlaceholderText(/ابحث في الأدوات/i);
    fireEvent.change(searchInput, { target: { value: 'علامة مائية' } });

    // Should find matching tools
    expect(screen.getAllByText(/تم العثور/i).length).toBeGreaterThan(0);
    expect(screen.getAllByText(/إضافة علامة مائية/i)[0]).toBeInTheDocument();
  });

  it('handles export convert tools without altering central PDF viewer', async () => {
    const mockExportBlob = new Blob(['dummy docx'], { type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' });
    vi.spyOn(studioProcessors, 'executeStudioExport').mockResolvedValue({
      blob: mockExportBlob,
      filename: 'sample_converted.docx',
    });

    const file = createDummyPdfFile('sample.pdf');
    render(<PDFStudio locale="ar" initialFile={file} />);

    // Filter for Word tool
    const searchInput = screen.getByPlaceholderText(/ابحث في الأدوات/i);
    fireEvent.change(searchInput, { target: { value: 'Word' } });

    // Click PDF to Word
    const wordToolBtn = screen.getByTestId('tool-item-pdf-to-docx');
    fireEvent.click(wordToolBtn);

    // Drawer opens with export button
    const exportBtn = screen.getByText('بدء التصدير');
    expect(exportBtn).toBeInTheDocument();
    fireEvent.click(exportBtn);

    await waitFor(() => {
      expect(studioProcessors.executeStudioExport).toHaveBeenCalled();
      expect(tauriBridge.saveBlobFileDetailed).toHaveBeenCalledWith(
        mockExportBlob,
        'sample_converted.docx'
      );
    });

    // Original iframe is still present and valid
    expect(screen.getByTitle('sample.pdf')).toBeInTheDocument();
  });

  it('toggles favorite tools and filters via favorites pill', () => {
    const file = createDummyPdfFile();
    render(<PDFStudio locale="ar" initialFile={file} />);

    // Find favorite button for rotate tool
    const favButtons = screen.getAllByTitle('إضافة للمفضلة');
    expect(favButtons.length).toBeGreaterThan(0);
    fireEvent.click(favButtons[0]);

    // Check filter pill for favorites
    const favPill = screen.getByTestId('filter-pill-favorites');
    fireEvent.click(favPill);

    // Should show at least 1 tool in favorites
    expect(screen.getAllByText(/تم العثور/i).length).toBeGreaterThan(0);
  });

  it('opens history timeline popover and split export dropdown', async () => {
    const mockOutputBlob = new Blob(['%PDF-1.4 modified'], { type: 'application/pdf' });
    vi.spyOn(studioProcessors, 'executeStudioOperation').mockResolvedValue(mockOutputBlob);

    const file = createDummyPdfFile('history-doc.pdf');
    render(<PDFStudio locale="ar" initialFile={file} />);

    // Apply a tool to build history
    const rotateBtn = screen.getAllByRole('button', { name: /تدوير/i })[0];
    fireEvent.click(rotateBtn);
    fireEvent.click(screen.getByText('تطبيق التغييرات'));

    await waitFor(() => {
      expect(studioProcessors.executeStudioOperation).toHaveBeenCalled();
    });

    // Open history popover
    const historyBadge = screen.getByTitle('عرض سجل العمليات');
    fireEvent.click(historyBadge);
    expect(screen.getByText('سجل العمليات')).toBeInTheDocument();

    // Open export dropdown
    const moreExportBtn = screen.getByLabelText('More export formats');
    fireEvent.click(moreExportBtn);
    expect(screen.getByText(/تصدير إلى Word/i)).toBeInTheDocument();
    expect(screen.getByText(/تصدير الصور/i)).toBeInTheDocument();
  });

  it('renders non-scrolling two-tier filter controls and toggles category filters', () => {
    const file = createDummyPdfFile();
    render(<PDFStudio locale="ar" initialFile={file} />);

    // Tier 1 pills
    expect(screen.getByTestId('filter-pill-all')).toBeInTheDocument();
    expect(screen.getByTestId('filter-pill-featured')).toBeInTheDocument();
    expect(screen.getByTestId('filter-pill-favorites')).toBeInTheDocument();
    expect(screen.getByTestId('filter-pill-recent')).toBeInTheDocument();

    // Tier 2 category pills
    const orgPill = screen.getByTestId('filter-pill-organize-manage');
    expect(orgPill).toBeInTheDocument();

    // Click category pill to filter
    fireEvent.click(orgPill);
    expect(screen.getAllByText(/تم العثور/i).length).toBeGreaterThan(0);

    // Click again to toggle back to all
    fireEvent.click(orgPill);
    expect(screen.getByText(/تصفح الأقسام/i)).toBeInTheDocument();
  });

  it('supports multi-document tabs, switching active document, and batch ZIP export', async () => {
    const file1 = createDummyPdfFile('contract_part1.pdf');
    const file2 = createDummyPdfFile('contract_part2.pdf');

    render(<PDFStudio locale="ar" />);

    // Batch load multiple files via file input in empty workspace
    const uploadInput = document.querySelector('input[type="file"]') as HTMLInputElement;
    expect(uploadInput).toBeInTheDocument();

    fireEvent.change(uploadInput, {
      target: { files: [file1, file2] },
    });

    // Both tabs should now be rendered in the document tabs bar
    await waitFor(() => {
      expect(screen.getByText('contract_part1.pdf')).toBeInTheDocument();
      expect(screen.getByText('contract_part2.pdf')).toBeInTheDocument();
    });

    // Currently active viewer iframe should be the first document
    expect(await screen.findByTitle('contract_part1.pdf')).toBeInTheDocument();

    // Click the second tab to switch active document
    const tab2 = screen.getByText('contract_part2.pdf');
    fireEvent.click(tab2);

    // Active viewer iframe should now switch to contract_part2.pdf
    await waitFor(() => {
      expect(screen.getByTitle('contract_part2.pdf')).toBeInTheDocument();
    });

    // Open export dropdown - should show batch export option for 2 documents
    const moreExportBtn = screen.getByLabelText('More export formats');
    fireEvent.click(moreExportBtn);
    expect(screen.getByText(/تصدير جميع المستندات|Pack all documents/i)).toBeInTheDocument();

    // Open Merge PDF tool - drawer should show contract_part1.pdf as quick-add option
    const searchInput = screen.getByPlaceholderText(/ابحث في الأدوات/i);
    fireEvent.change(searchInput, { target: { value: 'دمج' } });

    const mergeBtn = screen.getByTestId('tool-item-merge-pdf');
    fireEvent.click(mergeBtn);

    // Check quick add button exists for the other open document
    expect(screen.getByText(/إضافة مستند مفتوح/i)).toBeInTheDocument();

    // Close the second tab
    const closeBtn2 = screen.getByLabelText('Close contract_part2.pdf');
    fireEvent.click(closeBtn2);

    // After closing tab 2, active document reverts to contract_part1.pdf
    await waitFor(() => {
      expect(screen.queryByTitle('contract_part2.pdf')).not.toBeInTheDocument();
      expect(screen.getByTitle('contract_part1.pdf')).toBeInTheDocument();
    });
  });

  it('renders rich parameters in tool drawer for extract-pages, decrypt-pdf, and n-up-pdf', async () => {
    const file = createDummyPdfFile('test-tools.pdf');
    render(<PDFStudio locale="ar" initialFile={file} />);

    const searchInput = screen.getByPlaceholderText(/ابحث في الأدوات/i);

    // 1. Check extract-pages parameters
    fireEvent.change(searchInput, { target: { value: 'استخراج الصفحات' } });
    const extractBtn = screen.getByTestId('tool-item-extract-pages');
    fireEvent.click(extractBtn);

    expect(screen.getByText(/نطاق الصفحات المراد استخراجها/i)).toBeInTheDocument();
    expect(screen.getByPlaceholderText('1-3, 5')).toBeInTheDocument();

    // 2. Check decrypt-pdf parameters
    fireEvent.change(searchInput, { target: { value: 'كلمة مرور' } });
    const decryptBtn = screen.getByTestId('tool-item-decrypt-pdf');
    fireEvent.click(decryptBtn);

    expect(screen.getByText(/كلمة مرور المستند/i)).toBeInTheDocument();
    expect(screen.getByPlaceholderText(/أدخل كلمة المرور إن وجدت/i)).toBeInTheDocument();

    // 3. Check n-up-pdf parameters
    fireEvent.change(searchInput, { target: { value: 'N-Up' } });
    const nUpBtn = screen.getByTestId('tool-item-n-up-pdf');
    fireEvent.click(nUpBtn);

    expect(screen.getByText(/عدد الصفحات في الورقة/i)).toBeInTheDocument();
    expect(screen.getByText('2-Up')).toBeInTheDocument();
    expect(screen.getByText('4-Up')).toBeInTheDocument();
  });

  it('passes current PDF to the dedicated tool without calling a mismatched processor', async () => {
    const file = createDummyPdfFile('فاتورة.pdf');
    const { unmount } = render(<PDFStudio locale="en" initialFile={file} />);
    const search = screen.getByTestId('studio-tool-search');
    fireEvent.change(search, { target: { value: 'split' } });
    fireEvent.click(screen.getByTestId('tool-item-split-pdf'));
    fireEvent.click(screen.getByRole('button', { name: /Open View/ }));
    expect(push).toHaveBeenCalledWith('/en/tools/split-pdf');
    expect(studioProcessors.executeStudioOperation).not.toHaveBeenCalled();
    const transferred = takeStudioToolFile('split-pdf');
    expect(transferred?.name).toBe(file.name);
    expect(transferred?.size).toBe(file.size);
    unmount();
    render(<PDFStudio locale="en" />);
    expect(await screen.findByTitle(file.name)).toBeInTheDocument();
  });

  it('serializes save dialogs and retains a cancelled output for retry', async () => {
    const save = vi.mocked(tauriBridge.saveBlobFileDetailed);
    let resolve!: (value: {status: 'cancelled'}) => void;
    save.mockImplementationOnce(() => new Promise((done) => { resolve = done; }));
    render(<PDFStudio locale="en" initialFile={createDummyPdfFile('original.pdf')} />);
    const button = screen.getByRole('button', { name: 'Save & Export' });
    fireEvent.click(button);
    fireEvent.click(button);
    await waitFor(() => expect(save).toHaveBeenCalledTimes(1));
    resolve({status: 'cancelled'});
    const retry = await screen.findByRole('button', { name: 'Retry save' });
    await waitFor(() => expect(retry).not.toBeDisabled());
    expect(screen.getByText(/original_edited.pdf/)).toBeInTheDocument();
    fireEvent.click(retry);
    await waitFor(() => expect(save).toHaveBeenCalledTimes(2));
    await waitFor(() => expect(screen.queryByRole('button', { name: 'Retry save' })).not.toBeInTheDocument());
  });

  it('saves the PDF.js form and annotation snapshot rather than the pre-edit blob', async () => {
    const source = await PDFDocument.create();
    const page = source.addPage([280, 400]);
    const field = source.getForm().createTextField('name');
    field.addToPage(page, { x: 20, y: 120, width: 180, height: 24 });
    const file = new File([new Uint8Array(await source.save())], 'form.pdf', { type: 'application/pdf' });
    field.setText('Updated from preview');
    const edit = new Uint8Array(await source.save());
    const snapshot = vi.fn().mockResolvedValue(edit);
    render(<PDFStudio locale="en" initialFile={file} />);
    const iframe = (await screen.findByTitle('form.pdf')) as HTMLIFrameElement;
    Object.assign(iframe.contentWindow!, { PDFViewerApplication: { pdfDocument: {
      numPages: 1, annotationStorage: { size: 1 }, saveDocument: snapshot,
    } } });
    fireEvent.click(screen.getByRole('button', { name: 'Save & Export' }));
    await waitFor(() => expect(tauriBridge.saveBlobFileDetailed).toHaveBeenCalled());
    expect(snapshot).toHaveBeenCalledTimes(1);
    const [saved, name] = vi.mocked(tauriBridge.saveBlobFileDetailed).mock.lastCall!;
    expect(name).toBe('form_edited.pdf');
    const bytes = await new Promise<ArrayBuffer>((resolve) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result as ArrayBuffer);
      reader.readAsArrayBuffer(saved as Blob);
    });
    expect((await PDFDocument.load(bytes)).getForm().getTextField('name').getText()).toBe('Updated from preview');
  });

  it('uses the Android picker once and does not reopen a WebView picker after cancellation', async () => {
    vi.mocked(tauriBridge.isAndroidTauri).mockReturnValueOnce(true);
    vi.mocked(tauriBridge.pickAndroidFiles).mockResolvedValueOnce([]);
    const { container } = render(<PDFStudio locale="en" />);
    const htmlPicker = vi.spyOn(container.querySelector<HTMLInputElement>('input[type="file"]')!, 'click');
    fireEvent.click(screen.getByRole('button', { name: /Select PDF Files/i }));
    await waitFor(() => expect(tauriBridge.pickAndroidFiles).toHaveBeenCalledTimes(1));
    expect(htmlPicker).not.toHaveBeenCalled();
    expect(screen.getByText('Import PDF to Launch Studio Workspace')).toBeInTheDocument();
  });
});

