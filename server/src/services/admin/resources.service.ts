import type { Prisma } from '@prisma/client';
import { prisma } from '../../db/prisma.js';
import { NotFoundError } from '../../utils/errors.js';
import { recordAdminAuditLog } from './audit.service.js';

export async function listAdminResources(opts: {
  page?: number;
  limit?: number;
  search?: string;
  type?: string;
  visibility?: string;
  moderationStatus?: string;
}) {
  const page = Math.min(10000, Math.max(1, Math.floor(Number(opts.page) || 1)));
  const limit = Math.min(100, Math.max(1, Math.floor(Number(opts.limit) || 20)));
  const skip = (page - 1) * limit;

  const where: Prisma.ResourceWhereInput = {};
  if (opts.visibility === 'PUBLIC' || opts.visibility === 'PRIVATE') {
    where.visibility = opts.visibility;
  }
  if (
    opts.type &&
    ['DOCUMENTATION', 'YOUTUBE', 'COURSE', 'ARTICLE', 'GITHUB', 'BOOK', 'OTHER'].includes(opts.type)
  ) {
    where.type = opts.type as Prisma.EnumResourceTypeFilter;
  }
  if (
    opts.moderationStatus &&
    ['NONE', 'PENDING_REVIEW', 'APPROVED', 'REJECTED', 'REPORTED'].includes(opts.moderationStatus)
  ) {
    where.moderationStatus = opts.moderationStatus as Prisma.EnumModerationStatusFilter;
  }
  if (opts.search?.trim()) {
    const q = opts.search.trim();
    where.OR = [
      { title: { contains: q, mode: 'insensitive' } },
      { url: { contains: q, mode: 'insensitive' } },
      { user: { username: { contains: q, mode: 'insensitive' } } },
    ];
  }

  const [total, items] = await Promise.all([
    prisma.resource.count({ where }),
    prisma.resource.findMany({
      where,
      skip,
      take: limit,
      orderBy: { createdAt: 'desc' },
      include: {
        user: { select: { id: true, username: true } },
        roadmap: { select: { id: true, title: true } },
      },
    }),
  ]);

  return {
    items,
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / limit)),
    },
  };
}

export async function moderateAdminResource(
  resourceId: string,
  input: {
    moderationStatus?: 'NONE' | 'PENDING_REVIEW' | 'APPROVED' | 'REJECTED' | 'REPORTED';
    moderationReason?: string;
    visibility?: 'PUBLIC' | 'PRIVATE';
    verified?: boolean;
  },
  actorId: string,
  ipAddress?: string,
) {
  const existing = await prisma.resource.findUnique({
    where: { id: resourceId },
    select: { id: true, title: true, visibility: true, moderationStatus: true },
  });
  if (!existing) throw new NotFoundError('Resource not found');

  return prisma.$transaction(async (tx) => {
    const updated = await tx.resource.update({
      where: { id: resourceId },
      data: {
        ...(input.moderationStatus !== undefined
          ? {
              moderationStatus: input.moderationStatus,
              moderatedAt: new Date(),
              moderatedById: actorId,
            }
          : {}),
        ...(input.moderationReason !== undefined
          ? { moderationReason: input.moderationReason }
          : {}),
        ...(input.visibility !== undefined ? { visibility: input.visibility } : {}),
        ...(input.verified !== undefined ? { verified: input.verified } : {}),
      },
    });

    await recordAdminAuditLog(
      {
        actorId,
        action: 'RESOURCE_MODERATED',
        targetType: 'Resource',
        targetId: resourceId,
        metadata: { title: existing.title, changes: input },
        ipAddress: ipAddress ?? null,
      },
      tx,
    );

    return updated;
  });
}

