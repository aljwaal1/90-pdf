/**
 * 3D Wax-Seal & Certificate Cryptor Processor
 * Adds a decorative seal and, when a PKCS#12 certificate is supplied,
 * a real detached approval signature using the existing signing engine.
 */

import type {
  ProcessInput,
  ProcessOutput,
  ProgressCallback,
} from '@/types/pdf';
import { PDFErrorCode } from '@/types/pdf';
import { BasePDFProcessor } from '../processor';
import { loadPdfLib } from '../loader';

export interface CertCryptorOptions {
  waxColor: 'gold' | 'red' | 'bronze';
  sealPage?: number; // 0-indexed page number
  sealX?: number;
  sealY?: number;
  pfxPassword?: string;
  encryptWithCert?: boolean;
}

export class CertCryptorProcessor extends BasePDFProcessor {
  async process(
    input: ProcessInput,
    onProgress?: ProgressCallback
  ): Promise<ProcessOutput> {
    this.reset();
    this.onProgress = onProgress;

    const { files, options } = input;
    const cryptorOptions: CertCryptorOptions = {
      waxColor: 'gold',
      sealPage: 0,
      sealX: 100,
      sealY: 100,
      encryptWithCert: false,
      ...(options as Partial<CertCryptorOptions>),
    };

    // We can have 1 PDF file, and optionally 1 PFX cert file (as files[1])
    if (files.length < 1 || files.length > 2) {
      return this.createErrorOutput(
        PDFErrorCode.INVALID_OPTIONS,
        'Provide one PDF and optionally one PKCS#12 certificate.'
      );
    }

    if (cryptorOptions.encryptWithCert) {
      return this.createErrorOutput(PDFErrorCode.INVALID_OPTIONS,
        'Certificate encryption is not supported. For password encryption use Protect PDF.');
    }

    const pdfFile = files[0];
    const certFile = files.length > 1 ? files[1] : null;
    if (certFile && certFile.size > 4 * 1024 * 1024) {
      return this.createErrorOutput(PDFErrorCode.INVALID_OPTIONS, 'The certificate file exceeds 4 MB.');
    }

    try {
      this.updateProgress(10, 'Loading cryptographic & PDF engines...');
      const pdfLib = await loadPdfLib();

      this.updateProgress(25, 'Loading target PDF bytes...');
      const arrayBuffer = await pdfFile.arrayBuffer();
      const pdfDoc = await pdfLib.PDFDocument.load(arrayBuffer);
      const totalPages = pdfDoc.getPageCount();

      const pageIdx = cryptorOptions.sealPage ?? 0;
      if (!Number.isInteger(pageIdx) || pageIdx < 0 || pageIdx >= totalPages) {
        return this.createErrorOutput(PDFErrorCode.INVALID_PAGE_RANGE, 'Select an existing page.');
      }
      const page = pdfDoc.getPage(pageIdx);
      this.updateProgress(45, 'Drawing the decorative wax seal...');
      const crop = page.getCropBox();
      const radius = Math.min(35, crop.width * .14, crop.height * .14);
      const sealX = crop.x + Math.min(crop.width - radius * 1.3, Math.max(radius * 1.3, cryptorOptions.sealX ?? 100));
      const sealY = crop.y + Math.min(crop.height - radius * 1.3, Math.max(radius * 1.3, cryptorOptions.sealY ?? 100));

      // Color scheme based on selection
      let baseColor = pdfLib.rgb(0.85, 0.65, 0.15); // Gold
      let shadowColor = pdfLib.rgb(0.55, 0.4, 0.05);
      let highlightColor = pdfLib.rgb(1.0, 0.85, 0.4);

      if (cryptorOptions.waxColor === 'red') {
        baseColor = pdfLib.rgb(0.7, 0.1, 0.1); // Crimson
        shadowColor = pdfLib.rgb(0.4, 0.02, 0.02);
        highlightColor = pdfLib.rgb(0.9, 0.3, 0.3);
      } else if (cryptorOptions.waxColor === 'bronze') {
        baseColor = pdfLib.rgb(0.6, 0.4, 0.2); // Bronze
        shadowColor = pdfLib.rgb(0.35, 0.2, 0.08);
        highlightColor = pdfLib.rgb(0.8, 0.6, 0.4);
      }

      // Draw irregular overlapping outer wax blobs (simulating organic molten wax)
      const blobCount = 8;
      for (let i = 0; i < blobCount; i++) {
        const angle = (i * 2 * Math.PI) / blobCount;
        // Add random size variation
        const offsetR = radius * (1.0 + Math.sin(i * 3.5) * 0.08);
        const bx = sealX + Math.cos(angle) * (radius * 0.15);
        const by = sealY + Math.sin(angle) * (radius * 0.15);

        // Blob base
        page.drawCircle({
          x: bx,
          y: by,
          size: offsetR,
          color: baseColor,
        });

        // 3D edge highlight (crescent)
        page.drawCircle({
          x: bx - 1.5,
          y: by + 1.5,
          size: offsetR - 1.5,
          color: highlightColor,
        });

        // Inside shading
        page.drawCircle({
          x: bx + 1.0,
          y: by - 1.0,
          size: offsetR - 2.5,
          color: shadowColor,
        });
      }

      // Draw the flat inner stamp plate
      page.drawCircle({
        x: sealX,
        y: sealY,
        size: radius * 0.75,
        color: baseColor,
      });

      // Shaded ring
      page.drawCircle({
        x: sealX + 1.5,
        y: sealY - 1.5,
        size: radius * 0.73,
        color: shadowColor,
      });
      page.drawCircle({
        x: sealX - 1.0,
        y: sealY + 1.0,
        size: radius * 0.71,
        color: highlightColor,
      });
      page.drawCircle({
        x: sealX,
        y: sealY,
        size: radius * 0.68,
        color: baseColor,
      });

      // Draw Central Stamp Symbol (e.g. Shield + Key / PDFCraft Logo)
      // We will draw a crest with lines
      // Draw a crown/crest in the center
      const iconSize = radius * 0.35;
      
      // Shield outlines
      page.drawRectangle({
        x: sealX - iconSize/2,
        y: sealY - iconSize/2,
        width: iconSize,
        height: iconSize * 0.9,
        borderColor: highlightColor,
        borderWidth: 1.5,
      });

      // Shield cross
      page.drawLine({
        start: { x: sealX, y: sealY - iconSize/2 },
        end: { x: sealX, y: sealY + iconSize/2 },
        color: highlightColor,
        thickness: 1.0,
      });
      page.drawLine({
        start: { x: sealX - iconSize/2, y: sealY },
        end: { x: sealX + iconSize/2, y: sealY },
        color: highlightColor,
        thickness: 1.0,
      });

      // Shield shadow line
      page.drawRectangle({
        x: sealX - iconSize/2 + 1,
        y: sealY - iconSize/2 - 1,
        width: iconSize,
        height: iconSize * 0.9,
        borderColor: shadowColor,
        borderWidth: 1.0,
      });

      if (this.checkCancelled()) {
        return this.createErrorOutput(PDFErrorCode.PROCESSING_CANCELLED, 'Processing was cancelled.');
      }
      this.updateProgress(65, 'Saving the visual seal...');
      let outputBytes = await pdfDoc.save();
      if (certFile) {
        const { parsePfxFile, signPdf } = await import('./digital-sign');
        const certificate = parsePfxFile(await certFile.arrayBuffer(), cryptorOptions.pfxPassword ?? '');
        this.updateProgress(80, 'Signing the sealed document with your certificate...');
        outputBytes = await signPdf(outputBytes, certificate, {
          signatureInfo: { reason: 'Signed with the supplied certificate' },
        });
        if (this.checkCancelled()) {
          return this.createErrorOutput(PDFErrorCode.PROCESSING_CANCELLED, 'Processing was cancelled.');
        }
      }
      const outputBlob = new Blob([new Uint8Array(outputBytes)], { type: 'application/pdf' });
      const outputFilename = pdfFile.name.replace(/\.pdf$/i, '') + (certFile ? '_signed.pdf' : '_sealed.pdf');
      this.updateProgress(100, certFile ? 'Digital signature and seal applied.' : 'Decorative seal applied.');
      return this.createSuccessOutput(outputBlob, outputFilename, {
        signedPage: certFile ? pageIdx + 1 : undefined,
        sealPage: pageIdx + 1,
        signed: Boolean(certFile),
        certified: false, // An approval signature is not DocMDP certification.
        encrypted: false,
      });

    } catch (error) {
      return this.createErrorOutput(
        PDFErrorCode.PROCESSING_FAILED,
        'Failed to apply certificate cryptor and wax seal.',
        error instanceof Error ? error.message : 'Unknown error'
      );
    }
  }

  protected getAcceptedTypes(): string[] {
    return ['application/pdf'];
  }
}

export function createCertCryptorProcessor(): CertCryptorProcessor {
  return new CertCryptorProcessor();
}

export async function encryptAndSignCert(
  file: File,
  options?: Partial<CertCryptorOptions>,
  onProgress?: ProgressCallback
): Promise<ProcessOutput> {
  const processor = createCertCryptorProcessor();
  return processor.process(
    {
      files: [file],
      options: options || {},
    },
    onProgress
  );
}
