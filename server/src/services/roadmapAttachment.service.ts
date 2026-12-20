import path from 'node:path';
import {
  ATTACHMENT_ALLOWED_EXTENSIONS,
  ATTACHMENT_MAX_FILE_SIZE_BYTES,
  ATTACHMENT_MAX_PER_ROADMAP,
  ATTACHMENT_MIME_BY_EXT,
  type AttachmentFileType,
  type RoadmapAttachmentItem,
} from '@roadcode/shared';
import { prisma } from '../db/prisma.js';
import { AppError, ForbiddenError, NotFoundError } from '../utils/errors.js';

const PDF_MAGIC = Buffer.from('%PDF-');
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

  if (buffer.length >= ATTACHMENT_MAX_FILE_SIZE_BYTES) {
    throw new AppError(
      `File is too large. Each attachment must be smaller than ${Math.round(
        ATTACHMENT_MAX_FILE_SIZE_BYTES / 1024,
      )} KB.`,
      413,
      'FILE_TOO_LARGE',
    );
  }

  const ext = path.extname(originalFilename || '').toLowerCase();
  if (!ATTACHMENT_ALLOWED_EXTENSIONS.includes(ext as (typeof ATTACHMENT_ALLOWED_EXTENSIONS)[number])) {
    throw new AppError(
      'Unsupported file format. Please attach a .pdf or .xlsx file.',
      400,
      'UNSUPPORTED_FILE_TYPE',
    );
  }

  const typedExt = ext as '.pdf' | '.xlsx';

  if (typedExt === '.pdf') {
    const headerSlice = buffer.subarray(0, Math.min(buffer.length, 1024));
    if (headerSlice.indexOf(PDF_MAGIC) === -1) {
      throw new AppError(
        'The uploaded .pdf file does not have a valid PDF signature or is corrupted.',
        400,
        'UNSUPPORTED_OR_CORRUPTED_FILE',
      );
    }
    return {
      fileName: sanitizeAttachmentFilename(originalFilename, '.pdf'),
      fileType: 'pdf',
      mimeType: ATTACHMENT_MIME_BY_EXT['.pdf'],
      sizeBytes: buffer.length,
    };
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
  createdAt: Date | string;
}): RoadmapAttachmentItem {
  return {
    id: row.id,
    roadmapId: row.roadmapId,
    fileName: row.fileName,
    fileType: row.fileType === 'xlsx' ? 'xlsx' : 'pdf',
    mimeType: row.mimeType,
    sizeBytes: row.sizeBytes,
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

  const created = await prisma.roadmapAttachment.create({
    data: {
      roadmapId,
      userId,
      fileName: validated.fileName,
      fileType: validated.fileType,
      mimeType: validated.mimeType,
      sizeBytes: validated.sizeBytes,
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
      data: true,
    },
  });

  if (!attachment) {
    throw new NotFoundError('Attachment not found');
  }

  return {
    fileName: attachment.fileName,
    fileType: attachment.fileType === 'xlsx' ? 'xlsx' : 'pdf',
    mimeType: attachment.mimeType,
    sizeBytes: attachment.sizeBytes,
    data: Buffer.from(attachment.data),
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

  const deleted = await prisma.roadmapAttachment.deleteMany({
    where: { id: attachmentId, roadmapId },
  });

  if (deleted.count === 0) {
    throw new NotFoundError('Attachment not found');
  }
}
