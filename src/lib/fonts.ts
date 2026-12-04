import localFont from 'next/font/local';

// This font is bundled with the existing PDF engine. Building and opening
// the workspace no longer depend on a request to a remote font service.
const arabic = localFont({
  src: '../../public/fonts/NotoSansArabic-Regular.ttf',
  display: 'swap',
  variable: '--font-pdf-arabic',
  preload: false,
  fallback: ['system-ui', 'sans-serif'],
  adjustFontFallback: false,
});

export const fontVariables = arabic.variable;
