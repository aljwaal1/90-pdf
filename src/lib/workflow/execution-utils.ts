import type { ProcessOutput } from '@/types/pdf';
import type { WorkflowOutputFile } from '@/types/workflow';

type WorkflowInputFile = File | Blob | WorkflowOutputFile;

type ErrorWithContext = Error & {
  nodeId?: string;
  code?: string;
};

export interface WorkflowFailureContext {
  failedNodeId: string;
  successfulCount: number;
  errorMessage: string;
  errorCode?: string;
  isCancelled: boolean;
}

function sanitizeLabel(label: string): string {
  const normalized = label.trim().replace(/\s+/g, '_');
  return normalized || 'workflow_node';
}

function splitFilenameList(value: string): string[] {
  return value
    .split(',')
    .map((entry) => entry.trim())
    .filter((entry) => entry.length > 0);
}

function withIndexedSuffix(filename: string, index: number): string {
  const dot = filename.lastIndexOf('.');
  if (dot > 0 && dot < filename.length - 1) {
    const stem = filename.slice(0, dot);
    const ext = filename.slice(dot);
    return `${stem}_${index + 1}${ext}`;
  }
  return `${filename}_${index + 1}`;
}

function normalizeMetadataFilenames(metadata: ProcessOutput['metadata']): string[] {
  if (!metadata) return [];
  const outputFiles = (metadata as Record<string, unknown>).outputFiles;
  if (!Array.isArray(outputFiles)) return [];
  return outputFiles
    .filter((item): item is string => typeof item === 'string')
    .map((item) => item.trim())
    .filter((item) => item.length > 0);
}

const outputExtensions: Record<string, string> = {
  'application/pdf': 'pdf', 'application/zip': 'zip',
  'application/vnd.comicbook+zip': 'cbz',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document': 'docx',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet': 'xlsx',
  'application/vnd.openxmlformats-officedocument.presentationml.presentation': 'pptx',
  'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp',
  'image/bmp': 'bmp', 'image/tiff': 'tiff', 'image/svg+xml': 'svg',
  'text/plain': 'txt', 'text/markdown': 'md', 'text/csv': 'csv',
  'text/html': 'html', 'application/json': 'json',
};

function nameForBlob(blob: Blob, label: string): string {
  const mime = blob.type.split(';', 1)[0].toLowerCase();
  return `${sanitizeLabel(label)}_output.${outputExtensions[mime] ?? (mime ? 'bin' : 'pdf')}`;
}

export function hasUsableWorkflowOutput(result: ProcessOutput): boolean {
  const blobs = Array.isArray(result.result) ? result.result : [result.result];
  return result.success && blobs.length > 0 && blobs.every(blob => blob && blob.size > 0);
}

export function buildNodeOutputsFromResult(
  result: ProcessOutput,
  nodeLabel: string,
  _inputFiles?: WorkflowInputFile[]
): WorkflowOutputFile[] {
  if (!hasUsableWorkflowOutput(result) || !result.result) return [];

  if (Array.isArray(result.result)) {
    const blobs = result.result;
    let filenames = normalizeMetadataFilenames(result.metadata);

    if (filenames.length !== blobs.length && result.filename) {
      const splitNames = splitFilenameList(result.filename);
      if (splitNames.length === blobs.length) {
        filenames = splitNames;
      } else {
        filenames = blobs.map((_, index) => withIndexedSuffix(result.filename as string, index));
      }
    }

    if (filenames.length !== blobs.length) {
      filenames = blobs.map((blob, index) => withIndexedSuffix(nameForBlob(blob, nodeLabel), index));
    }

    return blobs.map((blob, index) => ({
      blob,
      filename: filenames[index],
    }));
  }

  return [{
    blob: result.result,
    filename: (result.filename && result.filename.trim()) || nameForBlob(result.result, nodeLabel),
  }];
}

export function deriveWorkflowFailureContext(
  error: unknown,
  currentNodeId: string | null,
  executedNodeIds: string[]
): WorkflowFailureContext {
  const err = error as ErrorWithContext;
  const errorMessage = error instanceof Error ? error.message : 'Unknown error occurred';
  const isCancelled = /cancelled by user/i.test(errorMessage);

  return {
    failedNodeId: err?.nodeId || currentNodeId || '',
    successfulCount: executedNodeIds.length,
    errorMessage,
    errorCode: err?.code,
    isCancelled,
  };
}
