'use client';

import React from 'react';
import {
  Scissors,
  Split,
  Layers,
  Grid,
  BookOpen,
  Image,
  CreditCard,
  Columns,
  BookMarked,
  Maximize2,
  FileSpreadsheet,
  Bookmark as BookmarkIcon,
  ListOrdered,
  FileText,
  Palette,
  Info,
} from 'lucide-react';

interface OrganizeToolOptionsProps {
  toolId: string;
  options: Record<string, any>;
  onChange: (key: string, value: any) => void;
  totalPages?: number;
  locale?: string;
}

export function OrganizeToolOptions({
  toolId,
  options,
  onChange,
  totalPages = 1,
  locale = 'en',
}: OrganizeToolOptionsProps) {
  const validLocale = (locale as string) || 'en';
  const isZh = validLocale.toLowerCase().startsWith('zh');

  switch (toolId) {
    case 'split-pdf': {
      const splitMode = options.splitMode || 'ranges';
      const rangeInput = options.rangeInput || '';
      const splitCount = options.splitCount || 2;
      const evenOddMode = options.evenOddMode || 'both';

      return (
        <div className="space-y-4">
          <div className="rounded-xl border border-border/70 bg-card p-4 space-y-3">
            <label className="text-xs font-semibold text-muted-foreground uppercase tracking-wider block">
              {isZh ? 'طريقة التقسيم' : 'Split Mode'}
            </label>
            <div className="grid grid-cols-2 gap-2">
              {[
                { id: 'ranges', label: isZh ? 'نطاقات مخصصة' : 'Custom Ranges', desc: isZh ? 'مثل 1-3، 5-8' : 'e.g. 1-3, 5-8' },
                { id: 'everyN', label: isZh ? 'كل عدد محدد من الصفحات' : 'Every N Pages', desc: isZh ? 'أجزاء متساوية' : 'Even split' },
                { id: 'all', label: isZh ? 'صفحات منفردة' : 'All Single Pages', desc: isZh ? 'كل صفحة في ملف' : 'Each page separate' },
                { id: 'evenOdd', label: isZh ? 'فردية / زوجية' : 'Even / Odd', desc: isZh ? 'فردية / زوجية' : 'Odd / Even' },
              ].map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => onChange('splitMode', m.id)}
                  className={`flex flex-col items-start p-2.5 rounded-lg border text-left text-xs transition-colors ${
                    splitMode === m.id
                      ? 'border-primary bg-primary/10 text-primary font-medium'
                      : 'border-border/60 hover:bg-muted/50 text-foreground'
                  }`}
                >
                  <span className="font-semibold">{m.label}</span>
                  <span className="text-[10px] text-muted-foreground">{m.desc}</span>
                </button>
              ))}
            </div>

            {splitMode === 'ranges' && (
              <div className="space-y-1.5 pt-2">
                <label className="text-xs font-medium text-foreground">
                  {isZh ? 'تحديد نطاق الصفحات' : 'Page Range Expression'}
                </label>
                <input
                  type="text"
                  value={rangeInput}
                  onChange={(e) => onChange('rangeInput', e.target.value)}
                  placeholder={isZh ? 'مثل 1-3، 5، 7-10' : 'e.g. 1-3, 5, 7-10'}
                  className="w-full px-3 py-2 text-xs rounded-lg border border-border bg-background focus:outline-none focus:ring-2 focus:ring-primary/40"
                />
                <p className="text-[11px] text-muted-foreground">
                  {isZh ? `عدد الصفحات ${totalPages}. افصل النطاقات بفواصل.` : `Total ${totalPages} pages. Separate with commas`}
                </p>
              </div>
            )}

            {splitMode === 'everyN' && (
              <div className="space-y-1.5 pt-2">
                <div className="flex justify-between text-xs">
                  <span className="font-medium text-foreground">{isZh ? 'عدد الصفحات في الجزء' : 'Pages Per Chunk'}</span>
                  <span className="font-semibold text-primary">{splitCount} {isZh ? 'صفحات' : 'pages'}</span>
                </div>
                <input
                  type="range"
                  min="1"
                  max={Math.max(10, totalPages)}
                  value={splitCount}
                  onChange={(e) => onChange('splitCount', parseInt(e.target.value) || 1)}
                  className="w-full accent-primary"
                />
              </div>
            )}

            {splitMode === 'evenOdd' && (
              <div className="space-y-1.5 pt-2">
                <label className="text-xs font-medium text-foreground">{isZh ? 'الصفحات المخرجة' : 'Output Target'}</label>
                <div className="grid grid-cols-3 gap-2">
                  {[
                    { id: 'both', label: isZh ? 'كلاهما' : 'Both' },
                    { id: 'odd', label: isZh ? 'فردية فقط' : 'Odd Only' },
                    { id: 'even', label: isZh ? 'زوجية فقط' : 'Even Only' },
                  ].map((o) => (
                    <button
                      key={o.id}
                      type="button"
                      onClick={() => onChange('evenOddMode', o.id)}
                      className={`py-1.5 px-2 text-xs rounded-lg border text-center ${
                        evenOddMode === o.id
                          ? 'border-primary bg-primary/10 text-primary font-medium'
                          : 'border-border/60 hover:bg-muted/50'
                      }`}
                    >
                      {o.label}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      );
    }

    case 'divide-pages': {
      const splitDirection = options.splitDirection || 'vertical';
      const splitRatio = options.splitRatio ?? 0.5;

      return (
        <div className="space-y-4">
          <div className="rounded-xl border border-border/70 bg-card p-4 space-y-3">
            <label className="text-xs font-semibold text-muted-foreground uppercase tracking-wider block">
              {isZh ? 'اتجاه التقسيم ونسبته' : 'Divide Direction & Ratio'}
            </label>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => onChange('splitDirection', 'vertical')}
                className={`py-2 px-3 text-xs rounded-lg border text-center font-medium ${
                  splitDirection === 'vertical'
                    ? 'border-primary bg-primary/10 text-primary'
                    : 'border-border/60 hover:bg-muted/50'
                }`}
              >
                {isZh ? 'عمودي (يسار / يمين)' : 'Vertical (Left / Right)'}
              </button>
              <button
                type="button"
                onClick={() => onChange('splitDirection', 'horizontal')}
                className={`py-2 px-3 text-xs rounded-lg border text-center font-medium ${
                  splitDirection === 'horizontal'
                    ? 'border-primary bg-primary/10 text-primary'
                    : 'border-border/60 hover:bg-muted/50'
                }`}
              >
                {isZh ? 'أفقي (أعلى / أسفل)' : 'Horizontal (Top / Bottom)'}
              </button>
            </div>
            <div className="space-y-1.5 pt-2">
              <div className="flex justify-between text-xs">
                <span>{isZh ? 'نسبة التقسيم' : 'Split Ratio'}</span>
                <span className="font-semibold text-primary">{Math.round(splitRatio * 100)}%</span>
              </div>
              <input
                type="range"
                min="0.1"
                max="0.9"
                step="0.05"
                value={splitRatio}
                onChange={(e) => onChange('splitRatio', parseFloat(e.target.value))}
                className="w-full accent-primary"
              />
            </div>
          </div>
        </div>
      );
    }

    case 'combine-single-page': {
      const direction = options.direction || 'vertical';
      const spacing = options.spacing ?? 10;
      const backgroundColor = options.backgroundColor || '#ffffff';

      return (
        <div className="space-y-4">
          <div className="rounded-xl border border-border/70 bg-card p-4 space-y-3">
            <label className="text-xs font-semibold text-muted-foreground uppercase tracking-wider block">
              {isZh ? 'اتجاه الدمج' : 'Combine Direction'}
            </label>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => onChange('direction', 'vertical')}
                className={`py-2 px-3 text-xs rounded-lg border text-center font-medium ${
                  direction === 'vertical'
                    ? 'border-primary bg-primary/10 text-primary'
                    : 'border-border/60 hover:bg-muted/50'
                }`}
              >
                {isZh ? 'كدس عمودي' : 'Vertical Stack'}
              </button>
              <button
                type="button"
                onClick={() => onChange('direction', 'horizontal')}
                className={`py-2 px-3 text-xs rounded-lg border text-center font-medium ${
                  direction === 'horizontal'
                    ? 'border-primary bg-primary/10 text-primary'
                    : 'border-border/60 hover:bg-muted/50'
                }`}
              >
                {isZh ? 'شريط أفقي' : 'Horizontal Strip'}
              </button>
            </div>
            <div className="space-y-1.5 pt-2">
              <div className="flex justify-between text-xs">
                <span>{isZh ? 'فواصل الصفحات' : 'Page Spacing'}</span>
                <span className="font-semibold text-primary">{spacing} pt</span>
              </div>
              <input
                type="range"
                min="0"
                max="50"
                value={spacing}
                onChange={(e) => onChange('spacing', parseInt(e.target.value) || 0)}
                className="w-full accent-primary"
              />
            </div>
            <div className="flex items-center justify-between pt-2 text-xs">
              <span>{isZh ? 'لون الخلفية' : 'Background Color'}</span>
              <div className="flex items-center gap-2">
                <input
                  type="color"
                  value={backgroundColor}
                  onChange={(e) => onChange('backgroundColor', e.target.value)}
                  className="w-7 h-7 rounded border border-border cursor-pointer p-0.5"
                />
                <span className="font-mono text-muted-foreground">{backgroundColor}</span>
              </div>
            </div>
          </div>
        </div>
      );
    }

    case 'grid-combine': {
      const rows = options.rows ?? 2;
      const cols = options.cols ?? 2;
      const margin = options.margin ?? 20;
      const spacing = options.spacing ?? 10;

      return (
        <div className="space-y-4">
          <div className="rounded-xl border border-border/70 bg-card p-4 space-y-3">
            <label className="text-xs font-semibold text-muted-foreground uppercase tracking-wider block">
              {isZh ? 'أبعاد الشبكة' : 'Grid Dimensions'}
            </label>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-xs text-muted-foreground block mb-1">{isZh ? 'صفوف' : 'Rows'}</label>
                <input
                  type="number"
                  min="1"
                  max="10"
                  value={rows}
                  onChange={(e) => onChange('rows', parseInt(e.target.value) || 1)}
                  className="w-full px-3 py-1.5 text-xs rounded-lg border border-border bg-background"
                />
              </div>
              <div>
                <label className="text-xs text-muted-foreground block mb-1">{isZh ? 'أعمدة' : 'Cols'}</label>
                <input
                  type="number"
                  min="1"
                  max="10"
                  value={cols}
                  onChange={(e) => onChange('cols', parseInt(e.target.value) || 1)}
                  className="w-full px-3 py-1.5 text-xs rounded-lg border border-border bg-background"
                />
              </div>
            </div>
            <div className="space-y-1.5 pt-2">
              <div className="flex justify-between text-xs">
                <span>{isZh ? 'هامش الصفحة' : 'Page Margin'}</span>
                <span className="font-semibold text-primary">{margin} pt</span>
              </div>
              <input
                type="range"
                min="0"
                max="100"
                value={margin}
                onChange={(e) => onChange('margin', parseInt(e.target.value) || 0)}
                className="w-full accent-primary"
              />
            </div>
            <div className="space-y-1.5 pt-2">
              <div className="flex justify-between text-xs">
                <span>{isZh ? 'تباعد الشبكة' : 'Grid Spacing'}</span>
                <span className="font-semibold text-primary">{spacing} pt</span>
              </div>
              <input
                type="range"
                min="0"
                max="50"
                value={spacing}
                onChange={(e) => onChange('spacing', parseInt(e.target.value) || 0)}
                className="w-full accent-primary"
              />
            </div>
          </div>
        </div>
      );
    }

    case 'pdf-booklet': {
      const gridMode = options.gridMode || '1x2';
      const paperSize = options.paperSize || 'a4';
      const orientation = options.orientation || 'landscape';
      const rotation = options.rotation || 'none';
      const padding = options.padding ?? 20;

      return (
        <div className="space-y-4">
          <div className="rounded-xl border border-border/70 bg-card p-4 space-y-3">
            <label className="text-xs font-semibold text-muted-foreground uppercase tracking-wider block">
              {isZh ? 'تخطيط الكتيب' : 'Booklet Layout'}
            </label>
            <div className="space-y-2">
              <label className="text-xs text-muted-foreground block">{isZh ? 'نمط الشبكة' : 'Grid Mode'}</label>
              <div className="grid grid-cols-2 gap-2">
                {[
                  { id: '1x2', label: isZh ? '1×2 طيّ وسطي' : '1x2 Saddle Stitch' },
                  { id: '2x2', label: isZh ? '2×2 كتيب صغير' : '2x2 Mini Folio' },
                ].map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => onChange('gridMode', m.id)}
                    className={`py-2 px-2 text-xs rounded-lg border text-center ${
                      gridMode === m.id
                        ? 'border-primary bg-primary/10 text-primary font-medium'
                        : 'border-border/60 hover:bg-muted/50'
                    }`}
                  >
                    {m.label}
                  </button>
                ))}
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3 pt-2">
              <div>
                <label className="text-xs text-muted-foreground block mb-1">{isZh ? 'حجم الورق' : 'Paper Size'}</label>
                <select
                  value={paperSize}
                  onChange={(e) => onChange('paperSize', e.target.value)}
                  className="w-full px-2 py-1.5 text-xs rounded-lg border border-border bg-background"
                >
                  <option value="a4">A4 (210×297mm)</option>
                  <option value="letter">US Letter</option>
                  <option value="a3">A3</option>
                </select>
              </div>
              <div>
                <label className="text-xs text-muted-foreground block mb-1">{isZh ? 'الاتجاه' : 'Orientation'}</label>
                <select
                  value={orientation}
                  onChange={(e) => onChange('orientation', e.target.value)}
                  className="w-full px-2 py-1.5 text-xs rounded-lg border border-border bg-background"
                >
                  <option value="landscape">{isZh ? 'أفقي' : 'Landscape'}</option>
                  <option value="portrait">{isZh ? 'عمودي' : 'Portrait'}</option>
                </select>
              </div>
            </div>
            <div className="space-y-1.5 pt-2">
              <div className="flex justify-between text-xs">
                <span>{isZh ? 'هامش التجليد' : 'Gutter Padding'}</span>
                <span className="font-semibold text-primary">{padding} pt</span>
              </div>
              <input
                type="range"
                min="0"
                max="60"
                value={padding}
                onChange={(e) => onChange('padding', parseInt(e.target.value) || 0)}
                className="w-full accent-primary"
              />
            </div>
          </div>
        </div>
      );
    }

    case 'photo-tiling-prepress': {
      const photoSpec = options.photoSpec || '1-inch';
      const paperSize = options.paperSize || '6-inch';
      const gapPt = options.gapPt ?? 8;

      return (
        <div className="space-y-4">
          <div className="rounded-xl border border-border/70 bg-card p-4 space-y-3">
            <label className="text-xs font-semibold text-muted-foreground uppercase tracking-wider block">
              {isZh ? 'توزيع الصور للطباعة' : 'Photo Prepress Tiling'}
            </label>
            <div className="space-y-2">
              <label className="text-xs text-muted-foreground">{isZh ? 'مواصفات الصورة' : 'Photo Spec'}</label>
              <select
                value={photoSpec}
                onChange={(e) => onChange('photoSpec', e.target.value)}
                className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-border bg-background"
              >
                <option value="1-inch">{isZh ? 'بوصة واحدة (25×35 مم)' : '1 Inch (25×35mm)'}</option>
                <option value="2-inch">{isZh ? 'بوصتان (35×49 مم)' : '2 Inch (35×49mm)'}</option>
                <option value="passport">{isZh ? 'جواز سفر (33×48 مم)' : 'Passport (33×48mm)'}</option>
              </select>
            </div>
            <div className="space-y-2">
              <label className="text-xs text-muted-foreground">{isZh ? 'ورق الصور' : 'Photo Paper'}</label>
              <select
                value={paperSize}
                onChange={(e) => onChange('paperSize', e.target.value)}
                className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-border bg-background"
              >
                <option value="6-inch">{isZh ? 'ورق 6 بوصات' : '6 Inch Paper'}</option>
                <option value="a4">{isZh ? 'ورق صور A4' : 'A4 Photo Paper'}</option>
              </select>
            </div>
            <div className="space-y-1.5 pt-2">
              <div className="flex justify-between text-xs">
                <span>{isZh ? 'فاصل القص' : 'Cutting Gap'}</span>
                <span className="font-semibold text-primary">{gapPt} pt</span>
              </div>
              <input
                type="range"
                min="2"
                max="24"
                value={gapPt}
                onChange={(e) => onChange('gapPt', parseInt(e.target.value) || 8)}
                className="w-full accent-primary"
              />
            </div>
          </div>
        </div>
      );
    }

    case 'pdf-lossless-slicer': {
      const pageNumber = options.pageNumber || 1;
      const sliceX = options.sliceX ?? 0.1;
      const sliceY = options.sliceY ?? 0.1;
      const sliceWidth = options.sliceWidth ?? 0.8;
      const sliceHeight = options.sliceHeight ?? 0.8;

      return (
        <div className="space-y-4">
          <div className="rounded-xl border border-border/70 bg-card p-4 space-y-3">
            <label className="text-xs font-semibold text-muted-foreground uppercase tracking-wider block">
              {isZh ? 'منطقة التقسيم دون فقد' : 'Lossless Slicer Area'}
            </label>
            <div className="grid grid-cols-2 gap-3 text-xs">
              <div>
                <label className="text-muted-foreground block mb-1">{isZh ? 'موضع X' : 'Slice X'}</label>
                <input
                  type="number"
                  step="0.05"
                  min="0"
                  max="0.9"
                  value={sliceX}
                  onChange={(e) => onChange('sliceX', parseFloat(e.target.value) || 0)}
                  className="w-full px-2.5 py-1.5 rounded-lg border border-border bg-background"
                />
              </div>
              <div>
                <label className="text-muted-foreground block mb-1">{isZh ? 'موضع Y' : 'Slice Y'}</label>
                <input
                  type="number"
                  step="0.05"
                  min="0"
                  max="0.9"
                  value={sliceY}
                  onChange={(e) => onChange('sliceY', parseFloat(e.target.value) || 0)}
                  className="w-full px-2.5 py-1.5 rounded-lg border border-border bg-background"
                />
              </div>
              <div>
                <label className="text-muted-foreground block mb-1">{isZh ? 'عرض الجزء' : 'Slice Width'}</label>
                <input
                  type="number"
                  step="0.05"
                  min="0.1"
                  max="1"
                  value={sliceWidth}
                  onChange={(e) => onChange('sliceWidth', parseFloat(e.target.value) || 0.8)}
                  className="w-full px-2.5 py-1.5 rounded-lg border border-border bg-background"
                />
              </div>
              <div>
                <label className="text-muted-foreground block mb-1">{isZh ? 'ارتفاع الجزء' : 'Slice Height'}</label>
                <input
                  type="number"
                  step="0.05"
                  min="0.1"
                  max="1"
                  value={sliceHeight}
                  onChange={(e) => onChange('sliceHeight', parseFloat(e.target.value) || 0.8)}
                  className="w-full px-2.5 py-1.5 rounded-lg border border-border bg-background"
                />
              </div>
            </div>
          </div>
        </div>
      );
    }

    case 'passport-id-composer': {
      const watermark = options.watermark || (isZh ? 'للاستخدام الرسمي فقط' : 'For Official Use Only');
      const layout = options.layout || 'single-page';

      return (
        <div className="space-y-4">
          <div className="rounded-xl border border-border/70 bg-card p-4 space-y-3">
            <label className="text-xs font-semibold text-muted-foreground uppercase tracking-wider block">
              {isZh ? 'خيارات تجميع الهوية' : 'ID Composer Options'}
            </label>
            <div className="space-y-1.5">
              <label className="text-xs text-foreground font-medium">{isZh ? 'نص العلامة المائية' : 'Watermark Text'}</label>
              <input
                type="text"
                value={watermark}
                onChange={(e) => onChange('watermark', e.target.value)}
                placeholder={isZh ? 'مثل: نسخة فقط' : 'e.g. FOR COPY ONLY'}
                className="w-full px-3 py-2 text-xs rounded-lg border border-border bg-background"
              />
            </div>
            <div className="space-y-1.5 pt-1">
              <label className="text-xs text-muted-foreground">{isZh ? 'نمط التخطيط' : 'Layout Mode'}</label>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => onChange('layout', 'single-page')}
                  className={`py-1.5 px-2 text-xs rounded-lg border text-center ${
                    layout === 'single-page'
                      ? 'border-primary bg-primary/10 text-primary font-medium'
                      : 'border-border/60 hover:bg-muted/50'
                  }`}
                >
                  {isZh ? 'وجه وظهر (صفحة واحدة)' : 'Front & Back (1 Page)'}
                </button>
                <button
                  type="button"
                  onClick={() => onChange('layout', 'two-cards')}
                  className={`py-1.5 px-2 text-xs rounded-lg border text-center ${
                    layout === 'two-cards'
                      ? 'border-primary bg-primary/10 text-primary font-medium'
                      : 'border-border/60 hover:bg-muted/50'
                  }`}
                >
                  {isZh ? 'شبكة بطاقات متعددة' : 'Multi-Cards Grid'}
                </button>
              </div>
            </div>
          </div>
        </div>
      );
    }

    case 'pdf-two-column-reflower': {
      const middleGapRatio = options.middleGapRatio ?? 0.5;
      const horizontalReading = options.horizontalReading ?? false;

      return (
        <div className="space-y-4">
          <div className="rounded-xl border border-border/70 bg-card p-4 space-y-3">
            <label className="text-xs font-semibold text-muted-foreground uppercase tracking-wider block">
              {isZh ? 'إعادة توزيع العمودين' : 'Two-Column Reflow'}
            </label>
            <div className="space-y-1.5">
              <div className="flex justify-between text-xs">
                <span>{isZh ? 'نسبة الفاصل الأوسط' : 'Middle Gap Ratio'}</span>
                <span className="font-semibold text-primary">{Math.round(middleGapRatio * 100)}%</span>
              </div>
              <input
                type="range"
                min="0.2"
                max="0.8"
                step="0.05"
                value={middleGapRatio}
                onChange={(e) => onChange('middleGapRatio', parseFloat(e.target.value))}
                className="w-full accent-primary"
              />
            </div>
            <div className="pt-2 flex items-center justify-between text-xs">
              <span>{isZh ? 'اتجاه القراءة الأفقي' : 'Horizontal Reading Flow'}</span>
              <input
                type="checkbox"
                checked={horizontalReading}
                onChange={(e) => onChange('horizontalReading', e.target.checked)}
                className="w-4 h-4 rounded text-primary focus:ring-primary"
              />
            </div>
          </div>
        </div>
      );
    }

    case 'pdf-spine-bookbinder': {
      const pageCount = options.pageCount ?? totalPages;
      const paperGsm = options.paperGsm ?? 80;
      const bookTitle = options.bookTitle || 'PDFCraft Book';

      // Spine thickness approximate calculation (mm)
      const spineThicknessMm = ((pageCount / 2) * (paperGsm === 70 ? 0.09 : paperGsm === 80 ? 0.1 : paperGsm === 100 ? 0.12 : 0.15)).toFixed(1);

      return (
        <div className="space-y-4">
          <div className="rounded-xl border border-border/70 bg-card p-4 space-y-3">
            <label className="text-xs font-semibold text-muted-foreground uppercase tracking-wider block">
              {isZh ? 'تجليد كعب الكتاب' : 'Spine Bookbinder'}
            </label>
            <div className="p-3 rounded-lg bg-primary/10 border border-primary/20 flex justify-between items-center text-xs">
              <span className="font-medium text-primary">{isZh ? 'سمك الكعب التقديري' : 'Estimated Spine Width'}:</span>
              <span className="font-mono text-base font-bold text-primary">{spineThicknessMm} mm</span>
            </div>
            <div className="space-y-1.5">
              <label className="text-xs text-foreground font-medium">{isZh ? 'عنوان الكتاب' : 'Book Title'}</label>
              <input
                type="text"
                value={bookTitle}
                onChange={(e) => onChange('bookTitle', e.target.value)}
                className="w-full px-3 py-2 text-xs rounded-lg border border-border bg-background"
              />
            </div>
            <div className="grid grid-cols-2 gap-3 text-xs">
              <div>
                <label className="text-muted-foreground block mb-1">{isZh ? 'عدد الصفحات' : 'Page Count'}</label>
                <input
                  type="number"
                  min="4"
                  value={pageCount}
                  onChange={(e) => onChange('pageCount', parseInt(e.target.value) || 4)}
                  className="w-full px-2.5 py-1.5 rounded-lg border border-border bg-background"
                />
              </div>
              <div>
                <label className="text-muted-foreground block mb-1">{isZh ? 'وزن الورق غ/م²' : 'Paper GSM'}</label>
                <select
                  value={paperGsm}
                  onChange={(e) => onChange('paperGsm', parseInt(e.target.value) || 80)}
                  className="w-full px-2.5 py-1.5 rounded-lg border border-border bg-background"
                >
                  <option value={70}>{isZh ? '70 غ/م²' : '70 GSM Woodfree'}</option>
                  <option value={80}>{isZh ? '80 غ/م² قياسي' : '80 GSM Standard'}</option>
                  <option value={100}>{isZh ? '100 غ/م² سميك' : '100 GSM Heavyweight'}</option>
                  <option value={120}>{isZh ? '120 غ/م² مطلي' : '120 GSM Coated'}</option>
                </select>
              </div>
            </div>
          </div>
        </div>
      );
    }

    case 'pdf-page-resizer-uniform': {
      const targetSize = options.targetSize || 'A4';
      const scaleMode = options.scaleMode || 'fit';

      return (
        <div className="space-y-4">
          <div className="rounded-xl border border-border/70 bg-card p-4 space-y-3">
            <label className="text-xs font-semibold text-muted-foreground uppercase tracking-wider block">
              {isZh ? 'توحيد مقاس الصفحات' : 'Uniform Page Resizer'}
            </label>
            <div className="space-y-1.5">
              <label className="text-xs text-muted-foreground">{isZh ? 'الحجم المطلوب' : 'Target Size'}</label>
              <select
                value={targetSize}
                onChange={(e) => onChange('targetSize', e.target.value)}
                className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-border bg-background"
              >
                <option value="A4">A4 (210×297mm)</option>
                <option value="Letter">US Letter (8.5×11in)</option>
                <option value="A3">A3 (297×420mm)</option>
                <option value="A5">A5 (148×210mm)</option>
              </select>
            </div>
            <div className="space-y-1.5 pt-1">
              <label className="text-xs text-muted-foreground">{isZh ? 'أسلوب تغيير الحجم' : 'Scale Mode'}</label>
              <div className="grid grid-cols-3 gap-2">
                {[
                  { id: 'fit', label: isZh ? 'ملاءمة مع الحفاظ على النسبة' : 'Fit (Preserve)' },
                  { id: 'fill', label: isZh ? 'ملء' : 'Fill' },
                  { id: 'stretch', label: isZh ? 'تمديد' : 'Stretch' },
                ].map((s) => (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => onChange('scaleMode', s.id)}
                    className={`py-1.5 px-2 text-xs rounded-lg border text-center ${
                      scaleMode === s.id
                        ? 'border-primary bg-primary/10 text-primary font-medium'
                        : 'border-border/60 hover:bg-muted/50'
                    }`}
                  >
                    {s.label}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>
      );
    }

    case 'pdf-scratchpad-canvas': {
      const padPosition = options.padPosition || 'right';
      const padSize = options.padSize ?? 200;
      const gridType = options.gridType || 'grid';

      return (
        <div className="space-y-4">
          <div className="rounded-xl border border-border/70 bg-card p-4 space-y-3">
            <label className="text-xs font-semibold text-muted-foreground uppercase tracking-wider block">
              {isZh ? 'إضافة مساحة ملاحظات' : 'Scratchpad Extension'}
            </label>
            <div className="space-y-1.5">
              <label className="text-xs text-muted-foreground">{isZh ? 'الموضع' : 'Position'}</label>
              <div className="grid grid-cols-3 gap-2">
                {[
                  { id: 'right', label: isZh ? 'يمين' : 'Right' },
                  { id: 'left', label: isZh ? 'يسار' : 'Left' },
                  { id: 'bottom', label: isZh ? 'أسفل' : 'Bottom' },
                ].map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => onChange('padPosition', p.id)}
                    className={`py-1.5 px-2 text-xs rounded-lg border text-center ${
                      padPosition === p.id
                        ? 'border-primary bg-primary/10 text-primary font-medium'
                        : 'border-border/60 hover:bg-muted/50'
                    }`}
                  >
                    {p.label}
                  </button>
                ))}
              </div>
            </div>
            <div className="space-y-1.5 pt-2">
              <label className="text-xs text-muted-foreground">{isZh ? 'نمط الشبكة' : 'Grid Type'}</label>
              <div className="grid grid-cols-2 gap-2">
                {[
                  { id: 'grid', label: isZh ? 'شبكة مربّعة' : 'Square Grid' },
                  { id: 'dots', label: isZh ? 'شبكة نقطية' : 'Dot Matrix' },
                  { id: 'lines', label: isZh ? 'أسطر' : 'Ruled Lines' },
                  { id: 'blank', label: isZh ? 'فارغ' : 'Blank' },
                ].map((g) => (
                  <button
                    key={g.id}
                    type="button"
                    onClick={() => onChange('gridType', g.id)}
                    className={`py-1.5 px-2 text-xs rounded-lg border text-center ${
                      gridType === g.id
                        ? 'border-primary bg-primary/10 text-primary font-medium'
                        : 'border-border/60 hover:bg-muted/50'
                    }`}
                  >
                    {g.label}
                  </button>
                ))}
              </div>
            </div>
            <div className="space-y-1.5 pt-2">
              <div className="flex justify-between text-xs">
                <span>{isZh ? 'عرض المساحة (نقطة)' : 'Pad Width (pt)'}</span>
                <span className="font-semibold text-primary">{padSize} pt</span>
              </div>
              <input
                type="range"
                min="100"
                max="400"
                value={padSize}
                onChange={(e) => onChange('padSize', parseInt(e.target.value) || 200)}
                className="w-full accent-primary"
              />
            </div>
          </div>
        </div>
      );
    }

    case 'table-of-contents': {
      const title = options.title || (isZh ? 'جدول المحتويات' : 'Table of Contents');
      const fontSize = options.fontSize ?? 12;
      const fontFamily = options.fontFamily || 'helv';
      const addBookmark = options.addBookmark ?? true;

      return (
        <div className="space-y-4">
          <div className="rounded-xl border border-border/70 bg-card p-4 space-y-3">
            <label className="text-xs font-semibold text-muted-foreground uppercase tracking-wider block">
              {isZh ? 'جدول المحتويات' : 'Table of Contents'}
            </label>
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-foreground">{isZh ? 'عنوان الفهرس' : 'TOC Title'}</label>
              <input
                type="text"
                value={title}
                onChange={(e) => onChange('title', e.target.value)}
                className="w-full px-3 py-2 text-xs rounded-lg border border-border bg-background"
              />
            </div>
            <div className="grid grid-cols-2 gap-3 text-xs">
              <div>
                <label className="text-muted-foreground block mb-1">{isZh ? 'الخط' : 'Font'}</label>
                <select
                  value={fontFamily}
                  onChange={(e) => onChange('fontFamily', e.target.value)}
                  className="w-full px-2.5 py-1.5 rounded-lg border border-border bg-background"
                >
                  <option value="helv">{isZh ? 'Helvetica' : 'Helvetica / Sans-Serif'}</option>
                  <option value="times">{isZh ? 'Times New Roman' : 'Times New Roman / Serif'}</option>
                  <option value="courier">{isZh ? 'Courier' : 'Courier Monospace'}</option>
                </select>
              </div>
              <div>
                <label className="text-muted-foreground block mb-1">{isZh ? 'حجم الخط' : 'Font Size'}</label>
                <input
                  type="number"
                  min="9"
                  max="24"
                  value={fontSize}
                  onChange={(e) => onChange('fontSize', parseInt(e.target.value) || 12)}
                  className="w-full px-2.5 py-1.5 rounded-lg border border-border bg-background"
                />
              </div>
            </div>
            <div className="pt-2 flex items-center justify-between text-xs">
              <span>{isZh ? 'إنشاء إشارة مرجعية في PDF' : 'Generate PDF Outline Bookmark'}</span>
              <input
                type="checkbox"
                checked={addBookmark}
                onChange={(e) => onChange('addBookmark', e.target.checked)}
                className="w-4 h-4 rounded text-primary"
              />
            </div>
          </div>
        </div>
      );
    }

    case 'bookmark': {
      const title = options.title || '';
      const pageNumber = options.pageNumber ?? 1;
      const level = options.level ?? 1;

      return (
        <div className="space-y-4">
          <div className="rounded-xl border border-border/70 bg-card p-4 space-y-3">
            <label className="text-xs font-semibold text-muted-foreground uppercase tracking-wider block">
              {isZh ? 'إضافة إشارة مرجعية' : 'Add Bookmark'}
            </label>
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-foreground">{isZh ? 'عنوان الإشارة' : 'Bookmark Title'}</label>
              <input
                type="text"
                value={title}
                onChange={(e) => onChange('title', e.target.value)}
                placeholder={isZh ? 'مثل الفصل الأول' : 'e.g. Chapter 1'}
                className="w-full px-3 py-2 text-xs rounded-lg border border-border bg-background"
              />
            </div>
            <div className="grid grid-cols-2 gap-3 text-xs">
              <div>
                <label className="text-muted-foreground block mb-1">{isZh ? 'الصفحة المطلوبة' : 'Target Page'}</label>
                <input
                  type="number"
                  min="1"
                  max={totalPages}
                  value={pageNumber}
                  onChange={(e) => onChange('pageNumber', parseInt(e.target.value) || 1)}
                  className="w-full px-2.5 py-1.5 rounded-lg border border-border bg-background"
                />
              </div>
              <div>
                <label className="text-muted-foreground block mb-1">{isZh ? 'المستوى' : 'Level'}</label>
                <select
                  value={level}
                  onChange={(e) => onChange('level', parseInt(e.target.value) || 1)}
                  className="w-full px-2.5 py-1.5 rounded-lg border border-border bg-background"
                >
                  <option value={1}>{isZh ? 'المستوى 1' : 'Level 1'}</option>
                  <option value={2}>{isZh ? 'المستوى 2' : 'Level 2'}</option>
                  <option value={3}>{isZh ? 'المستوى 3' : 'Level 3'}</option>
                </select>
              </div>
            </div>
          </div>
        </div>
      );
    }

    case 'edit-metadata': {
      const title = options.title || '';
      const author = options.author || '';
      const subject = options.subject || '';
      const keywords = options.keywords || '';
      const creator = options.creator || 'PDFCraft';

      return (
        <div className="space-y-4">
          <div className="rounded-xl border border-border/70 bg-card p-4 space-y-3">
            <label className="text-xs font-semibold text-muted-foreground uppercase tracking-wider block">
              {isZh ? 'تحرير البيانات الوصفية لملف PDF' : 'Edit PDF Metadata'}
            </label>
            <div className="space-y-2 text-xs">
              <div>
                <label className="text-muted-foreground block mb-1">{isZh ? 'العنوان' : 'Title'}</label>
                <input
                  type="text"
                  value={title}
                  onChange={(e) => onChange('title', e.target.value)}
                  className="w-full px-3 py-1.5 rounded-lg border border-border bg-background"
                />
              </div>
              <div>
                <label className="text-muted-foreground block mb-1">{isZh ? 'المؤلف' : 'Author'}</label>
                <input
                  type="text"
                  value={author}
                  onChange={(e) => onChange('author', e.target.value)}
                  className="w-full px-3 py-1.5 rounded-lg border border-border bg-background"
                />
              </div>
              <div>
                <label className="text-muted-foreground block mb-1">{isZh ? 'الموضوع' : 'Subject'}</label>
                <input
                  type="text"
                  value={subject}
                  onChange={(e) => onChange('subject', e.target.value)}
                  className="w-full px-3 py-1.5 rounded-lg border border-border bg-background"
                />
              </div>
              <div>
                <label className="text-muted-foreground block mb-1">{isZh ? 'الكلمات المفتاحية' : 'Keywords'}</label>
                <input
                  type="text"
                  value={keywords}
                  onChange={(e) => onChange('keywords', e.target.value)}
                  className="w-full px-3 py-1.5 rounded-lg border border-border bg-background"
                />
              </div>
              <div>
                <label className="text-muted-foreground block mb-1">{isZh ? 'المنشئ' : 'Creator'}</label>
                <input
                  type="text"
                  value={creator}
                  onChange={(e) => onChange('creator', e.target.value)}
                  className="w-full px-3 py-1.5 rounded-lg border border-border bg-background"
                />
              </div>
            </div>
          </div>
        </div>
      );
    }

    default:
      return null;
  }
}
