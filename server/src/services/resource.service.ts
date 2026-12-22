import type { CreateResourceInput, UpdateResourceInput } from '@roadcode/shared';
import { Prisma } from '@prisma/client';
import { env } from '../config/env.js';
import { prisma } from '../db/prisma.js';
import { AppError, ForbiddenError, NotFoundError } from '../utils/errors.js';
import { hasUnlimitedUserQuotas } from '../utils/quotas.js';
import { getPlatformSettings } from './admin/settings.service.js';
import { CURATED_PUBLIC_RESOURCES } from './curated-resources.js';

export async function listResources(
  userId: string,
  opts: {
    scope?: 'mine' | 'public';
    search?: string;
    type?: string;
    roadmapId?: string;
    topicId?: string;
    page?: number;
    limit?: number;
  },
) {
  const scope = opts.scope === 'public' ? 'public' : 'mine';
  const page = Math.min(10000, Math.max(1, Math.floor(Number(opts.page) || 1)));
  const limit = Math.min(200, Math.max(1, Math.floor(Number(opts.limit) || 100)));
  const skip = (page - 1) * limit;

  const where: Record<string, unknown> =
    scope === 'public'
      ? {
          visibility: 'PUBLIC',
          moderationStatus: { in: ['NONE', 'APPROVED'] },
        }
      : { userId };

  if (opts.type && opts.type !== 'ALL') {
    if (
      ['DOCUMENTATION', 'YOUTUBE', 'COURSE', 'ARTICLE', 'GITHUB', 'BOOK', 'OTHER'].includes(
        opts.type,
      )
    ) {
      where.type = opts.type;
    } else {
      throw new AppError(
        `Invalid resource type filter: ${opts.type}`,
        400,
        'INVALID_RESOURCE_TYPE',
      );
    }
  }
  if (opts.roadmapId) where.roadmapId = opts.roadmapId;
  if (opts.topicId) where.topicId = opts.topicId;

  if (opts.search?.trim()) {
    where.OR = [
      { title: { contains: opts.search.trim(), mode: 'insensitive' } },
      { description: { contains: opts.search.trim(), mode: 'insensitive' } },
      ...(scope === 'mine'
        ? [{ notes: { contains: opts.search.trim(), mode: 'insensitive' } }]
        : []),
    ];
  }

  const rows = await prisma.resource.findMany({
    where,
    orderBy: { createdAt: 'desc' },
    skip,
    take: limit,
    include: {
      user: { select: { id: true, username: true } },
      roadmap: { select: { id: true, title: true } },
      topic: { select: { id: true, title: true } },
    },
  });

  const mapped = rows.map((r) => ({
    ...r,
    notes: r.userId === userId ? r.notes : '',
    ownerUsername: r.user?.username ?? 'Learner',
    isOwner: r.userId === userId,
  }));

  if (scope === 'public' && !opts.roadmapId && !opts.topicId) {
    const q = opts.search?.trim().toLowerCase();
    const curated = CURATED_PUBLIC_RESOURCES.filter((item) => {
      if (opts.type && opts.type !== 'ALL' && item.type !== opts.type) return false;
      if (q) {
        return item.title.toLowerCase().includes(q) || item.description.toLowerCase().includes(q);
      }
      return true;
    });
    return [...mapped, ...curated];
  }

  return mapped;
}

export async function createResource(userId: string, input: CreateResourceInput) {
  const { settings } = await getPlatformSettings();
  if (!settings.allowResourceSubmissions) {
    throw new ForbiddenError(
      'Resource submissions are currently disabled by an administrator.',
      'RESOURCE_SUBMISSIONS_DISABLED',
    );
  }
  if (input.roadmapId) {
    const rm = await prisma.roadmap.findUnique({
      where: { id: input.roadmapId },
      select: { userId: true },
    });
    if (!rm) throw new NotFoundError('Roadmap not found');
    if (rm.userId !== userId) throw new ForbiddenError('Access denied');
  }

  if (input.topicId) {
    const topic = await prisma.topic.findUnique({
      where: { id: input.topicId },
      select: { userId: true },
    });
    if (!topic) throw new NotFoundError('Topic not found');
    if (topic.userId !== userId) throw new ForbiddenError('Access denied');
  }

  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { role: true, username: true },
  });
  const unlimited = hasUnlimitedUserQuotas(user);

  return prisma.$transaction(
    async (tx) => {
      if (!unlimited) {
        const existingCount = await tx.resource.count({ where: { userId } });
        if (existingCount >= env.maxResourcesPerUser) {
          throw new AppError(
            `Maximum limit of ${env.maxResourcesPerUser} resources reached`,
            400,
            'RESOURCE_LIMIT_REACHED',
          );
        }
      }

      return tx.resource.create({
        data: {
          userId,
          roadmapId: input.roadmapId ?? null,
          topicId: input.topicId ?? null,
          title: input.title,
          url: input.url ? input.url : null,
          description: input.description ?? '',
          type: input.type,
          visibility: input.visibility ?? 'PRIVATE',
          notes: input.notes ?? '',
          verified: false,
        },
        include: {
          roadmap: { select: { id: true, title: true } },
          topic: { select: { id: true, title: true } },
        },
      });
    },
    { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
  );
}

