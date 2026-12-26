import path from 'node:path';
import {
  ATTACHMENT_ALLOWED_EXTENSIONS,
  ATTACHMENT_LEGACY_DB_MAX_BYTES,
  ATTACHMENT_MAX_FILE_SIZE_BYTES,
  ATTACHMENT_MAX_PER_ROADMAP,
  ATTACHMENT_MIME_BY_EXT,
  type AttachmentFileType,
  type RoadmapAttachmentItem,
} from '@roadcode/shared';
import { env } from '../config/env.js';
import { logger } from '../config/logger.js';
import { prisma } from '../db/prisma.js';
import {
  AppError,
  ForbiddenError,
  NotFoundError,
  ServiceUnavailableError,
} from '../utils/errors.js';
import {
  deleteUploadThingFileByKey,
  isUploadThingConfigured,
  uploadAttachmentToUploadThing,
} from './uploadthing.service.js';

const ZIP_LOCAL_HEADER = Buffer.from([0x50, 0x4b, 0x03, 0x04]);
const CONTENT_TYPES_MARKER = Buffer.from('[Content_Types].xml');
const XLSX_DIR_MARKER = Buffer.from('xl/');

const ATTACHMENT_METADATA_SELECT = {
  id: true,
  roadmapId: true,
  fileName: true,
  fileType: true,
  mimeType: true,
  sizeBytes: true,
  fileUrl: true,
  createdAt: true,
} as const;

