import type { CreateResourceInput, UpdateResourceInput } from '@roadcode/shared';
import { Prisma } from '@prisma/client';
import { env } from '../config/env.js';
import { prisma } from '../db/prisma.js';
import { AppError, ForbiddenError, NotFoundError } from '../utils/errors.js';
import { publicRoadmapWhere } from '../utils/publicRoadmap.js';
import { hasUnlimitedUserQuotas } from '../utils/quotas.js';
import { getPlatformSettings } from './admin/settings.service.js';
import { lockUserQuotaRow } from './roadmap.service.js';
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
  if (scope === 'public' && (opts.roadmapId || opts.topicId)) {
    where.AND = [
      ...(opts.roadmapId ? [{ roadmap: publicRoadmapWhere }] : []),
      ...(opts.topicId ? [{ topic: { roadmap: publicRoadmapWhere } }] : []),
    ];
  }

  if (opts.search?.trim()) {
    where.OR = [
      { title: { contains: opts.search.trim(), mode: 'insensitive' } },
      { description: { contains: opts.search.trim(), mode: 'insensitive' } },
      ...(scope === 'mine'
        ? [{ notes: { contains: opts.search.trim(), mode: 'insensitive' } }]
        : []),
    ];
  }

  if (scope === 'public') {
    const q = opts.search?.trim().toLowerCase();
    const curated = opts.roadmapId || opts.topicId ? [] : CURATED_PUBLIC_RESOURCES.filter((item) => {
      if (opts.type && opts.type !== 'ALL' && item.type !== opts.type) return false;
      return !q || item.title.toLowerCase().includes(q) || item.description.toLowerCase().includes(q);
    });
    const curatedPage = curated.slice(skip, skip + limit);
    const remaining = limit - curatedPage.length;
    if (!remaining) return curatedPage;

    const dbSkip = Math.max(0, skip - curated.length);
    if (typeof prisma.$queryRaw === 'function') {
      const conditions: Prisma.Sql[] = [
        Prisma.sql`res."visibility" = 'PUBLIC'`,
        Prisma.sql`res."moderationStatus" IN ('NONE', 'APPROVED')`,
      ];
      if (opts.type && opts.type !== 'ALL') {
        conditions.push(Prisma.sql`res."type"::text = ${opts.type}`);
      }
      if (opts.roadmapId) {
        conditions.push(Prisma.sql`res."roadmapId" = ${opts.roadmapId}::uuid`);
        conditions.push(
          Prisma.sql`EXISTS (SELECT 1 FROM "Roadmap" rm WHERE rm."id" = res."roadmapId" AND rm."visibility" = 'PUBLIC' AND rm."moderationStatus" IN ('NONE', 'APPROVED') AND rm."status" IN ('ACTIVE', 'COMPLETED', 'PAUSED'))`,
        );
      }
      if (opts.topicId) {
        conditions.push(Prisma.sql`res."topicId" = ${opts.topicId}::uuid`);
        conditions.push(
          Prisma.sql`EXISTS (SELECT 1 FROM "Topic" tp INNER JOIN "Roadmap" rm ON rm."id" = tp."roadmapId" WHERE tp."id" = res."topicId" AND rm."visibility" = 'PUBLIC' AND rm."moderationStatus" IN ('NONE', 'APPROVED') AND rm."status" IN ('ACTIVE', 'COMPLETED', 'PAUSED'))`,
        );
      }
      if (opts.search?.trim()) {
        const like = `%${opts.search.trim().replace(/[\\%_]/g, '\\$&')}%`;
        conditions.push(
          Prisma.sql`(res."title" ILIKE ${like} ESCAPE '\\' OR res."description" ILIKE ${like} ESCAPE '\\')`,
        );
      }

      type PublicResourceRow = {
        id: string;
        title: string;
        url: string | null;
        description: string;
        type: string;
        visibility: string;
        verified: boolean;
        createdAt: Date;
        updatedAt: Date;
        userId: string;
        ownerUsername: string;
      };
      const rawRows = await prisma.$queryRaw<PublicResourceRow[]>`
        SELECT
          res."id",
          res."title",
          res."url",
          res."description",
          res."type"::text AS "type",
          res."visibility"::text AS "visibility",
          res."verified",
          res."createdAt",
          res."updatedAt",
          res."userId",
          u."username" AS "ownerUsername"
        FROM "Resource" res
        INNER JOIN "User" u ON u."id" = res."userId"
        WHERE ${Prisma.join(conditions, ' AND ')}
        ORDER BY res."createdAt" DESC, res."id" DESC
        LIMIT ${remaining} OFFSET ${dbSkip}
      `;
      return [
        ...curatedPage,
        ...rawRows.map(({ userId: ownerId, ownerUsername, ...resource }) => ({
          ...resource,
          ownerUsername: ownerUsername ?? 'Learner',
          isOwner: ownerId === userId,
        })),
      ];
    }

    const rows = await prisma.resource.findMany({
      where,
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      skip: dbSkip,
      take: remaining,
      select: {
        id: true, title: true, url: true, description: true, type: true,
        visibility: true, verified: true, createdAt: true, updatedAt: true,
        userId: true, user: { select: { username: true } },
      },
    });
    return [
      ...curatedPage,
      ...rows.map(({ user, userId: ownerId, ...resource }) => ({
        ...resource,
        ownerUsername: user?.username ?? 'Learner',
        isOwner: ownerId === userId,
      })),
    ];
  }

  const rows = await prisma.resource.findMany({
    where,
    orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
    skip,
    take: limit,
    include: {
      user: { select: { username: true } },
      roadmap: { select: { id: true, title: true } },
      topic: { select: { id: true, title: true } },
    },
  });

  return rows.map(({ user, ...resource }) => ({
    ...resource,
    ownerUsername: user?.username ?? 'Learner',
    isOwner: true,
  }));
}

