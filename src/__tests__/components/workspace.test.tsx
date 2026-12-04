import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import { PDFDocument } from 'pdf-lib';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import HomePageClient from '@/app/[locale]/HomePageClient';
import { OpenStudioActions } from '@/components/common/OpenStudioActions';
import { RecentHistory } from '@/components/common/RecentHistory';
import { WorkspaceSettings } from '@/components/common/WorkspaceSettings';
import { WorkspaceNavigation } from '@/components/layout/WorkspaceNavigation';
import { FavoriteButton } from '@/components/ui/FavoriteButton';
import { addRecentFile } from '@/lib/storage/recent-files';
import { takeStudioLaunch } from '@/lib/storage/studio-launch';
import en from '../../../messages/en.json';
import ar from '../../../messages/ar.json';

const driver = vi.hoisted(() => ({ push: vi.fn(), pathname: '/en/', android: false, picker: vi.fn() }));
vi.mock('next/navigation', () => ({
  usePathname: () => driver.pathname,
  useRouter: () => ({ push: driver.push }),
}));
vi.mock('@/lib/tauri-bridge', () => ({
  isAndroidTauri: () => driver.android,
  pickAndroidFiles: driver.picker,
}));
vi.mock('@/components/common/UpdateCheckButton', () => ({ UpdateCheckButton: () => null }));

function mount(ui: React.ReactNode, locale: 'ar' | 'en' = 'en') {
  return render(<NextIntlClientProvider locale={locale} messages={locale === 'ar' ? ar : en} timeZone="UTC">{ui}</NextIntlClientProvider>);
}

