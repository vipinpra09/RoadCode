import type { Prisma } from '@prisma/client';
import { toCompanySlug, type Difficulty, type UpdateCompanyPackInput } from '@roadcode/shared';
import { prisma } from '../db/prisma.js';
import { NotFoundError } from '../utils/errors.js';
import { recordAdminAuditLog } from './admin/audit.service.js';
import { deleteUploadThingFileByKey } from './uploadthing.service.js';

function serializeCompanyPack(row: {
  id: string;
  company: string;
  companySlug: string;
  title: string;
  description: string;
  role: string;
  timeframe: string;
  difficulty: string;
  questionCount: number | null;
  fileName: string;
  fileKey: string;
  fileUrl: string;
  mimeType: string;
  sizeBytes: number;
  downloadCount: number;
  visibility: 'PUBLIC' | 'PRIVATE';
  createdAt: Date | string;
  updatedAt: Date | string;
  user?: { id: string; username: string } | null;
}) {
  return {
    id: row.id,
    company: row.company,
    companySlug: row.companySlug,
    title: row.title,
    description: row.description,
    role: row.role,
    timeframe: row.timeframe,
    difficulty: row.difficulty as Difficulty,
    questionCount: row.questionCount ?? null,
    fileName: row.fileName,
    fileKey: row.fileKey,
    fileUrl: row.fileUrl,
    mimeType: row.mimeType || 'application/pdf',
    sizeBytes: row.sizeBytes,
    downloadCount: row.downloadCount ?? 0,
    visibility: row.visibility,
    ownerUsername: row.user?.username ?? 'RoadCode',
    createdAt: row.createdAt instanceof Date ? row.createdAt.toISOString() : String(row.createdAt),
    updatedAt: row.updatedAt instanceof Date ? row.updatedAt.toISOString() : String(row.updatedAt),
  };
}

export async function listPublicCompanyPacks(
  opts: {
    search?: string;
    company?: string;
    role?: string;
    timeframe?: string;
    difficulty?: string;
  } = {},
) {
  const where: Prisma.CompanyPackWhereInput = { visibility: 'PUBLIC' };

  const company = opts.company?.trim();
  if (company && company.toUpperCase() !== 'ALL') {
    where.companySlug = toCompanySlug(company);
  }
  const role = opts.role?.trim();
  if (role && role.toUpperCase() !== 'ALL') {
    where.role = { equals: role, mode: 'insensitive' };
  }
  const timeframe = opts.timeframe?.trim();
  if (timeframe && timeframe.toUpperCase() !== 'ALL') {
    where.timeframe = { equals: timeframe, mode: 'insensitive' };
  }
  const difficulty = opts.difficulty?.trim().toUpperCase();
  if (
    difficulty &&
    ['BEGINNER', 'INTERMEDIATE', 'ADVANCED', 'EXPERT'].includes(difficulty)
  ) {
    where.difficulty = difficulty as Difficulty;
  }

  const q = opts.search?.trim();
  if (q) {
    where.OR = [
      { company: { contains: q, mode: 'insensitive' } },
      { title: { contains: q, mode: 'insensitive' } },
      { description: { contains: q, mode: 'insensitive' } },
      { role: { contains: q, mode: 'insensitive' } },
      { fileName: { contains: q, mode: 'insensitive' } },
    ];
  }

  const rows = await prisma.companyPack.findMany({
    where,
    orderBy: [{ downloadCount: 'desc' }, { createdAt: 'desc' }],
    include: {
      user: { select: { id: true, username: true } },
    },
  });

  return rows.map(serializeCompanyPack);
}

export async function listAdminCompanyPacks(opts: {
  page?: number;
  limit?: number;
  search?: string;
  company?: string;
  role?: string;
  visibility?: string;
}) {
  const page = Math.min(10000, Math.max(1, Math.floor(Number(opts.page) || 1)));
  const limit = Math.min(100, Math.max(1, Math.floor(Number(opts.limit) || 20)));
  const skip = (page - 1) * limit;

  const where: Prisma.CompanyPackWhereInput = {};
  if (opts.visibility === 'PUBLIC' || opts.visibility === 'PRIVATE') {
    where.visibility = opts.visibility;
  }
  const company = opts.company?.trim();
  if (company && company.toUpperCase() !== 'ALL') {
    where.companySlug = toCompanySlug(company);
  }
  const role = opts.role?.trim();
  if (role && role.toUpperCase() !== 'ALL') {
    where.role = { equals: role, mode: 'insensitive' };
  }
  const q = opts.search?.trim();
  if (q) {
    where.OR = [
      { company: { contains: q, mode: 'insensitive' } },
      { title: { contains: q, mode: 'insensitive' } },
      { description: { contains: q, mode: 'insensitive' } },
      { fileName: { contains: q, mode: 'insensitive' } },
      { user: { username: { contains: q, mode: 'insensitive' } } },
    ];
  }

  const [total, rows] = await Promise.all([
    prisma.companyPack.count({ where }),
    prisma.companyPack.findMany({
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
    items: rows.map(serializeCompanyPack),
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / limit)),
    },
  };
}

