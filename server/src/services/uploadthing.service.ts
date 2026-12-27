import { randomUUID } from 'node:crypto';
import type { Prisma } from '@prisma/client';
import path from 'node:path';
import { NOTE_PDF_MAX_FILE_SIZE_BYTES } from '@roadcode/shared';
import { UTApi, UTFile } from 'uploadthing/server';
import { prisma } from '../db/prisma.js';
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
    throw new AppError(
      'Unsupported file format. Please upload a .pdf file.',
      400,
      'UNSUPPORTED_FILE_TYPE',
    );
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

export async function uploadPdfToUploadThing(input: { buffer: Buffer; originalFilename: string }) {
  const { fileName } = validatePdfNoteFile(input.buffer, input.originalFilename);
  return uploadAttachmentToUploadThing({
    buffer: input.buffer,
    fileName,
    mimeType: 'application/pdf',
  });
}

export async function uploadAttachmentToUploadThing(input: {
  buffer: Buffer;
  fileName: string;
  mimeType: string;
}) {
  const utapi = getUtApi();
  const uploadId = randomUUID();
  await prisma.storageCleanupJob.create({
    data: {
      fileKey: uploadId,
      action: 'STAGED',
      nextAttemptAt: new Date(Date.now() + 60 * 60_000),
    },
  });

  const file = new UTFile([new Uint8Array(input.buffer)], input.fileName, {
    type: input.mimeType,
    customId: uploadId,
  });

  const result = await utapi.uploadFiles(file, {
    contentDisposition: 'attachment',
    acl: 'private',
  });
  if (result.error || !result.data) {
    logger.warn({ error: result.error }, 'UploadThing upload failed');
    throw new AppError('UploadThing could not store the file.', 502, 'UPLOADTHING_UPLOAD_FAILED');
  }

  const ufsUrl = result.data.ufsUrl || result.data.url;
  if (!ufsUrl) {
    throw new AppError('UploadThing did not return a file URL.', 502, 'UPLOADTHING_UPLOAD_FAILED');
  }

  return {
    key: result.data.key,
    ufsUrl,
    uploadId,
    name: result.data.name || input.fileName,
    size: result.data.size || input.buffer.length,
  };
}

export async function retainUploadedFile(tx: Prisma.TransactionClient, uploadId: string) {
  await tx.storageCleanupJob.delete({
    where: { fileKey_action: { fileKey: uploadId, action: 'STAGED' }, attempts: 0 },
  });
}

export async function deleteUploadThingFileByKey(
  key: string | null | undefined,
  keyType: 'fileKey' | 'customId' = 'fileKey',
): Promise<{ deleted: boolean; skipped?: boolean; error?: string }> {
  if (!key) return { deleted: false, skipped: true };
  if (!isUploadThingConfigured()) {
    logger.warn({ key }, 'UploadThing not configured; skipping remote file deletion');
    return { deleted: false, skipped: true };
  }

  try {
    const utapi = getUtApi();
    const res = await utapi.deleteFiles(key, { keyType });
    if (res && typeof res === 'object' && 'success' in res && res.success === false) {
      logger.error({ key, res }, 'UploadThing reported deletion failure for file key');
      return { deleted: false, error: 'UploadThing reported deletion failure' };
    }
    return { deleted: true };
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unknown storage deletion error';
    logger.error({ err: message, key }, 'Failed to delete UploadThing file after record removal');
    return { deleted: false, error: message };
  }
}

export async function getPrivateUploadThingUrl(fileKey: string): Promise<string> {
  const { ufsUrl } = await getUtApi().generateSignedURL(fileKey, { expiresIn: 60 });
  return ufsUrl;
}

export async function makeUploadThingFilePrivate(fileKey: string): Promise<void> {
  const result = await getUtApi().updateACL(fileKey, 'private');
  if (!result.success) {
    throw new AppError('Could not revoke the old storage URL.', 502, 'STORAGE_ACL_FAILED');
  }
}
