/**
 * RFC 3161 requires a timestamp token from a trusted external authority.
 * Do not substitute the device clock or an app-generated certificate.
 */
import type { ProcessInput, ProcessOutput, ProgressCallback } from '@/types/pdf';
import { PDFErrorCode } from '@/types/pdf';
import { BasePDFProcessor } from '../processor';

export interface TimestampOptions {
  tsaServer?: string;
}

export class TimestampPDFProcessor extends BasePDFProcessor {
  async process(input: ProcessInput, _onProgress?: ProgressCallback): Promise<ProcessOutput> {
    this.reset();
    if (input.files.length !== 1) {
      return this.createErrorOutput(PDFErrorCode.INVALID_OPTIONS, 'Exactly 1 PDF file is required for timestamping.');
    }
    return this.createErrorOutput(PDFErrorCode.PROCESSING_FAILED,
      'Trusted RFC 3161 timestamping is unavailable in this version. No file was changed or sent.',
      'Use an independently trusted timestamping service if you require an RFC 3161 token.');
  }

  protected getAcceptedTypes(): string[] {
    return ['application/pdf'];
  }
}

export function createTimestampProcessor(): TimestampPDFProcessor {
  return new TimestampPDFProcessor();
}

export async function timestampPDF(
  files: File[],
  options: TimestampOptions,
  onProgress?: ProgressCallback,
): Promise<ProcessOutput> {
  const processor = createTimestampProcessor();
  return processor.process({ files, options: options as Record<string, unknown> }, onProgress);
}
