'use client';

import React from 'react';
import {
  FileText,
  FileCode,
  Mail,
  BookOpen,
  Image,
  Palette,
} from 'lucide-react';

interface ImportAppendToolOptionsProps {
  toolId: string;
  options: Record<string, any>;
  onChange: (key: string, value: any) => void;
  locale?: string;
}

export function ImportAppendToolOptions({
  toolId,
  options,
  onChange,
  locale = 'en',
}: ImportAppendToolOptionsProps) {
  const validLocale = (locale as string) || 'en';
  const isZh = validLocale.toLowerCase().startsWith('zh');

  switch (toolId) {
    case 'markdown-to-pdf': {
      const pageSize = options.pageSize || 'a4';
      const theme = options.theme || 'github';
      const gfm = options.gfm ?? true;
      const syntaxHighlight = options.syntaxHighlight ?? true;

      return (
        <div className="space-y-4">
          <div className="rounded-xl border border-border/70 bg-card p-4 space-y-3">
            <label className="text-xs font-semibold text-muted-foreground uppercase tracking-wider block">
              {isZh ? 'إعدادات تحويل Markdown إلى PDF' : 'Markdown to PDF Settings'}
            </label>
            <div className="grid grid-cols-2 gap-3 text-xs">
              <div>
                <label className="text-muted-foreground block mb-1">{isZh ? 'حجم الصفحة' : 'Page Size'}</label>
                <select
                  value={pageSize}
                  onChange={(e) => onChange('pageSize', e.target.value)}
                  className="w-full px-2.5 py-1.5 rounded-lg border border-border bg-background"
                >
                  <option value="a4">A4 (210×297mm)</option>
                  <option value="letter">US Letter</option>
                </select>
              </div>
              <div>
                <label className="text-muted-foreground block mb-1">{isZh ? 'السمة' : 'Theme'}</label>
                <select
                  value={theme}
                  onChange={(e) => onChange('theme', e.target.value)}
                  className="w-full px-2.5 py-1.5 rounded-lg border border-border bg-background"
                >
                  <option value="github">{isZh ? 'نمط GitHub' : 'GitHub Style'}</option>
                  <option value="light">{isZh ? 'فاتح بسيط' : 'Minimal Light'}</option>
                  <option value="dark">{isZh ? 'داكن' : 'Midnight Dark'}</option>
                </select>
              </div>
            </div>
            <div className="space-y-2 pt-2 text-xs">
              <label className="flex items-center justify-between cursor-pointer">
                <span>{isZh ? 'تنسيق GFM' : 'GFM Flavor'}</span>
                <input
                  type="checkbox"
                  checked={gfm}
                  onChange={(e) => onChange('gfm', e.target.checked)}
                  className="w-4 h-4 rounded text-primary"
                />
              </label>
              <label className="flex items-center justify-between cursor-pointer">
                <span>{isZh ? 'تمييز الكود' : 'Code Syntax Highlighting'}</span>
                <input
                  type="checkbox"
                  checked={syntaxHighlight}
                  onChange={(e) => onChange('syntaxHighlight', e.target.checked)}
                  className="w-4 h-4 rounded text-primary"
                />
              </label>
            </div>
          </div>
        </div>
      );
    }

    case 'json-to-pdf': {
      const pageSize = options.pageSize || 'A4';
      const fontSize = options.fontSize ?? 11;
      const indentSpaces = options.indentSpaces ?? 2;
      const showLineNumbers = options.showLineNumbers ?? true;

      return (
        <div className="space-y-4">
          <div className="rounded-xl border border-border/70 bg-card p-4 space-y-3">
            <label className="text-xs font-semibold text-muted-foreground uppercase tracking-wider block">
              {isZh ? 'إعدادات تحويل JSON إلى PDF' : 'JSON to PDF Settings'}
            </label>
            <div className="grid grid-cols-2 gap-3 text-xs">
              <div>
                <label className="text-muted-foreground block mb-1">{isZh ? 'حجم الخط' : 'Font Size'}</label>
                <input
                  type="number"
                  min="8"
                  max="18"
                  value={fontSize}
                  onChange={(e) => onChange('fontSize', parseInt(e.target.value) || 11)}
                  className="w-full px-2.5 py-1.5 rounded-lg border border-border bg-background"
                />
              </div>
              <div>
                <label className="text-muted-foreground block mb-1">{isZh ? 'مسافات الإزاحة' : 'Indent Spaces'}</label>
                <select
                  value={indentSpaces}
                  onChange={(e) => onChange('indentSpaces', parseInt(e.target.value) || 2)}
                  className="w-full px-2.5 py-1.5 rounded-lg border border-border bg-background"
                >
                  <option value={2}>{isZh ? 'مسافتان' : '2 Spaces'}</option>
                  <option value={4}>{isZh ? 'أربع مسافات' : '4 Spaces'}</option>
                </select>
              </div>
            </div>
            <div className="pt-2 flex items-center justify-between text-xs">
              <span>{isZh ? 'إظهار أرقام الأسطر' : 'Show Line Numbers'}</span>
              <input
                type="checkbox"
                checked={showLineNumbers}
                onChange={(e) => onChange('showLineNumbers', e.target.checked)}
                className="w-4 h-4 rounded text-primary"
              />
            </div>
          </div>
        </div>
      );
    }

    case 'txt-to-pdf': {
      const fontSize = options.fontSize ?? 12;
      const lineHeight = options.lineHeight ?? 1.5;
      const fontId = options.fontId || 'helvetica';

      return (
        <div className="space-y-4">
          <div className="rounded-xl border border-border/70 bg-card p-4 space-y-3">
            <label className="text-xs font-semibold text-muted-foreground uppercase tracking-wider block">
              {isZh ? 'إعدادات تحويل النص إلى PDF' : 'Text to PDF Settings'}
            </label>
            <div className="grid grid-cols-2 gap-3 text-xs">
              <div>
                <label className="text-muted-foreground block mb-1">{isZh ? 'حجم الخط' : 'Font Size'}</label>
                <input
                  type="number"
                  min="9"
                  max="20"
                  value={fontSize}
                  onChange={(e) => onChange('fontSize', parseInt(e.target.value) || 12)}
                  className="w-full px-2.5 py-1.5 rounded-lg border border-border bg-background"
                />
              </div>
              <div>
                <label className="text-muted-foreground block mb-1">{isZh ? 'ارتفاع السطر' : 'Line Height'}</label>
                <select
                  value={lineHeight}
                  onChange={(e) => onChange('lineHeight', parseFloat(e.target.value) || 1.5)}
                  className="w-full px-2.5 py-1.5 rounded-lg border border-border bg-background"
                >
                  <option value={1.2}>{isZh ? '1.2× مدمج' : '1.2x Compact'}</option>
                  <option value={1.5}>{isZh ? '1.5× عادي' : '1.5x Normal'}</option>
                  <option value={1.8}>{isZh ? '1.8× متباعد' : '1.8x Relaxed'}</option>
                </select>
              </div>
            </div>
          </div>
        </div>
      );
    }

    case 'email-to-pdf': {
      const includeCcBcc = options.includeCcBcc ?? true;
      const includeAttachments = options.includeAttachments ?? true;

      return (
        <div className="space-y-4">
          <div className="rounded-xl border border-border/70 bg-card p-4 space-y-3">
            <label className="text-xs font-semibold text-muted-foreground uppercase tracking-wider block">
              {isZh ? 'إعدادات تحويل البريد إلى PDF' : 'Email to PDF Settings'}
            </label>
            <div className="space-y-2 text-xs">
              <label className="flex items-center justify-between cursor-pointer">
                <span>{isZh ? 'تضمين حقول CC وBCC' : 'Include CC & BCC Headers'}</span>
                <input
                  type="checkbox"
                  checked={includeCcBcc}
                  onChange={(e) => onChange('includeCcBcc', e.target.checked)}
                  className="w-4 h-4 rounded text-primary"
                />
              </label>
              <label className="flex items-center justify-between cursor-pointer">
                <span>{isZh ? 'سرد المرفقات في جدول' : 'List Attachments Table'}</span>
                <input
                  type="checkbox"
                  checked={includeAttachments}
                  onChange={(e) => onChange('includeAttachments', e.target.checked)}
                  className="w-4 h-4 rounded text-primary"
                />
              </label>
            </div>
          </div>
        </div>
      );
    }

    case 'cbz-to-pdf': {
      const quality = options.quality ?? 0.85;
      const maintainAspectRatio = options.maintainAspectRatio ?? true;

      return (
        <div className="space-y-4">
          <div className="rounded-xl border border-border/70 bg-card p-4 space-y-3">
            <label className="text-xs font-semibold text-muted-foreground uppercase tracking-wider block">
              {isZh ? 'إعدادات تحويل CBZ إلى PDF' : 'CBZ to PDF Settings'}
            </label>
            <div className="space-y-1.5">
              <div className="flex justify-between text-xs">
                <span>{isZh ? 'جودة الصورة' : 'Image Quality'}</span>
                <span className="font-semibold text-primary">{Math.round(quality * 100)}%</span>
              </div>
              <input
                type="range"
                min="0.5"
                max="1.0"
                step="0.05"
                value={quality}
                onChange={(e) => onChange('quality', parseFloat(e.target.value))}
                className="w-full accent-primary"
              />
            </div>
            <div className="pt-2 flex items-center justify-between text-xs">
              <span>{isZh ? 'الحفاظ على نسبة الأبعاد' : 'Maintain Aspect Ratio'}</span>
              <input
                type="checkbox"
                checked={maintainAspectRatio}
                onChange={(e) => onChange('maintainAspectRatio', e.target.checked)}
                className="w-4 h-4 rounded text-primary"
              />
            </div>
          </div>
        </div>
      );
    }

    case 'djvu-to-pdf': {
      const dpi = options.dpi ?? 150;

      return (
        <div className="space-y-4">
          <div className="rounded-xl border border-border/70 bg-card p-4 space-y-3">
            <label className="text-xs font-semibold text-muted-foreground uppercase tracking-wider block">
              {isZh ? 'إعدادات تحويل DJVU إلى PDF' : 'DJVU to PDF Settings'}
            </label>
            <div className="space-y-1.5">
              <label className="text-xs text-muted-foreground">{isZh ? 'الدقة' : 'DPI'}</label>
              <select
                value={dpi}
                onChange={(e) => onChange('dpi', parseInt(e.target.value) || 150)}
                className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-border bg-background"
              >
                <option value={150}>{isZh ? '150 DPI متوازن' : '150 DPI (Balanced)'}</option>
                <option value={300}>{isZh ? '300 DPI حاد' : '300 DPI (Sharp)'}</option>
              </select>
            </div>
          </div>
        </div>
      );
    }

    case 'psd-to-pdf': {
      const margin = options.margin ?? 36;
      const centerImage = options.centerImage ?? true;
      const scaleToFit = options.scaleToFit ?? true;

      return (
        <div className="space-y-4">
          <div className="rounded-xl border border-border/70 bg-card p-4 space-y-3">
            <label className="text-xs font-semibold text-muted-foreground uppercase tracking-wider block">
              {isZh ? 'إعدادات تحويل PSD إلى PDF' : 'PSD to PDF Settings'}
            </label>
            <div className="space-y-1.5">
              <div className="flex justify-between text-xs">
                <span>{isZh ? 'الهامش' : 'Margin'}</span>
                <span className="font-semibold text-primary">{margin} pt</span>
              </div>
              <input
                type="range"
                min="0"
                max="72"
                value={margin}
                onChange={(e) => onChange('margin', parseInt(e.target.value) || 0)}
                className="w-full accent-primary"
              />
            </div>
            <div className="space-y-2 pt-2 text-xs">
              <label className="flex items-center justify-between cursor-pointer">
                <span>{isZh ? 'توسيط الصورة' : 'Center Image'}</span>
                <input
                  type="checkbox"
                  checked={centerImage}
                  onChange={(e) => onChange('centerImage', e.target.checked)}
                  className="w-4 h-4 rounded text-primary"
                />
              </label>
              <label className="flex items-center justify-between cursor-pointer">
                <span>{isZh ? 'ملاءمة الحجم' : 'Scale to Fit'}</span>
                <input
                  type="checkbox"
                  checked={scaleToFit}
                  onChange={(e) => onChange('scaleToFit', e.target.checked)}
                  className="w-4 h-4 rounded text-primary"
                />
              </label>
            </div>
          </div>
        </div>
      );
    }

    default:
      return null;
  }
}