export async function createAdminCompanyPack(
  input: {
    company: string;
    title: string;
    description: string;
    role: string;
    timeframe: string;
    difficulty: Difficulty;
    questionCount?: number | null;
    fileName: string;
    fileKey: string;
    fileUrl: string;
    sizeBytes: number;
    visibility: 'PUBLIC' | 'PRIVATE';
  },
  actorId: string,
  ipAddress?: string,
) {
  const company = input.company.trim();
  const companySlug = toCompanySlug(company) || 'general';

  return prisma.$transaction(async (tx) => {
    const created = await tx.companyPack.create({
      data: {
        userId: actorId,
        company,
        companySlug,
        title: input.title.trim(),
        description: input.description.trim(),
        role: input.role.trim() || 'SDE',
        timeframe: input.timeframe.trim() || 'All Time',
        difficulty: input.difficulty,
        questionCount: input.questionCount ?? null,
        fileName: input.fileName,
        fileKey: input.fileKey,
        fileUrl: input.fileUrl,
        mimeType: 'application/pdf',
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
        action: 'COMPANY_PACK_UPLOADED',
        targetType: 'CompanyPack',
        targetId: created.id,
        metadata: {
          company: created.company,
          title: created.title,
          role: created.role,
          timeframe: created.timeframe,
          fileKey: created.fileKey,
          visibility: created.visibility,
        },
        ipAddress: ipAddress ?? null,
      },
      tx,
    );

    return serializeCompanyPack(created);
  });
}

export async function updateAdminCompanyPack(
  packId: string,
  input: UpdateCompanyPackInput,
  actorId: string,
  ipAddress?: string,
) {
  const existing = await prisma.companyPack.findUnique({
    where: { id: packId },
    select: { id: true, title: true, company: true },
  });
  if (!existing) throw new NotFoundError('Company pack not found');

  return prisma.$transaction(async (tx) => {
    const updated = await tx.companyPack.update({
      where: { id: packId },
      data: {
        ...(input.company !== undefined
          ? { company: input.company.trim(), companySlug: toCompanySlug(input.company) || 'general' }
          : {}),
        ...(input.title !== undefined ? { title: input.title.trim() } : {}),
        ...(input.description !== undefined ? { description: input.description.trim() } : {}),
        ...(input.role !== undefined ? { role: input.role.trim() } : {}),
        ...(input.timeframe !== undefined ? { timeframe: input.timeframe.trim() } : {}),
        ...(input.difficulty !== undefined ? { difficulty: input.difficulty } : {}),
        ...(input.questionCount !== undefined ? { questionCount: input.questionCount } : {}),
        ...(input.visibility !== undefined ? { visibility: input.visibility } : {}),
      },
      include: {
        user: { select: { id: true, username: true } },
      },
    });

    await recordAdminAuditLog(
      {
        actorId,
        action: 'COMPANY_PACK_UPDATED',
        targetType: 'CompanyPack',
        targetId: packId,
        metadata: { title: existing.title, company: existing.company, changes: input },
        ipAddress: ipAddress ?? null,
      },
      tx,
    );

    return serializeCompanyPack(updated);
  });
}

export async function deleteAdminCompanyPack(
  packId: string,
  actorId: string,
  ipAddress?: string,
) {
  const existing = await prisma.companyPack.findUnique({
    where: { id: packId },
    select: { id: true, title: true, company: true, fileKey: true },
  });
  if (!existing) throw new NotFoundError('Company pack not found');

  await prisma.$transaction(async (tx) => {
    await recordAdminAuditLog(
      {
        actorId,
        action: 'COMPANY_PACK_DELETED',
        targetType: 'CompanyPack',
        targetId: packId,
        metadata: { title: existing.title, company: existing.company, fileKey: existing.fileKey },
        ipAddress: ipAddress ?? null,
      },
      tx,
    );
    await tx.companyPack.delete({ where: { id: packId } });
  });

  await deleteUploadThingFileByKey(existing.fileKey);

  return { deleted: true, id: packId };
}

export async function getPublicCompanyPackDownloadUrl(packId: string): Promise<string> {
  const pack = await prisma.companyPack.findFirst({
    where: { id: packId, visibility: 'PUBLIC' },
    select: { fileUrl: true },
  });
  if (!pack) throw new NotFoundError('Company pack not found');
  return pack.fileUrl;
}

export async function incrementPublicCompanyPackDownloadCount(packId: string): Promise<{
  id: string;
  downloadCount: number;
  fileUrl: string;
}> {
  const existing = await prisma.companyPack.findFirst({
    where: { id: packId, visibility: 'PUBLIC' },
    select: { id: true },
  });
  if (!existing) {
    throw new NotFoundError('Company pack not found');
  }

  const updated = await prisma.companyPack.update({
    where: { id: existing.id },
    data: { downloadCount: { increment: 1 } },
    select: { id: true, downloadCount: true, fileUrl: true },
  });

  return {
    id: updated.id,
    downloadCount: updated.downloadCount,
    fileUrl: updated.fileUrl,
  };
}