export async function updateResource(
  resourceId: string,
  userId: string,
  input: UpdateResourceInput,
) {
  const existing = await prisma.resource.findUnique({
    where: { id: resourceId },
    select: { id: true, userId: true },
  });
  if (!existing) throw new NotFoundError('Resource not found');
  if (existing.userId !== userId) throw new ForbiddenError('Access denied');

  if (input.roadmapId) {
    const rm = await prisma.roadmap.findUnique({
      where: { id: input.roadmapId },
      select: { userId: true },
    });
    if (!rm) throw new NotFoundError('Roadmap not found');
    if (rm.userId !== userId) throw new ForbiddenError('Access denied');
  }

  if (input.topicId) {
    const topic = await prisma.topic.findUnique({
      where: { id: input.topicId },
      select: { userId: true },
    });
    if (!topic) throw new NotFoundError('Topic not found');
    if (topic.userId !== userId) throw new ForbiddenError('Access denied');
  }

  return prisma.resource.update({
    where: { id: resourceId },
    data: {
      ...(input.title !== undefined ? { title: input.title } : {}),
      ...(input.url !== undefined ? { url: input.url || null } : {}),
      ...(input.description !== undefined ? { description: input.description } : {}),
      ...(input.type !== undefined ? { type: input.type } : {}),
      ...(input.visibility !== undefined ? { visibility: input.visibility } : {}),
      ...(input.roadmapId !== undefined ? { roadmapId: input.roadmapId } : {}),
      ...(input.topicId !== undefined ? { topicId: input.topicId } : {}),
      ...(input.notes !== undefined ? { notes: input.notes } : {}),
    },
    include: {
      roadmap: { select: { id: true, title: true } },
      topic: { select: { id: true, title: true } },
    },
  });
}

export async function deleteResource(resourceId: string, userId: string): Promise<void> {
  const existing = await prisma.resource.findUnique({
    where: { id: resourceId },
    select: { id: true, userId: true },
  });
  if (!existing) throw new NotFoundError('Resource not found');
  if (existing.userId !== userId) throw new ForbiddenError('Access denied');

  await prisma.resource.delete({ where: { id: resourceId } });
}

export async function clonePublicResource(resourceId: string, userId: string) {
  const curated = CURATED_PUBLIC_RESOURCES.find((r) => r.id === resourceId);
  const source =
    curated ??
    (await prisma.resource.findUnique({
      where: { id: resourceId },
    }));
  if (!source) throw new NotFoundError('Resource not found');
  const modStatus = 'moderationStatus' in source ? source.moderationStatus : 'APPROVED';
  if (
    source.userId !== userId &&
    (source.visibility !== 'PUBLIC' ||
      ['REJECTED', 'REPORTED', 'PENDING_REVIEW'].includes(String(modStatus ?? 'NONE')))
  ) {
    throw new ForbiddenError('Cannot clone this resource');
  }

  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { role: true, username: true },
  });
  const unlimited = hasUnlimitedUserQuotas(user);

  return prisma.$transaction(
    async (tx) => {
      if (!unlimited) {
        const existingCount = await tx.resource.count({ where: { userId } });
        if (existingCount >= env.maxResourcesPerUser) {
          throw new AppError(
            `Maximum limit of ${env.maxResourcesPerUser} resources reached`,
            400,
            'RESOURCE_LIMIT_REACHED',
          );
        }
      }

      return tx.resource.create({
        data: {
          userId,
          roadmapId: null,
          topicId: null,
          title: source.title,
          url: source.url,
          description: source.description,
          type: source.type,
          visibility: 'PRIVATE',
          notes: '',
          verified: source.verified,
        },
        include: {
          roadmap: { select: { id: true, title: true } },
          topic: { select: { id: true, title: true } },
        },
      });
    },
    { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
  );
}
