import { Prisma } from '@prisma/client';
import { prisma } from '../db/prisma.js';
import { NotFoundError } from '../utils/errors.js';
import { recordAdminAuditLog } from './admin/audit.service.js';
import { CURATED_PUBLIC_SHEETS } from './curated-resources.js';
import { makeUploadThingFilePrivate, retainUploadedFile } from './uploadthing.service.js';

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
    fileKey: '',
    fileUrl: `/api/v1/admin/notes/${row.id}/download`,
    mimeType: row.mimeType ?? 'application/pdf',
    sizeBytes: row.sizeBytes,
    downloadCount: row.downloadCount ?? 0,
    visibility: row.visibility,
    createdAt: row.createdAt instanceof Date ? row.createdAt.toISOString() : String(row.createdAt),
    updatedAt: row.updatedAt instanceof Date ? row.updatedAt.toISOString() : String(row.updatedAt),
    ownerUsername: row.user?.username ?? 'RoadCode',
  };
}

export async function listPublicNoteCategories() {
  const groups = await prisma.note.groupBy({
    by: ['category'],
    where: { visibility: 'PUBLIC' },
    _count: { _all: true },
  });
  const categories = new Map(groups.map((group) => [group.category, group._count._all]));
  for (const sheet of CURATED_PUBLIC_SHEETS) {
    categories.set(sheet.category, (categories.get(sheet.category) ?? 0) + 1);
  }
  return [...categories].map(([category, count]) => ({ category, count }));
}

export async function listPublicNotes(opts: { search?: string; category?: string; page?: number; limit?: number } = {}) {
  const category = opts.category?.trim();
  const q = opts.search?.trim();
  const limit = Math.min(100, Math.max(1, Math.trunc(opts.limit || 24)));
  const skip = (Math.min(10_000, Math.max(1, Math.trunc(opts.page || 1))) - 1) * limit;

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

  const curated = CURATED_PUBLIC_SHEETS.filter((sheet) => {
    if (category && category.toUpperCase() !== 'ALL') {
      if (sheet.category.toLowerCase() !== category.toLowerCase()) return false;
    }
    if (q) {
      const hay = `${sheet.title} ${sheet.description} ${sheet.fileName} ${sheet.category}`.toLowerCase();
      if (!hay.includes(q.toLowerCase())) return false;
    }
    return true;
  });
  const curatedPage = curated.slice(skip, skip + limit);

  const remaining = limit - curatedPage.length;
  if (remaining === 0) return curatedPage.map((sheet) => ({ ...sheet, downloadCount: undefined }));

  const dbSkip = Math.max(0, skip - curated.length);
  if (process.env.NODE_ENV !== 'test' && typeof prisma.$queryRaw === 'function') {
    const conditions: Prisma.Sql[] = [Prisma.sql`n."visibility" = 'PUBLIC'`];
    if (category && category.toUpperCase() !== 'ALL') {
      conditions.push(Prisma.sql`LOWER(n."category") = LOWER(${category})`);
    }
    if (q) {
      const like = `%${q.replace(/[\\%_]/g, '\\$&')}%`;
      conditions.push(
        Prisma.sql`(n."title" ILIKE ${like} ESCAPE '\\' OR n."description" ILIKE ${like} ESCAPE '\\' OR n."fileName" ILIKE ${like} ESCAPE '\\' OR n."category" ILIKE ${like} ESCAPE '\\')`,
      );
    }
    type PublicNoteRow = {
      id: string;
      title: string;
      description: string;
      category: string;
      fileName: string;
      fileKey: string;
      fileUrl: string;
      mimeType: string;
      sizeBytes: number;
      downloadCount: number;
      visibility: 'PUBLIC' | 'PRIVATE';
      createdAt: Date;
      updatedAt: Date;
      ownerId: string;
      ownerUsername: string;
    };
    const rawRows = await prisma.$queryRaw<PublicNoteRow[]>`
      SELECT
        n."id",
        n."title",
        n."description",
        n."category",
        n."fileName",
        n."fileKey",
        n."fileUrl",
        n."mimeType",
        n."sizeBytes",
        n."downloadCount",
        n."visibility"::text AS "visibility",
        n."createdAt",
        n."updatedAt",
        u."id" AS "ownerId",
        u."username" AS "ownerUsername"
      FROM "Note" n
      INNER JOIN "User" u ON u."id" = n."userId"
      WHERE ${Prisma.join(conditions, ' AND ')}
      ORDER BY n."downloadCount" DESC, n."createdAt" DESC, n."id" DESC
      LIMIT ${remaining} OFFSET ${dbSkip}
    `;
    return [
      ...curatedPage.map((sheet) => ({ ...sheet, downloadCount: undefined })),
      ...rawRows.map((row) => ({
        ...serializeNote({
          ...row,
          user: { id: row.ownerId, username: row.ownerUsername },
        }),
        fileUrl: `/api/v1/study-material/public/${row.id}/download`,
      })),
    ];
  }

  const rows = await prisma.note.findMany({
    where,
    orderBy: [{ downloadCount: 'desc' }, { createdAt: 'desc' }, { id: 'desc' }],
    skip: dbSkip,
    take: remaining,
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

  return [
    ...curatedPage.map((sheet) => ({ ...sheet, downloadCount: undefined })),
    ...rows.map((row) => ({
      ...serializeNote(row),
      fileUrl: `/api/v1/study-material/public/${row.id}/download`,
    })),
  ];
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
    uploadId: string;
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

    await retainUploadedFile(tx, input.uploadId);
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
    select: { id: true, title: true, fileKey: true, visibility: true },
  });
  if (!existing) throw new NotFoundError('Note not found');

  if (input.visibility === 'PRIVATE' && existing.visibility === 'PUBLIC') {
    await makeUploadThingFilePrivate(existing.fileKey);
  }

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


  return { deleted: true, id: noteId };
}

export async function getNoteDownload(id: string, publicOnly = true) {
  const file = await prisma.note.findFirst({
    where: { id, ...(publicOnly ? { visibility: 'PUBLIC' } : {}) },
    select: { fileKey: true, fileName: true, mimeType: true, sizeBytes: true },
  });
  if (!file) throw new NotFoundError('File not found');
  return file;
}

export function recordPublicNoteDownload(id: string) {
  return prisma.note.updateMany({
    where: { id, visibility: 'PUBLIC' },
    data: { downloadCount: { increment: 1 } },
  });
}