export async function updateAdminResource(
  resourceId: string,
  input: {
    title?: string;
    url?: string | null;
    description?: string;
    type?: 'DOCUMENTATION' | 'YOUTUBE' | 'COURSE' | 'ARTICLE' | 'GITHUB' | 'BOOK' | 'OTHER';
    visibility?: 'PUBLIC' | 'PRIVATE';
    verified?: boolean;
  },
  actorId: string,
  ipAddress?: string,
) {
  const existing = await prisma.resource.findUnique({
    where: { id: resourceId },
    select: { id: true, title: true, url: true, description: true, type: true, verified: true },
  });
  if (!existing) throw new NotFoundError('Resource not found');

  const materialChanged =
    (input.title !== undefined && input.title !== existing.title) ||
    (input.url !== undefined && input.url !== existing.url) ||
    (input.description !== undefined && input.description !== existing.description) ||
    (input.type !== undefined && input.type !== existing.type);

  const nextVerified =
    input.verified !== undefined
      ? input.verified
      : materialChanged
        ? false
        : undefined;

  return prisma.$transaction(async (tx) => {
    const updated = await tx.resource.update({
      where: { id: resourceId },
      data: {
        ...(input.title !== undefined ? { title: input.title } : {}),
        ...(input.url !== undefined ? { url: input.url } : {}),
        ...(input.description !== undefined ? { description: input.description } : {}),
        ...(input.type !== undefined ? { type: input.type } : {}),
        ...(input.visibility !== undefined ? { visibility: input.visibility } : {}),
        ...(nextVerified !== undefined ? { verified: nextVerified } : {}),
      },
    });

    await recordAdminAuditLog(
      {
        actorId,
        action: 'RESOURCE_UPDATED',
        targetType: 'Resource',
        targetId: resourceId,
        metadata: { title: existing.title, changes: input },
        ipAddress: ipAddress ?? null,
      },
      tx,
    );

    return updated;
  });
}

export async function deleteAdminResource(
  resourceId: string,
  actorId: string,
  ipAddress?: string,
) {
  const existing = await prisma.resource.findUnique({
    where: { id: resourceId },
    select: { id: true, title: true },
  });
  if (!existing) throw new NotFoundError('Resource not found');

  await prisma.$transaction(async (tx) => {
    await recordAdminAuditLog(
      {
        actorId,
        action: 'RESOURCE_DELETED',
        targetType: 'Resource',
        targetId: resourceId,
        metadata: { title: existing.title },
        ipAddress: ipAddress ?? null,
      },
      tx,
    );
    await tx.resource.delete({ where: { id: resourceId } });
  });

  return { deleted: true, id: resourceId };
}

export async function createAdminResource(
  input: {
    title: string;
    url?: string | null;
    description?: string;
    type?: 'DOCUMENTATION' | 'YOUTUBE' | 'COURSE' | 'ARTICLE' | 'GITHUB' | 'BOOK' | 'OTHER';
    visibility?: 'PUBLIC' | 'PRIVATE';
    verified?: boolean;
    roadmapId?: string | null;
  },
  actorId: string,
  ipAddress?: string,
) {
  return prisma.$transaction(async (tx) => {
    if (input.roadmapId) {
      const rm = await tx.roadmap.findUnique({
        where: { id: input.roadmapId },
        select: { id: true },
      });
      if (!rm) {
        throw new NotFoundError('Referenced roadmap not found');
      }
    }

    const created = await tx.resource.create({
      data: {
        userId: actorId,
        title: input.title,
        url: input.url?.trim() || null,
        description: input.description ?? '',
        type: input.type ?? 'OTHER',
        visibility: input.visibility ?? 'PUBLIC',
        verified: input.verified ?? true,
        roadmapId: input.roadmapId ?? null,
        moderationStatus: 'APPROVED',
        moderatedAt: new Date(),
        moderatedById: actorId,
      },
      include: {
        user: { select: { id: true, username: true } },
        roadmap: { select: { id: true, title: true } },
      },
    });

    await recordAdminAuditLog(
      {
        actorId,
        action: 'RESOURCE_CREATED',
        targetType: 'Resource',
        targetId: created.id,
        metadata: {
          title: created.title,
          visibility: created.visibility,
          type: created.type,
        },
        ipAddress: ipAddress ?? null,
      },
      tx,
    );

    return created;
  });
}

export async function bulkDeleteAdminResources(
  ids: string[],
  actorId: string,
  ipAddress?: string,
) {
  return prisma.$transaction(async (tx) => {
    const result = await tx.resource.deleteMany({
      where: { id: { in: ids } },
    });

    await recordAdminAuditLog(
      {
        actorId,
        action: 'RESOURCES_BULK_DELETED',
        targetType: 'Resource',
        targetId: ids[0] ?? 'bulk',
        metadata: { count: result.count, ids },
        ipAddress: ipAddress ?? null,
      },
      tx,
    );

    return { deletedCount: result.count };
  });
}
