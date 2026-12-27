import type { Prisma } from '@prisma/client';
import { env } from '../config/env.js';
import { prisma } from '../db/prisma.js';
import { NotFoundError } from '../utils/errors.js';
import { recordAdminAuditLog } from './admin/audit.service.js';
import { CURATED_PUBLIC_SHEETS } from './curated-resources.js';
import { deleteUploadThingFileByKey } from './uploadthing.service.js';

function serializeNote(row: {
  id: string;
  title: string;
  description: string;
  category?: string;
  fileName: string;
  fileKey: string;
  fileUrl: string;
  mimeType?: string;
  sizeBytes: number;
  downloadCount?: number;
  visibility: 'PUBLIC' | 'PRIVATE';
  createdAt: Date | string;
  updatedAt: Date | string;
  user?: { id: string; username: string } | null;
}) {
  return {
    id: row.id,
    title: row.title,
    description: row.description,
    category: row.category ?? 'General',
    fileName: row.fileName,
    fileKey: row.fileKey,
    fileUrl: row.fileUrl,
    mimeType: row.mimeType ?? 'application/pdf',
    sizeBytes: row.sizeBytes,
    downloadCount: row.downloadCount ?? 0,
    visibility: row.visibility,
    createdAt: row.createdAt instanceof Date ? row.createdAt.toISOString() : String(row.createdAt),
    updatedAt: row.updatedAt instanceof Date ? row.updatedAt.toISOString() : String(row.updatedAt),
    ownerUsername: row.user?.username ?? 'RoadCode',
  };
}

const PUBLIC_NOTES_CACHE_TTL_MS = 30_000;
let publicNotesCache: {
  items: ReturnType<typeof serializeNote>[];
  expiresAt: number;
} | null = null;

export function invalidatePublicNotesCache(): void {
  publicNotesCache = null;
}

export async function listPublicNotes(opts: { search?: string; category?: string } = {}) {
  const category = opts.category?.trim();
  const q = opts.search?.trim();
  const isUnfiltered = (!category || category.toUpperCase() === 'ALL') && !q;
  const useCache = env.nodeEnv !== 'test' && isUnfiltered;

  if (useCache && publicNotesCache && publicNotesCache.expiresAt > Date.now()) {
    return publicNotesCache.items;
  }

  const where: Prisma.NoteWhereInput = { visibility: 'PUBLIC' };
  if (category && category.toUpperCase() !== 'ALL') {
    where.category = { equals: category, mode: 'insensitive' };
  }
  if (q) {
    where.OR = [
      { title: { contains: q, mode: 'insensitive' } },
      { description: { contains: q, mode: 'insensitive' } },
      { fileName: { contains: q, mode: 'insensitive' } },
      { category: { contains: q, mode: 'insensitive' } },
    ];
  }

  const rows = await prisma.note.findMany({
    where,
    orderBy: [{ downloadCount: 'desc' }, { createdAt: 'desc' }],
    select: {
      id: true,
      title: true,
      description: true,
      category: true,
      fileName: true,
      fileKey: true,
      fileUrl: true,
      mimeType: true,
      sizeBytes: true,
      downloadCount: true,
      visibility: true,
      createdAt: true,
      updatedAt: true,
      user: { select: { id: true, username: true } },
    },
  });

  const serialized = rows.map(serializeNote);

  const curatedSheets = CURATED_PUBLIC_SHEETS.filter((sheet) => {
    if (category && category.toUpperCase() !== 'ALL') {
      if (sheet.category.toLowerCase() !== category.toLowerCase()) return false;
    }
    if (q) {
      const hay = `${sheet.title} ${sheet.description} ${sheet.fileName} ${sheet.category}`.toLowerCase();
      if (!hay.includes(q.toLowerCase())) return false;
    }
    return true;
  });

  const result = [...serialized, ...curatedSheets].sort((a, b) => {
    if (b.downloadCount !== a.downloadCount) return b.downloadCount - a.downloadCount;
    return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
  });

  if (useCache) {
    publicNotesCache = { items: result, expiresAt: Date.now() + PUBLIC_NOTES_CACHE_TTL_MS };
  }

  return result;
}

export async function listAdminNotes(opts: {
  page?: number;
  limit?: number;
  search?: string;
  category?: string;
  visibility?: string;
}) {
  const page = Math.min(10000, Math.max(1, Math.floor(Number(opts.page) || 1)));
  const limit = Math.min(100, Math.max(1, Math.floor(Number(opts.limit) || 20)));
  const skip = (page - 1) * limit;

  const where: Prisma.NoteWhereInput = {};
  if (opts.visibility === 'PUBLIC' || opts.visibility === 'PRIVATE') {
    where.visibility = opts.visibility;
  }
  const category = opts.category?.trim();
  if (category && category.toUpperCase() !== 'ALL') {
    where.category = { equals: category, mode: 'insensitive' };
  }
  const q = opts.search?.trim();
  if (q) {
    where.OR = [
      { title: { contains: q, mode: 'insensitive' } },
      { description: { contains: q, mode: 'insensitive' } },
      { fileName: { contains: q, mode: 'insensitive' } },
      { category: { contains: q, mode: 'insensitive' } },
      { user: { username: { contains: q, mode: 'insensitive' } } },
    ];
  }

  const [total, rows] = await Promise.all([
    prisma.note.count({ where }),
    prisma.note.findMany({
      where,
      skip,
      take: limit,
      orderBy: { createdAt: 'desc' },
      include: {
        user: { select: { id: true, username: true } },
      },
    }),
  ]);

  return {
    items: rows.map(serializeNote),
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / limit)),
    },
  };
}