export function sanitizeAttachmentFilename(originalFilename: string, ext: '.pdf' | '.xlsx'): string {
  const base = path.basename(originalFilename || `attachment${ext}`);
  const withoutExt = base.toLowerCase().endsWith(ext) ? base.slice(0, -ext.length) : base;
  const cleaned = withoutExt
    .replace(/[\r\n\t\0-\x1f\x7f"\\/:*?<>|]+/g, '_')
    .replace(/\s+/g, ' ')
    .trim();
  const safeBase = (cleaned || 'attachment').slice(0, 200);
  return `${safeBase}${ext}`;
}

export function validateAttachmentFile(
  buffer: Buffer,
  originalFilename: string,
): { fileName: string; fileType: AttachmentFileType; mimeType: string; sizeBytes: number } {
  if (!buffer || buffer.length === 0) {
    throw new AppError('The uploaded file is empty.', 400, 'ATTACHMENT_EMPTY');
  }

  if (buffer.length > ATTACHMENT_MAX_FILE_SIZE_BYTES) {
    throw new AppError(
      `File is too large. Each attachment must be ${Math.round(
        ATTACHMENT_MAX_FILE_SIZE_BYTES / (1024 * 1024),
      )} MB or smaller.`,
      413,
      'FILE_TOO_LARGE',
    );
  }

  const ext = path.extname(originalFilename || '').toLowerCase();
  if (!ATTACHMENT_ALLOWED_EXTENSIONS.includes(ext as (typeof ATTACHMENT_ALLOWED_EXTENSIONS)[number])) {
    throw new AppError(
      'Unsupported file format. Sheets can be uploaded in .xlsx format only.',
      400,
      'UNSUPPORTED_FILE_TYPE',
    );
  }

  // .xlsx validation: ZIP archive containing OOXML spreadsheet entries
  const hasZipHeader = buffer.length >= 4 && buffer.subarray(0, 4).equals(ZIP_LOCAL_HEADER);
  if (
    !hasZipHeader ||
    !buffer.includes(CONTENT_TYPES_MARKER) ||
    !buffer.includes(XLSX_DIR_MARKER)
  ) {
    throw new AppError(
      'The uploaded .xlsx file does not have a valid Excel workbook signature or is corrupted.',
      400,
      'UNSUPPORTED_OR_CORRUPTED_FILE',
    );
  }

  return {
    fileName: sanitizeAttachmentFilename(originalFilename, '.xlsx'),
    fileType: 'xlsx',
    mimeType: ATTACHMENT_MIME_BY_EXT['.xlsx'],
    sizeBytes: buffer.length,
  };
}

export function buildContentDisposition(fileName: string, mode: 'attachment' | 'inline'): string {
  const asciiFallback = fileName.replace(/[^\x20-\x7e]/g, '_').replace(/["\\]/g, '_') || 'file';
  const encoded = encodeURIComponent(fileName).replace(
    /['()*]/g,
    (ch) => `%${ch.charCodeAt(0).toString(16).toUpperCase()}`,
  );
  return `${mode}; filename="${asciiFallback}"; filename*=UTF-8''${encoded}`;
}

function serializeAttachment(row: {
  id: string;
  roadmapId: string;
  fileName: string;
  fileType: string;
  mimeType: string;
  sizeBytes: number;
  fileUrl?: string | null;
  createdAt: Date | string;
}): RoadmapAttachmentItem {
  return {
    id: row.id,
    roadmapId: row.roadmapId,
    fileName: row.fileName,
    fileType: row.fileType === 'xlsx' ? 'xlsx' : 'pdf',
    mimeType: row.mimeType,
    sizeBytes: row.sizeBytes,
    fileUrl: row.fileUrl ?? null,
    storageType: row.fileUrl ? 'object' : 'legacy_db',
    createdAt: row.createdAt instanceof Date ? row.createdAt.toISOString() : String(row.createdAt),
  };
}

async function assertRoadmapViewable(roadmapId: string, userId: string) {
  const roadmap = await prisma.roadmap.findUnique({
    where: { id: roadmapId },
    select: {
      id: true,
      userId: true,
      visibility: true,
      status: true,
      moderationStatus: true,
    },
  });

  if (!roadmap) {
    throw new NotFoundError('Roadmap not found');
  }

  const isOwner = roadmap.userId === userId;
  if (
    !isOwner &&
    (roadmap.visibility !== 'PUBLIC' ||
      roadmap.status === 'ARCHIVED' ||
      ['REJECTED', 'REPORTED', 'PENDING_REVIEW'].includes(roadmap.moderationStatus))
  ) {
    throw new ForbiddenError('You do not have access to this roadmap');
  }

  return { roadmap, isOwner };
}

export async function listRoadmapAttachments(
  roadmapId: string,
  userId: string,
): Promise<RoadmapAttachmentItem[]> {
  await assertRoadmapViewable(roadmapId, userId);

  const rows = await prisma.roadmapAttachment.findMany({
    where: { roadmapId },
    orderBy: { createdAt: 'desc' },
    select: ATTACHMENT_METADATA_SELECT,
  });

  return rows.map(serializeAttachment);
}

export async function uploadRoadmapAttachment(
  roadmapId: string,
  userId: string,
  file: { buffer: Buffer; originalname: string },
): Promise<RoadmapAttachmentItem> {
  const roadmap = await prisma.roadmap.findUnique({
    where: { id: roadmapId },
    select: { id: true, userId: true },
  });

  if (!roadmap) {
    throw new NotFoundError('Roadmap not found');
  }
  if (roadmap.userId !== userId) {
    throw new ForbiddenError('Only the roadmap owner can attach files');
  }

  const validated = validateAttachmentFile(file.buffer, file.originalname);

  const existingCount = await prisma.roadmapAttachment.count({
    where: { roadmapId },
  });
  if (existingCount >= ATTACHMENT_MAX_PER_ROADMAP) {
    throw new AppError(
      `Maximum limit of ${ATTACHMENT_MAX_PER_ROADMAP} attachments per flowchart reached.`,
      400,
      'ATTACHMENT_LIMIT_REACHED',
    );
  }

  if (isUploadThingConfigured()) {
    const uploaded = await uploadAttachmentToUploadThing({
      buffer: file.buffer,
      fileName: validated.fileName,
      mimeType: validated.mimeType,
    });

    try {
      const created = await prisma.roadmapAttachment.create({
        data: {
          roadmapId,
          userId,
          fileName: validated.fileName,
          fileType: validated.fileType,
          mimeType: validated.mimeType,
          sizeBytes: uploaded.size || validated.sizeBytes,
          fileKey: uploaded.key,
          fileUrl: uploaded.ufsUrl,
          data: null,
        },
        select: ATTACHMENT_METADATA_SELECT,
      });

      return serializeAttachment(created);
    } catch (err) {
      await deleteUploadThingFileByKey(uploaded.key);
      throw err;
    }
  }

  // Fallback for local dev / automated tests when UPLOADTHING_TOKEN is unset:
  // only allow legacy in-DB storage for small files (< 50 KB) outside production.
  if (env.nodeEnv === 'production' || validated.sizeBytes >= ATTACHMENT_LEGACY_DB_MAX_BYTES) {
    throw new ServiceUnavailableError(
      'Object storage is not configured. Set UPLOADTHING_TOKEN to attach files up to 10 MB.',
      'UPLOADTHING_NOT_CONFIGURED',
    );
  }

  const created = await prisma.roadmapAttachment.create({
    data: {
      roadmapId,
      userId,
      fileName: validated.fileName,
      fileType: validated.fileType,
      mimeType: validated.mimeType,
      sizeBytes: validated.sizeBytes,
      fileKey: null,
      fileUrl: null,
      data: new Uint8Array(file.buffer),
    },
    select: ATTACHMENT_METADATA_SELECT,
  });

  return serializeAttachment(created);
}

export async function getRoadmapAttachmentFile(
  roadmapId: string,
  attachmentId: string,
  userId: string,
): Promise<{
  fileName: string;
  fileType: AttachmentFileType;
  mimeType: string;
  sizeBytes: number;
  data: Buffer;
  isPublic: boolean;
}> {
  const { roadmap } = await assertRoadmapViewable(roadmapId, userId);

  const attachment = await prisma.roadmapAttachment.findFirst({
    where: { id: attachmentId, roadmapId },
    select: {
      fileName: true,
      fileType: true,
      mimeType: true,
      sizeBytes: true,
      fileUrl: true,
      data: true,
    },
  });

  if (!attachment) {
    throw new NotFoundError('Attachment not found');
  }

  let data: Buffer;
  if (attachment.fileUrl) {
    let parsedUrl: URL;
    try {
      parsedUrl = new URL(attachment.fileUrl);
    } catch {
      throw new AppError('Invalid attachment storage URL.', 502, 'ATTACHMENT_FETCH_FAILED');
    }
    const hostname = parsedUrl.hostname.toLowerCase();
    const isAllowedStorageHost =
      hostname === 'utfs.io' ||
      hostname.endsWith('.utfs.io') ||
      hostname.endsWith('.ufs.sh');
    if (parsedUrl.protocol !== 'https:' || !isAllowedStorageHost) {
      logger.error(
        { attachmentId, roadmapId, host: hostname, protocol: parsedUrl.protocol },
        'Blocked roadmap attachment fetch to disallowed storage URL',
      );
      throw new AppError(
        'Attachment storage location is not permitted.',
        502,
        'ATTACHMENT_FETCH_FAILED',
      );
    }

    const response = await fetch(parsedUrl.toString(), {
      redirect: 'error',
      signal: AbortSignal.timeout(15000),
    });
    if (!response.ok) {
      logger.error(
        { attachmentId, roadmapId, status: response.status },
        'Failed to fetch roadmap attachment from object storage',
      );
      throw new AppError(
        'Could not retrieve attachment file from storage.',
        502,
        'ATTACHMENT_FETCH_FAILED',
      );
    }
    const contentLengthHeader = Number(response.headers.get('content-length') || 0);
    if (
      Number.isFinite(contentLengthHeader) &&
      contentLengthHeader > ATTACHMENT_MAX_FILE_SIZE_BYTES
    ) {
      throw new AppError('Attachment exceeds maximum allowed size.', 502, 'ATTACHMENT_FETCH_FAILED');
    }
    const arrayBuffer = await response.arrayBuffer();
    if (arrayBuffer.byteLength > ATTACHMENT_MAX_FILE_SIZE_BYTES) {
      throw new AppError('Attachment exceeds maximum allowed size.', 502, 'ATTACHMENT_FETCH_FAILED');
    }
    data = Buffer.from(arrayBuffer);
  } else if (attachment.data) {
    data = Buffer.from(attachment.data);
  } else {
    throw new NotFoundError('Attachment content is no longer available');
  }

  return {
    fileName: attachment.fileName,
    fileType: attachment.fileType === 'xlsx' ? 'xlsx' : 'pdf',
    mimeType: attachment.mimeType,
    sizeBytes: attachment.sizeBytes,
    data,
    isPublic: roadmap.visibility === 'PUBLIC',
  };
}

export async function deleteRoadmapAttachment(
  roadmapId: string,
  attachmentId: string,
  userId: string,
): Promise<void> {
  const roadmap = await prisma.roadmap.findUnique({
    where: { id: roadmapId },
    select: { id: true, userId: true },
  });

  if (!roadmap) {
    throw new NotFoundError('Roadmap not found');
  }
  if (roadmap.userId !== userId) {
    throw new ForbiddenError('Only the roadmap owner can delete attachments');
  }

  const existing = await prisma.roadmapAttachment.findFirst({
    where: { id: attachmentId, roadmapId },
    select: { id: true, fileKey: true },
  });

  if (!existing) {
    throw new NotFoundError('Attachment not found');
  }

  await prisma.roadmapAttachment.delete({
    where: { id: existing.id },
  });

  if (existing.fileKey) {
    await deleteUploadThingFileByKey(existing.fileKey);
  }
}

export async function cleanupRoadmapAttachmentObjects(roadmapId: string): Promise<void> {
  const rows = await prisma.roadmapAttachment.findMany({
    where: { roadmapId, fileKey: { not: null } },
    select: { fileKey: true },
  });

  await Promise.all(
    rows
      .map((row) => row.fileKey)
      .filter((key): key is string => Boolean(key))
      .map((key) => deleteUploadThingFileByKey(key)),
  );
}