async function resolveResourceRoadmap(userId: string, roadmapId: string | null, topicId: string | null) {
  if (topicId) {
    const topic = await prisma.topic.findUnique({
      where: { id: topicId },
      select: { userId: true, roadmapId: true },
    });
    if (!topic) throw new NotFoundError('Topic not found');
    if (topic.userId !== userId) throw new ForbiddenError('Access denied');
    if (roadmapId && roadmapId !== topic.roadmapId) {
      throw new AppError('The topic belongs to a different roadmap.', 400, 'INVALID_REFERENCE');
    }
    return topic.roadmapId;
  }
  if (roadmapId) {
    const roadmap = await prisma.roadmap.findUnique({
      where: { id: roadmapId },
      select: { userId: true },
    });
    if (!roadmap) throw new NotFoundError('Roadmap not found');
    if (roadmap.userId !== userId) throw new ForbiddenError('Access denied');
  }
  return roadmapId;
}

export async function createResource(userId: string, input: CreateResourceInput) {
  const { settings } = await getPlatformSettings();
  if (!settings.allowResourceSubmissions) {
    throw new ForbiddenError(
      'Resource submissions are currently disabled by an administrator.',
      'RESOURCE_SUBMISSIONS_DISABLED',
    );
  }
  const roadmapId = await resolveResourceRoadmap(userId, input.roadmapId ?? null, input.topicId ?? null);

  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { role: true, username: true },
  });
  const unlimited = hasUnlimitedUserQuotas(user);

  return prisma.$transaction(
    async (tx) => {
      await lockUserQuotaRow(tx, userId);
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
          roadmapId,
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
    { isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted },
  );
}