describe('mobile PDF workspace', () => {
  beforeEach(() => {
    localStorage.clear();
    document.documentElement.classList.remove('dark');
    driver.pathname = '/en/';
    driver.push.mockReset();
    driver.android = false;
    driver.picker.mockReset();
    takeStudioLaunch();
  });

  it('creates a real A4 PDF, opens Studio and consumes the file only once', async () => {
    mount(<OpenStudioActions locale="ar" />, 'ar');
    fireEvent.click(screen.getByRole('button', { name: ar.workspace.createPdf }));
    await waitFor(() => expect(driver.push).toHaveBeenCalledOnce());
    expect(driver.push).toHaveBeenCalledWith('/ar/studio');
    const file = takeStudioLaunch()!;
    expect(file.name).toBe('مستند جديد.pdf');
    expect(file.type).toBe('application/pdf');
    const buffer = await new Promise<ArrayBuffer>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result as ArrayBuffer);
      reader.onerror = reject;
      reader.readAsArrayBuffer(file);
    });
    const parsed = await PDFDocument.load(buffer);
    expect(parsed.getPageCount()).toBe(1);
    expect(parsed.getPage(0).getWidth()).toBeCloseTo(595.28);
    expect(takeStudioLaunch()).toBeNull();
  });

  it('passes a selected Arabic-named PDF unchanged but does nothing when selection is cancelled', async () => {
    const { container } = mount(<OpenStudioActions locale="ar" />, 'ar');
    const picker = container.querySelector<HTMLInputElement>('input[type=file]')!;
    fireEvent.change(picker, { target: { files: [] } });
    expect(driver.push).not.toHaveBeenCalled();
    const document = await PDFDocument.create();
    document.addPage();
    const file = new File([Uint8Array.from(await document.save()).buffer], 'التقرير المالي 2026.pdf', { type: 'application/pdf' });
    fireEvent.change(picker, { target: { files: [file] } });
    expect(driver.push).toHaveBeenCalledWith('/ar/studio');
    expect(takeStudioLaunch()).toBe(file);
  });

  it('uses the single-file Android SAF dialog and differentiates cancellation from a real open failure', async () => {
    driver.android = true;
    driver.picker.mockResolvedValueOnce([]).mockRejectedValueOnce(new RangeError('Too long'));
    mount(<OpenStudioActions locale="ar" />, 'ar');
    const open = screen.getByRole('button', { name: ar.workspace.openPdf });
    fireEvent.click(open);
    await waitFor(() => expect(open).not.toBeDisabled());
    expect(driver.picker).toHaveBeenCalledWith(expect.objectContaining({ accept: ['application/pdf', '.pdf'], maxFiles: 1 }));
    expect(driver.push).not.toHaveBeenCalled();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    fireEvent.click(open);
    expect(await screen.findByRole('alert')).toHaveTextContent(ar.workspace.openTooLarge);
    expect(driver.push).not.toHaveBeenCalled();

    const document = await PDFDocument.create();
    document.addPage();
    const file = new File([Uint8Array.from(await document.save()).buffer], 'تقرير.pdf', { type: 'application/pdf' });
    driver.picker.mockResolvedValueOnce([file]);
    await waitFor(() => expect(open).not.toBeDisabled());
    fireEvent.click(open);
    await waitFor(() => expect(driver.push).toHaveBeenCalledWith('/ar/studio'));
    expect(takeStudioLaunch()).toBe(file);
  });

  it('localizes quick search and provides actual tool links', () => {
    mount(<HomePageClient locale="ar" localizedToolContent={{ 'merge-pdf': { title: 'دمج ملفات PDF', description: 'دمج صفحات' } }} />, 'ar');
    expect(screen.getByRole('heading', { name: ar.workspace.title })).toBeVisible();
    fireEvent.change(screen.getByRole('searchbox', { name: ar.workspace.searchLabel }), { target: { value: 'دمج' } });
    expect(screen.getByRole('link', { name: 'دمج ملفات PDF' })).toHaveAttribute('href', '/ar/tools/merge-pdf');
    fireEvent.click(screen.getByRole('button', { name: ar.workspace.clearSearch }));
    expect(screen.getByRole('heading', { name: ar.workspace.categories })).toBeVisible();
  });

  it('updates Favorites when the same tool has two mounted favorite buttons', () => {
    mount(<><FavoriteButton toolId="merge-pdf" /><FavoriteButton toolId="compress-pdf" /><FavoriteButton toolId="merge-pdf" /></>);
    const stars = screen.getAllByRole('button');
    fireEvent.click(stars[0]);
    expect(stars[2]).toHaveAttribute('aria-pressed', 'true');
    fireEvent.click(stars[1]);
    expect(JSON.parse(localStorage.getItem('pdfcraft-favorite-tools')!)).toEqual(['merge-pdf', 'compress-pdf']);
    fireEvent.click(stars[2]);
    expect(stars[0]).toHaveAttribute('aria-pressed', 'false');
    expect(stars[1]).toHaveAttribute('aria-pressed', 'true');
  });

  it('updates mounted history, isolates mixed-script filenames, and clears only after confirmation', () => {
    mount(<RecentHistory locale="ar" />, 'ar');
    expect(screen.getByText(ar.workspace.noRecent)).toBeVisible();
    act(() => { addRecentFile('حساب 2026.pdf', 1024, 'studio'); });
    expect(screen.getByText('حساب 2026.pdf').tagName).toBe('BDI');
    fireEvent.click(screen.getByRole('button', { name: ar.workspace.clearHistory }));
    expect(screen.getByText('حساب 2026.pdf')).toBeVisible();
    fireEvent.click(screen.getByRole('button', { name: ar.workspace.confirmClear }));
    expect(screen.getByText(ar.workspace.noRecent)).toBeVisible();
  });

  it('keeps task navigation accessible in Arabic without covering Studio or tool controls', () => {
    driver.pathname = '/ar/tools/category/optimize-repair/';
    const { unmount } = mount(<WorkspaceNavigation locale="ar" />, 'ar');
    const nav = screen.getByRole('navigation', { name: ar.workspace.navigation.label });
    expect(within(nav).getAllByRole('link')).toHaveLength(5);
    expect(within(nav).getByRole('link', { name: ar.workspace.navigation.tools })).toHaveAttribute('aria-current', 'page');
    expect(within(nav).getByRole('link', { name: ar.workspace.navigation.settings })).toHaveAttribute('href', '/ar/settings');
    unmount();
    for (const pathname of ['/ar/studio/', '/ar/tools/merge-pdf/']) {
      driver.pathname = pathname;
      const task = mount(<WorkspaceNavigation locale="ar" />, 'ar');
      expect(screen.queryByRole('navigation')).not.toBeInTheDocument();
      task.unmount();
    }
  });

  it('persists theme and language settings and routes to the equivalent localized page', () => {
    mount(<WorkspaceSettings locale="en" />);
    fireEvent.change(screen.getByLabelText(en.workspace.appearance), { target: { value: 'dark' } });
    expect(localStorage.getItem('theme')).toBe('dark');
    expect(document.documentElement).toHaveClass('dark');
    fireEvent.change(screen.getByLabelText(en.workspace.appearance), { target: { value: 'system' } });
    expect(localStorage.getItem('theme')).toBeNull();
    fireEvent.change(screen.getByLabelText(en.workspace.language), { target: { value: 'ar' } });
    expect(localStorage.getItem('pdfcraft-language-preference')).toBe('ar');
    expect(driver.push).toHaveBeenCalledWith('/ar/settings');
  });
});
