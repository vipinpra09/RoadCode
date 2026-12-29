import { COMPANY_CATEGORIES } from '@roadcode/shared';
import { Prisma } from '@prisma/client';
import { toCompanySlug, type Difficulty, type UpdateCompanyPackInput } from '@roadcode/shared';
import { prisma } from '../db/prisma.js';
import { NotFoundError } from '../utils/errors.js';
import { recordAdminAuditLog } from './admin/audit.service.js';
import { makeUploadThingFilePrivate, retainUploadedFile } from './uploadthing.service.js';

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
    fileKey: '',
    fileUrl: `/api/v1/admin/company-packs/${row.id}/download`,
    mimeType: row.mimeType || 'application/pdf',
    sizeBytes: row.sizeBytes,
    downloadCount: row.downloadCount ?? 0,
    visibility: row.visibility,
    ownerUsername: row.user?.username ?? 'RoadCode',
    createdAt: row.createdAt instanceof Date ? row.createdAt.toISOString() : String(row.createdAt),
    updatedAt: row.updatedAt instanceof Date ? row.updatedAt.toISOString() : String(row.updatedAt),
  };
}

export async function listPublicCompanies() {
  const groups = await prisma.companyPack.groupBy({
    by: ['companySlug'],
    where: { visibility: 'PUBLIC' },
    _min: { company: true },
    _count: { _all: true },
  });
  return groups.map((group) => ({
    slug: group.companySlug,
    name: group._min.company ?? group.companySlug,
    count: group._count._all,
  })).sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));
}

