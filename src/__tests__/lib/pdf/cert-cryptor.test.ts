import { describe, expect, it } from 'vitest';
import { CertCryptorProcessor, createCertCryptorProcessor } from '@/lib/pdf/processors/cert-cryptor';
import { PDFErrorCode } from '@/types/pdf';

describe('CertCryptorProcessor', () => {
  it('creates a fresh processor', () => {
    expect(createCertCryptorProcessor()).toBeInstanceOf(CertCryptorProcessor);
  });

  it('does not report signature or certification with no files', async () => {
    const result = await createCertCryptorProcessor().process({ files: [], options: {} });
    expect(result.success).toBe(false);
    expect(result.error?.code).toBe(PDFErrorCode.INVALID_OPTIONS);
  });
});

// Real unsigned sealing, authentic PKCS#12 signing and tamper detection are
// tested against reopened outputs in engine-output-integrity.test.ts.
