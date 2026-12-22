import path from 'node:path';
import {
  extractUploadThingFileKey,
  NOTE_PDF_MAX_FILE_SIZE_BYTES,
} from '@roadcode/shared';
import { UTApi, UTFile } from 'uploadthing/server';
import { env } from '../config/env.js';
import { logger } from '../config/logger.js';
import { AppError, ServiceUnavailableError } from '../utils/errors.js';

const PDF_MAGIC = Buffer.from('%PDF-');

export function isUploadThingConfigured(): boolean {
  return Boolean(env.uploadthingToken.trim());
}

export function sanitizePdfFilename(originalFilename: string): string {
  const base = path.basename(originalFilename || 'note.pdf');
  const withoutExt = base.toLowerCase().endsWith('.pdf') ? base.slice(0, -4) : base;
  const cleaned = withoutExt
    .replace(/[\r\n\t\0-\x1f\x7f"\\/:*?<>|]+/g, '_')
    .replace(/\s+/g, ' ')
    .trim();
  const safeBase = (cleaned || 'note').slice(0, 180);
  return `${safeBase}.pdf`;
}

export function validatePdfNoteFile(
  buffer: Buffer,
  originalFilename: string,
): { fileName: string; sizeBytes: number } {
  if (!buffer || buffer.length === 0) {
    throw new AppError('The uploaded PDF file is empty.', 400, 'FILE_EMPTY');
  }

  if (buffer.length > NOTE_PDF_MAX_FILE_SIZE_BYTES) {
    throw new AppError(
      `PDF is too large. Maximum allowed size is ${Math.round(
        NOTE_PDF_MAX_FILE_SIZE_BYTES / (1024 * 1024),
      )} MB.`,
      413,
      'FILE_TOO_LARGE',
    );
  }

  const ext = path.extname(originalFilename || '').toLowerCase();
  if (ext !== '.pdf') {
    throw new AppError('Unsupported file format. Please upload a .pdf file.', 400, 'UNSUPPORTED_FILE_TYPE');
  }

  const headerSlice = buffer.subarray(0, Math.min(buffer.length, 1024));
  if (headerSlice.indexOf(PDF_MAGIC) === -1) {
    throw new AppError(
      'The uploaded .pdf file does not have a valid PDF signature or is corrupted.',
      400,
      'UNSUPPORTED_OR_CORRUPTED_FILE',
    );
  }

  return {
    fileName: sanitizePdfFilename(originalFilename),
    sizeBytes: buffer.length,
  };
}

function getUtApi(): UTApi {
  const token = env.uploadthingToken.trim();
  if (!token) {
    throw new ServiceUnavailableError(
      'UploadThing is not configured on this server. Set UPLOADTHING_TOKEN to enable PDF uploads.',
      'UPLOADTHING_NOT_CONFIGURED',
    );
  }
  return new UTApi({ token });
}

export async function uploadPublicPdfToUploadThing(input: {
  buffer: Buffer;
  originalFilename: string;
}): Promise<{
  key: string;
  ufsUrl: string;
  name: string;
  size: number;
}> {
  const validated = validatePdfNoteFile(input.buffer, input.originalFilename);
  const utapi = getUtApi();

  const file = new UTFile([new Uint8Array(input.buffer)], validated.fileName, {
    type: 'application/pdf',
  });

  const result = await utapi.uploadFiles(file, {
    contentDisposition: 'attachment',
    ...(env.uploadthingAllowAclOverride ? { acl: 'public-read' as const } : {}),
  });

  if (result.error || !result.data) {
    const message = result.error?.message || 'UploadThing rejected the PDF upload.';
    logger.warn({ error: result.error }, 'UploadThing PDF upload failed');
    throw new AppError(message, 502, 'UPLOADTHING_UPLOAD_FAILED');
  }

  const ufsUrl = result.data.ufsUrl || result.data.url;
  if (!ufsUrl) {
    throw new AppError('UploadThing did not return a download URL.', 502, 'UPLOADTHING_UPLOAD_FAILED');
  }

  return {
    key: result.data.key,
    ufsUrl,
    name: result.data.name || validated.fileName,
    size: result.data.size || validated.sizeBytes,
  };
}

export async function deleteUploadThingFileByKey(key: string | null | undefined): Promise<void> {
  if (!key || !isUploadThingConfigured()) return;

  try {
    const utapi = getUtApi();
    await utapi.deleteFiles(key);
  } catch (err) {
    logger.warn({ err, key }, 'Failed to delete UploadThing file after note removal');
  }
}

export async function deleteUploadThingFileByUrl(url: string | null | undefined): Promise<void> {
  const key = extractUploadThingFileKey(url);
  await deleteUploadThingFileByKey(key);
}