export async function createAdminNote(
  input: {
    title: string;
    description: string;
    category?: string;
    fileName: string;
    fileKey: string;
    fileUrl: string;
    mimeType?: string;
    sizeBytes: number;
    visibility: 'PUBLIC' | 'PRIVATE';
  },
  actorId: string,
  ipAddress?: string,
) {
  return prisma.$transaction(async (tx) => {
    const created = await tx.note.create({
      data: {
        userId: actorId,
        title: input.title,
        description: input.description,
        category: input.category?.trim() || 'General',
        fileName: input.fileName,
        fileKey: input.fileKey,
        fileUrl: input.fileUrl,
        mimeType: input.mimeType || 'application/pdf',
        sizeBytes: input.sizeBytes,
        downloadCount: 0,
        visibility: input.visibility,
      },
      include: {
        user: { select: { id: true, username: true } },
      },
    });

    await recordAdminAuditLog(
      {
        actorId,
        action: 'NOTE_UPLOADED',
        targetType: 'Note',
        targetId: created.id,
        metadata: {
          title: created.title,
          category: created.category,
          fileName: created.fileName,
          fileKey: created.fileKey,
          visibility: created.visibility,
        },
        ipAddress: ipAddress ?? null,
      },
      tx,
    );

    invalidatePublicNotesCache();
    return serializeNote(created);
  });
}

export async function updateAdminNote(
  noteId: string,
  input: {
    title?: string;
    description?: string;
    category?: string;
    visibility?: 'PUBLIC' | 'PRIVATE';
  },
  actorId: string,
  ipAddress?: string,
) {
  const existing = await prisma.note.findUnique({
    where: { id: noteId },
    select: { id: true, title: true },
  });
  if (!existing) throw new NotFoundError('Note not found');

  return prisma.$transaction(async (tx) => {
    const updated = await tx.note.update({
      where: { id: noteId },
      data: {
        ...(input.title !== undefined ? { title: input.title } : {}),
        ...(input.description !== undefined ? { description: input.description } : {}),
        ...(input.category !== undefined ? { category: input.category } : {}),
        ...(input.visibility !== undefined ? { visibility: input.visibility } : {}),
      },
      include: {
        user: { select: { id: true, username: true } },
      },
    });

    await recordAdminAuditLog(
      {
        actorId,
        action: 'NOTE_UPDATED',
        targetType: 'Note',
        targetId: noteId,
        metadata: { title: existing.title, changes: input },
        ipAddress: ipAddress ?? null,
      },
      tx,
    );

    invalidatePublicNotesCache();
    return serializeNote(updated);
  });
}

export async function deleteAdminNote(
  noteId: string,
  actorId: string,
  ipAddress?: string,
) {
  const existing = await prisma.note.findUnique({
    where: { id: noteId },
    select: { id: true, title: true, fileKey: true },
  });
  if (!existing) throw new NotFoundError('Note not found');

  await prisma.$transaction(async (tx) => {
    await recordAdminAuditLog(
      {
        actorId,
        action: 'NOTE_DELETED',
        targetType: 'Note',
        targetId: noteId,
        metadata: { title: existing.title, fileKey: existing.fileKey },
        ipAddress: ipAddress ?? null,
      },
      tx,
    );
    await tx.note.delete({ where: { id: noteId } });
  });

  await deleteUploadThingFileByKey(existing.fileKey);
  invalidatePublicNotesCache();

  return { deleted: true, id: noteId };
}

export async function getPublicNoteDownloadUrl(noteId: string): Promise<string> {
  const curated = CURATED_PUBLIC_SHEETS.find((sheet) => sheet.id === noteId);
  if (curated) return curated.fileUrl;

  const note = await prisma.note.findFirst({
    where: { id: noteId, visibility: 'PUBLIC' },
    select: { fileUrl: true },
  });
  if (!note) throw new NotFoundError('Note not found');
  return note.fileUrl;
}

export async function incrementPublicNoteDownloadCount(noteId: string): Promise<{
  id: string;
  downloadCount: number;
  fileUrl: string;
}> {
  const curated = CURATED_PUBLIC_SHEETS.find((s) => s.id === noteId);
  if (curated) {
    return {
      id: curated.id,
      downloadCount: curated.downloadCount,
      fileUrl: curated.fileUrl,
    };
  }

  const existing = await prisma.note.findFirst({
    where: { id: noteId, visibility: 'PUBLIC' },
    select: { id: true },
  });
  if (!existing) {
    throw new NotFoundError('Note not found');
  }

  const updated = await prisma.note.update({
    where: { id: existing.id },
    data: { downloadCount: { increment: 1 } },
    select: { id: true, downloadCount: true, fileUrl: true },
  });
  if (publicNotesCache) {
    const item = publicNotesCache.items.find((n) => n.id === updated.id);
    if (item) {
      item.downloadCount = updated.downloadCount;
      publicNotesCache.items.sort((a, b) => {
        if (b.downloadCount !== a.downloadCount) return b.downloadCount - a.downloadCount;
        return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
      });
    }
  }

  return {
    id: updated.id,
    downloadCount: updated.downloadCount,
    fileUrl: updated.fileUrl,
  };
}
