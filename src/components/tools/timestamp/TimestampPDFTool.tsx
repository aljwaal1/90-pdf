'use client';

import React from 'react';
import { useLocale } from 'next-intl';
import { Clock3 } from 'lucide-react';
import { Card } from '@/components/ui/Card';

export interface TimestampPDFToolProps {
  className?: string;
}

export function TimestampPDFTool({ className = '' }: TimestampPDFToolProps) {
  const ar = useLocale() === 'ar';
  return (
    <Card variant="outlined" size="lg" className={className}>
      <div className="flex items-start gap-3">
        <Clock3 aria-hidden="true" className="mt-1 h-5 w-5 shrink-0" />
        <div className="space-y-2">
          <h2 className="font-semibold">
            {ar ? 'ختم الوقت الموثوق غير متاح في هذا الإصدار' : 'Trusted timestamping is unavailable in this version'}
          </h2>
          <p className="text-sm text-[hsl(var(--color-muted-foreground))]">
            {ar
              ? 'يتطلب معيار RFC 3161 رمزًا من جهة ختم وقت موثوقة. استخدم خدمة موثوقة مستقلة إذا احتجت هذا الإثبات. لا تُرسل هذه الأداة ملفات أو بصمات.'
              : 'RFC 3161 requires a token from a trusted timestamp authority. Use a separate trusted timestamping service if you need that proof. This tool sends no files or hashes.'}
          </p>
        </div>
      </div>
    </Card>
  );
}

export default TimestampPDFTool;