export async function updateResource(
  resourceId: string,
  userId: string,
  input: UpdateResourceInput,
) {
  const existing = await prisma.resource.findUnique({
    where: { id: resourceId },
  });
  if (!existing) throw new NotFoundError('Resource not found');
  if (existing.userId !== userId) throw new ForbiddenError('Access denied');

  const linksChanged = input.roadmapId !== undefined || input.topicId !== undefined;
  const roadmapId = linksChanged
    ? await resolveResourceRoadmap(
        userId,
        input.roadmapId !== undefined ? input.roadmapId : input.topicId ? null : existing.roadmapId,
        input.topicId !== undefined ? input.topicId : existing.topicId,
      )
    : existing.roadmapId;

  const nextUrl = input.url !== undefined ? input.url?.trim() || null : existing.url;
  const nextTitle = input.title !== undefined ? input.title : existing.title;
  const nextDescription =
    input.description !== undefined ? input.description : existing.description;
  const nextType = input.type !== undefined ? input.type : existing.type;
  const nextVisibility = input.visibility !== undefined ? input.visibility : existing.visibility;

  const materialChanged =
    nextUrl !== existing.url ||
    nextTitle !== existing.title ||
    nextDescription !== existing.description ||
    nextType !== existing.type;
  const becomingPublic = nextVisibility === 'PUBLIC' && existing.visibility !== 'PUBLIC';

  let moderationUpdate: {
    verified?: boolean;
    moderationStatus?: 'NONE' | 'PENDING_REVIEW';
    moderationReason?: string;
    moderatedAt?: Date | null;
    moderatedById?: string | null;
  } = {};

  if (materialChanged) {
    moderationUpdate.verified = false;
  }

  const needsSettingsCheck =
    nextVisibility === 'PUBLIC' &&
    existing.moderationStatus === 'NONE' &&
    (materialChanged || becomingPublic);
  const moderationRequired = needsSettingsCheck
    ? (await getPlatformSettings()).settings.requireModerationForPublicRoadmaps
    : false;

  if (materialChanged && existing.moderationStatus === 'APPROVED') {
    moderationUpdate = {
      ...moderationUpdate,
      moderationStatus: nextVisibility === 'PUBLIC' ? 'PENDING_REVIEW' : 'NONE',
      moderationReason: '',
      moderatedAt: null,
      moderatedById: null,
    };
  } else if (
    nextVisibility === 'PUBLIC' &&
    ((materialChanged && existing.verified && existing.moderationStatus === 'NONE') ||
      (existing.moderationStatus === 'NONE' && moderationRequired))
  ) {
    moderationUpdate = {
      ...moderationUpdate,
      moderationStatus: 'PENDING_REVIEW',
      moderationReason: '',
      moderatedAt: null,
      moderatedById: null,
    };
  }

  return prisma.resource.update({
    where: { id: resourceId },
    data: {
      ...(input.title !== undefined ? { title: nextTitle } : {}),
      ...(input.url !== undefined ? { url: nextUrl } : {}),
      ...(input.description !== undefined ? { description: nextDescription } : {}),
      ...(input.type !== undefined ? { type: nextType } : {}),
      ...(input.visibility !== undefined ? { visibility: nextVisibility } : {}),
      ...(linksChanged ? { roadmapId } : {}),
      ...(input.topicId !== undefined ? { topicId: input.topicId } : {}),
      ...(input.notes !== undefined ? { notes: input.notes } : {}),
      ...moderationUpdate,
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

  const { settings } = await getPlatformSettings();
  if (!settings.allowResourceSubmissions &&
      (source.visibility !== 'PUBLIC' || ['REJECTED', 'REPORTED', 'PENDING_REVIEW'].includes(String(modStatus ?? 'NONE')))) {
    throw new ForbiddenError('Resource submissions are disabled.', 'RESOURCE_SUBMISSIONS_DISABLED');
  }

  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { role: true, username: true },
  });
  const unlimited = hasUnlimitedUserQuotas(user);

  return prisma.$transaction(
    async (tx) => {
      await lockUserQuotaRow(tx, userId);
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
    { isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted },
  );
}