export async function listPublicCompanyPacks(
  opts: {
    page?: number;
    limit?: number;
    search?: string;
    company?: string;
    companyGroup?: string;
    role?: string;
    timeframe?: string;
    difficulty?: string;
  } = {},
) {
  const company = opts.company?.trim();
  const role = opts.role?.trim();
  const timeframe = opts.timeframe?.trim();
  const difficulty = opts.difficulty?.trim().toUpperCase();
  const q = opts.search?.trim();

  const limit = Math.min(100, Math.max(1, Math.trunc(opts.limit || 24)));
  const skip = (Math.min(10_000, Math.max(1, Math.trunc(opts.page || 1))) - 1) * limit;

  const where: Prisma.CompanyPackWhereInput = { visibility: 'PUBLIC' };

  if (company && company.toUpperCase() !== 'ALL') {
    where.companySlug = toCompanySlug(company);
  } else if (opts.companyGroup) {
    const group = COMPANY_CATEGORIES.find((category) => category.name === opts.companyGroup);
    if (group) where.companySlug = { in: group.companies.map(toCompanySlug) };
  }
  if (role && role.toUpperCase() !== 'ALL') {
    where.role = { equals: role, mode: 'insensitive' };
  }
  if (timeframe && timeframe.toUpperCase() !== 'ALL') {
    where.timeframe = { equals: timeframe, mode: 'insensitive' };
  }
  if (
    difficulty &&
    ['BEGINNER', 'INTERMEDIATE', 'ADVANCED', 'EXPERT'].includes(difficulty)
  ) {
    where.difficulty = difficulty as Difficulty;
  }

  if (q) {
    where.OR = [
      { company: { contains: q, mode: 'insensitive' } },
      { title: { contains: q, mode: 'insensitive' } },
      { description: { contains: q, mode: 'insensitive' } },
      { role: { contains: q, mode: 'insensitive' } },
      { fileName: { contains: q, mode: 'insensitive' } },
    ];
  }

  if (process.env.NODE_ENV !== 'test' && typeof prisma.$queryRaw === 'function') {
    const conditions: Prisma.Sql[] = [Prisma.sql`cp."visibility" = 'PUBLIC'`];
    if (company && company.toUpperCase() !== 'ALL') {
      conditions.push(Prisma.sql`cp."companySlug" = ${toCompanySlug(company)}`);
    } else if (opts.companyGroup) {
      const group = COMPANY_CATEGORIES.find((category) => category.name === opts.companyGroup);
      if (group && group.companies.length > 0) {
        const slugs = group.companies.map((c) => Prisma.sql`${toCompanySlug(c)}`);
        conditions.push(Prisma.sql`cp."companySlug" IN (${Prisma.join(slugs)})`);
      }
    }
    if (role && role.toUpperCase() !== 'ALL') {
      conditions.push(Prisma.sql`LOWER(cp."role") = LOWER(${role})`);
    }
    if (timeframe && timeframe.toUpperCase() !== 'ALL') {
      conditions.push(Prisma.sql`LOWER(cp."timeframe") = LOWER(${timeframe})`);
    }
    if (
      difficulty &&
      ['BEGINNER', 'INTERMEDIATE', 'ADVANCED', 'EXPERT'].includes(difficulty)
    ) {
      conditions.push(Prisma.sql`cp."difficulty"::text = ${difficulty}`);
    }
    if (q) {
      const like = `%${q.replace(/[\\%_]/g, '\\$&')}%`;
      conditions.push(
        Prisma.sql`(cp."company" ILIKE ${like} ESCAPE '\\' OR cp."title" ILIKE ${like} ESCAPE '\\' OR cp."description" ILIKE ${like} ESCAPE '\\' OR cp."role" ILIKE ${like} ESCAPE '\\' OR cp."fileName" ILIKE ${like} ESCAPE '\\')`,
      );
    }

    type PublicPackRow = {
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
      createdAt: Date;
      updatedAt: Date;
      ownerId: string;
      ownerUsername: string;
    };

    const rawRows = await prisma.$queryRaw<PublicPackRow[]>`
      SELECT
        cp."id",
        cp."company",
        cp."companySlug",
        cp."title",
        cp."description",
        cp."role",
        cp."timeframe",
        cp."difficulty"::text AS "difficulty",
        cp."questionCount",
        cp."fileName",
        cp."fileKey",
        cp."fileUrl",
        cp."mimeType",
        cp."sizeBytes",
        cp."downloadCount",
        cp."visibility"::text AS "visibility",
        cp."createdAt",
        cp."updatedAt",
        u."id" AS "ownerId",
        u."username" AS "ownerUsername"
      FROM "CompanyPack" cp
      INNER JOIN "User" u ON u."id" = cp."userId"
      WHERE ${Prisma.join(conditions, ' AND ')}
      ORDER BY cp."downloadCount" DESC, cp."createdAt" DESC, cp."id" DESC
      LIMIT ${limit} OFFSET ${skip}
    `;

    return rawRows.map((row) => ({
      ...serializeCompanyPack({
        ...row,
        user: { id: row.ownerId, username: row.ownerUsername },
      }),
      fileUrl: `/api/v1/company-packs/public/${row.id}/download`,
    }));
  }

  const rows = await prisma.companyPack.findMany({
    where,
    orderBy: [{ downloadCount: 'desc' }, { createdAt: 'desc' }, { id: 'desc' }],
    skip,
    take: limit,
    select: {
      id: true,
      company: true,
      companySlug: true,
      title: true,
      description: true,
      role: true,
      timeframe: true,
      difficulty: true,
      questionCount: true,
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

  return rows.map((row) => ({
    ...serializeCompanyPack(row),
    fileUrl: `/api/v1/company-packs/public/${row.id}/download`,
  }));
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
    uploadId: string;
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

    await retainUploadedFile(tx, input.uploadId);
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
    select: { id: true, title: true, fileKey: true, visibility: true, company: true },
  });
  if (!existing) throw new NotFoundError('Company pack not found');

  if (input.visibility === 'PRIVATE' && existing.visibility === 'PUBLIC') {
    await makeUploadThingFilePrivate(existing.fileKey);
  }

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


  return { deleted: true, id: packId };
}

export async function getCompanyPackDownload(id: string, publicOnly = true) {
  const file = await prisma.companyPack.findFirst({
    where: { id, ...(publicOnly ? { visibility: 'PUBLIC' } : {}) },
    select: { fileKey: true, fileName: true, mimeType: true, sizeBytes: true },
  });
  if (!file) throw new NotFoundError('File not found');
  return file;
}

export function recordPublicCompanyPackDownload(id: string) {
  return prisma.companyPack.updateMany({
    where: { id, visibility: 'PUBLIC' },
    data: { downloadCount: { increment: 1 } },
  });
}
