import crypto from 'node:crypto';
import type {
  CreateRoadmapFromGraphInput,
  CreateRoadmapInput,
  CreateSectionInput,
  CreateTopicInput,
  GraphEdgeInput,
  GraphNodeInput,
  TopicStatus,
  UpdateRoadmapGraphInput,
  UpdateRoadmapInput,
  UpdateSectionInput,
  UpdateTopicInput,
} from '@roadcode/shared';
import { Prisma } from '@prisma/client';
import { env } from '../config/env.js';
import { prisma } from '../db/prisma.js';
import { AppError, ForbiddenError, NotFoundError } from '../utils/errors.js';
import { hasUnlimitedUserQuotas } from '../utils/quotas.js';
import { calculateRoadmapProgress } from '../utils/progress.js';
import { getPlatformSettings } from './admin/settings.service.js';

export async function listRoadmaps(
  userId: string,
  opts: {
    scope?: 'mine' | 'public';
    search?: string;
    category?: string;
    status?: string;
    page?: number;
    limit?: number;
  },
) {
  const scope = opts.scope === 'public' ? 'public' : 'mine';
  const page = Math.min(10000, Math.max(1, Math.floor(Number(opts.page) || 1)));
  const limit = Math.min(50, Math.max(1, Math.floor(Number(opts.limit) || 20)));
  const skip = (page - 1) * limit;

  const where: Record<string, unknown> =
    scope === 'public'
      ? {
          visibility: 'PUBLIC',
          moderationStatus: { in: ['NONE', 'APPROVED'] },
          status: { in: ['ACTIVE', 'COMPLETED', 'PAUSED'] },
        }
      : { userId };

  if (opts.category && opts.category !== 'ALL') {
    where.category = opts.category;
  }
  if (scope === 'mine' && opts.status && opts.status !== 'ALL') {
    if (['ACTIVE', 'COMPLETED', 'PAUSED', 'ARCHIVED'].includes(opts.status)) {
      where.status = opts.status;
    } else {
      throw new AppError(`Invalid roadmap status filter: ${opts.status}`, 400, 'INVALID_STATUS');
    }
  }
  if (opts.search?.trim()) {
    where.OR = [
      { title: { contains: opts.search.trim(), mode: 'insensitive' } },
      { description: { contains: opts.search.trim(), mode: 'insensitive' } },
      { category: { contains: opts.search.trim(), mode: 'insensitive' } },
    ];
  }

  const [total, roadmaps] = await Promise.all([
    prisma.roadmap.count({ where }),
    prisma.roadmap.findMany({
      where,
      skip,
      take: limit,
      orderBy:
        scope === 'public'
          ? [{ isFeatured: 'desc' }, { lastActivityAt: 'desc' }, { updatedAt: 'desc' }]
          : [{ lastActivityAt: 'desc' }, { updatedAt: 'desc' }],
      include: {
        user: { select: { id: true, username: true } },
        sections: {
          orderBy: { orderIndex: 'asc' },
          take: 4,
          select: {
            id: true,
            title: true,
            phaseLabel: true,
            topics: {
              orderBy: { orderIndex: 'asc' },
              take: 4,
              select: { id: true, title: true, status: true },
            },
          },
        },
        topics: {
          select: {
            id: true,
            status: true,
            estimatedMinutes: true,
            actualMinutes: true,
          },
        },
        _count: {
          select: { sections: true, resources: true },
        },
      },
    }),
  ]);

  const items = roadmaps.map((rm) => {
    const isPublicScope = scope === 'public';
    const sectionPreviews = isPublicScope
      ? rm.sections.map((sec) => ({
          ...sec,
          topics: sec.topics.map((t) => ({
            ...t,
            status: 'NOT_STARTED' as const,
          })),
        }))
      : rm.sections;
    const progressTopics = isPublicScope
      ? rm.topics.map((t) => ({
          ...t,
          status: 'NOT_STARTED' as const,
          actualMinutes: 0,
        }))
      : rm.topics;

    return {
      id: rm.id,
      userId: rm.userId,
      ownerUsername: rm.user.username,
      title: rm.title,
      description: rm.description,
      category: rm.category,
      difficulty: rm.difficulty,
      targetDurationDays: rm.targetDurationDays,
      targetCompletionDate: rm.targetCompletionDate,
      dailyStudyMinutes: rm.dailyStudyMinutes,
      visibility: rm.visibility,
      isFeatured: rm.isFeatured,
      status: isPublicScope && rm.status === 'COMPLETED' ? ('ACTIVE' as const) : rm.status,
      lastActivityAt: rm.lastActivityAt,
      createdAt: rm.createdAt,
      updatedAt: rm.updatedAt,
      sectionCount: rm._count.sections,
      resourceCount: rm._count.resources,
      sectionPreviews,
      progress: calculateRoadmapProgress(progressTopics),
    };
  });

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

export async function getRoadmapById(roadmapId: string, userId: string) {
  const roadmap = await prisma.roadmap.findUnique({
    where: { id: roadmapId },
    include: {
      user: { select: { id: true, username: true } },
      sections: {
        orderBy: { orderIndex: 'asc' },
        include: {
          topics: {
            orderBy: { orderIndex: 'asc' },
            include: {
              resources: true,
            },
          },
        },
      },
      resources: {
        orderBy: { createdAt: 'desc' },
      },
      attachments: {
        orderBy: { createdAt: 'desc' },
        select: {
          id: true,
          roadmapId: true,
          fileName: true,
          fileType: true,
          mimeType: true,
          sizeBytes: true,
          createdAt: true,
        },
      },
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

  const sanitizePublicResource = <
    T extends {
      userId: string;
      visibility: string;
      moderationStatus: string;
      notes: string;
      moderatedById?: string | null;
      moderationReason?: string | null;
    },
  >(
    res: T,
  ) => {
    const { moderatedById: _mBy, moderationReason: _mReason, notes, ...rest } = res;
    return {
      ...rest,
      notes: res.userId === userId ? notes : '',
      ...(res.userId === userId ? { moderatedById: _mBy, moderationReason: _mReason } : {}),
    };
  };

  const isVisibleResource = (r: { userId: string; visibility: string; moderationStatus: string }) =>
    isOwner ||
    r.userId === userId ||
    (r.visibility === 'PUBLIC' &&
      !['REJECTED', 'REPORTED', 'PENDING_REVIEW'].includes(r.moderationStatus));

  const sections = isOwner
    ? roadmap.sections
    : roadmap.sections.map((sec) => ({
        ...sec,
        topics: sec.topics.map((topic) => ({
          ...topic,
          status: 'NOT_STARTED' as const,
          actualMinutes: 0,
          completedAt: null,
          lastRevisedAt: null,
          revisionCount: 0,
          isBookmarked: false,
          notes: '',
          subtopics: (Array.isArray(topic.subtopics)
            ? (topic.subtopics as Array<{ id: string; title: string; completed: boolean }>).map(
                (st) => ({ ...st, completed: false }),
              )
            : []) as Prisma.JsonValue,
          resources: topic.resources.filter(isVisibleResource).map(sanitizePublicResource),
        })),
      }));

  const resources = isOwner
    ? roadmap.resources
    : roadmap.resources.filter(isVisibleResource).map(sanitizePublicResource);

  const allTopics = isOwner
    ? roadmap.sections.flatMap((s) => s.topics)
    : roadmap.sections.flatMap((s) =>
        s.topics.map((t) => ({
          ...t,
          status: 'NOT_STARTED' as const,
          actualMinutes: 0,
        })),
      );

  const safeRoadmap = isOwner
    ? roadmap
    : {
        ...roadmap,
        status: roadmap.status === 'COMPLETED' ? ('ACTIVE' as const) : roadmap.status,
        moderatedById: null,
        moderationReason: null,
      };

  return {
    ...safeRoadmap,
    sections,
    resources,
    attachments: (roadmap.attachments ?? []).map((att) => ({
      ...att,
      fileType: att.fileType === 'xlsx' ? ('xlsx' as const) : ('pdf' as const),
      createdAt: att.createdAt instanceof Date ? att.createdAt.toISOString() : String(att.createdAt),
    })),
    ownerUsername: roadmap.user.username,
    isOwner,
    progress: calculateRoadmapProgress(allTopics),
  };
}

/** Ensures a user has not exceeded the maximum number of saved roadmaps. */
export async function assertRoadmapLimitNotReached(
  userId: string,
  client: Pick<Prisma.TransactionClient, 'roadmap'> = prisma,
): Promise<void> {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { role: true, username: true },
  });
  if (hasUnlimitedUserQuotas(user)) {
    return;
  }
  const existingCount = await client.roadmap.count({ where: { userId } });
  if (existingCount >= env.maxRoadmapsPerUser) {
    throw new AppError(
      `Maximum limit of ${env.maxRoadmapsPerUser} roadmaps reached`,
      400,
      'ROADMAP_LIMIT_REACHED',
    );
  }
}

export async function createRoadmap(userId: string, input: CreateRoadmapInput) {
  const { settings } = await getPlatformSettings();
  if (input.visibility === 'PUBLIC' && !settings.allowPublicRoadmapSubmissions) {
    throw new ForbiddenError(
      'Public roadmap submissions are currently disabled by an administrator.',
      'PUBLIC_SUBMISSIONS_DISABLED',
    );
  }
  const moderationStatus =
    input.visibility === 'PUBLIC' && settings.requireModerationForPublicRoadmaps
      ? 'PENDING_REVIEW'
      : 'NONE';

  const roadmap = await prisma.$transaction(
    async (tx) => {
      await assertRoadmapLimitNotReached(userId, tx);
      const created = await tx.roadmap.create({
        data: {
          userId,
          title: input.title,
          description: input.description ?? '',
          category: input.category,
          difficulty: input.difficulty,
          targetDurationDays: input.targetDurationDays ?? null,
          targetCompletionDate: input.targetCompletionDate
            ? new Date(input.targetCompletionDate)
            : null,
          dailyStudyMinutes: input.dailyStudyMinutes ?? null,
          visibility: input.visibility,
          status: input.status,
          moderationStatus,
        },
        include: {
          sections: true,
          topics: true,
        },
      });
      if (input.url?.trim()) {
        await tx.resource.create({
          data: {
            userId,
            roadmapId: created.id,
            title: input.title,
            url: input.url.trim(),
            type: 'OTHER',
            visibility: input.visibility,
          },
        });
      }
      return created;
    },
    { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
  );

  return {
    ...roadmap,
    progress: calculateRoadmapProgress(roadmap.topics),
  };
}

export async function updateRoadmap(roadmapId: string, userId: string, input: UpdateRoadmapInput) {
  const existing = await prisma.roadmap.findUnique({
    where: { id: roadmapId },
    select: { id: true, userId: true, visibility: true, moderationStatus: true },
  });

  if (!existing) throw new NotFoundError('Roadmap not found');
  if (existing.userId !== userId) throw new ForbiddenError('Access denied');

  let moderationUpdate: { moderationStatus?: 'NONE' | 'PENDING_REVIEW' } = {};
  if (input.visibility === 'PUBLIC' && existing.visibility !== 'PUBLIC') {
    const { settings } = await getPlatformSettings();
    if (!settings.allowPublicRoadmapSubmissions) {
      throw new ForbiddenError(
        'Public roadmap submissions are currently disabled by an administrator.',
        'PUBLIC_SUBMISSIONS_DISABLED',
      );
    }
    if (existing.moderationStatus !== 'APPROVED') {
      moderationUpdate = {
        moderationStatus: settings.requireModerationForPublicRoadmaps ? 'PENDING_REVIEW' : 'NONE',
      };
    }
  }

  const updated = await prisma.roadmap.update({
    where: { id: roadmapId },
    data: {
      ...(input.title !== undefined ? { title: input.title } : {}),
      ...(input.description !== undefined ? { description: input.description } : {}),
      ...(input.category !== undefined ? { category: input.category } : {}),
      ...(input.difficulty !== undefined ? { difficulty: input.difficulty } : {}),
      ...(input.targetDurationDays !== undefined
        ? { targetDurationDays: input.targetDurationDays }
        : {}),
      ...(input.targetCompletionDate !== undefined
        ? {
            targetCompletionDate: input.targetCompletionDate
              ? new Date(input.targetCompletionDate)
              : null,
          }
        : {}),
      ...(input.dailyStudyMinutes !== undefined
        ? { dailyStudyMinutes: input.dailyStudyMinutes }
        : {}),
      ...(input.visibility !== undefined ? { visibility: input.visibility } : {}),
      ...moderationUpdate,
      ...(input.status !== undefined ? { status: input.status } : {}),
      lastActivityAt: new Date(),
    },
    include: {
      topics: {
        select: { status: true, estimatedMinutes: true, actualMinutes: true },
      },
    },
  });

  return {
    ...updated,
    progress: calculateRoadmapProgress(updated.topics),
  };
}

export async function deleteRoadmap(roadmapId: string, userId: string): Promise<void> {
  const existing = await prisma.roadmap.findUnique({
    where: { id: roadmapId },
    select: { id: true, userId: true },
  });

  if (!existing) throw new NotFoundError('Roadmap not found');
  if (existing.userId !== userId) throw new ForbiddenError('Access denied');

  await prisma.roadmap.delete({ where: { id: roadmapId } });
}

export async function clonePublicRoadmap(roadmapId: string, userId: string) {
  const source = await prisma.roadmap.findUnique({
    where: { id: roadmapId },
    include: {
      sections: {
        orderBy: { orderIndex: 'asc' },
        include: {
          topics: { orderBy: { orderIndex: 'asc' } },
        },
      },
    },
  });

  if (!source) throw new NotFoundError('Roadmap not found');
  if (
    source.userId !== userId &&
    (source.visibility !== 'PUBLIC' ||
      source.status === 'ARCHIVED' ||
      ['REJECTED', 'REPORTED', 'PENDING_REVIEW'].includes(source.moderationStatus))
  ) {
    throw new ForbiddenError('Cannot clone this roadmap');
  }

  const cloned = await prisma.$transaction(
    async (tx) => {
      await assertRoadmapLimitNotReached(userId, tx);
      const newRoadmap = await tx.roadmap.create({
        data: {
          userId,
          title: `${source.title} (Copy)`,
          description: source.description,
          category: source.category,
          difficulty: source.difficulty,
          targetDurationDays: source.targetDurationDays,
          dailyStudyMinutes: source.dailyStudyMinutes,
          visibility: 'PRIVATE',
          status: 'ACTIVE',
          clonedFromId: source.id,
        },
      });

      const canBatch =
        typeof tx.section.createMany === 'function' && typeof tx.topic.createMany === 'function';

      if (canBatch) {
        const sectionRows = source.sections.map((sec) => ({
          id: crypto.randomUUID(),
          roadmapId: newRoadmap.id,
          title: sec.title,
          description: sec.description,
          phaseLabel: sec.phaseLabel,
          orderIndex: sec.orderIndex,
        }));

        const topicRows = source.sections.flatMap((sec, sIdx) => {
          const newSectionId = sectionRows[sIdx].id;
          return sec.topics.map((top) => ({
            id: crypto.randomUUID(),
            sectionId: newSectionId,
            roadmapId: newRoadmap.id,
            userId,
            title: top.title,
            description: top.description,
            learningObjectives: (top.learningObjectives ?? []) as Prisma.InputJsonValue,
            subtopics: (Array.isArray(top.subtopics)
              ? (top.subtopics as Array<{ id: string; title: string; completed: boolean }>).map(
                  (st) => ({ ...st, completed: false }),
                )
              : []) as Prisma.InputJsonValue,
            prerequisites: (top.prerequisites ?? []) as Prisma.InputJsonValue,
            difficulty: top.difficulty,
            priority: top.priority,
            estimatedMinutes: top.estimatedMinutes,
            actualMinutes: 0,
            status: 'NOT_STARTED' as const,
            orderIndex: top.orderIndex,
          }));
        });

        if (sectionRows.length > 0) {
          await tx.section.createMany({ data: sectionRows });
        }
        if (topicRows.length > 0) {
          await tx.topic.createMany({ data: topicRows });
        }
      } else {
        for (const sec of source.sections) {
          const newSec = await tx.section.create({
            data: {
              roadmapId: newRoadmap.id,
              title: sec.title,
              description: sec.description,
              phaseLabel: sec.phaseLabel,
              orderIndex: sec.orderIndex,
            },
          });

          for (const top of sec.topics) {
            await tx.topic.create({
              data: {
                sectionId: newSec.id,
                roadmapId: newRoadmap.id,
                userId,
                title: top.title,
                description: top.description,
                learningObjectives: top.learningObjectives ?? [],
                subtopics: Array.isArray(top.subtopics)
                  ? (top.subtopics as Array<{ id: string; title: string; completed: boolean }>).map(
                      (st) => ({ ...st, completed: false }),
                    )
                  : [],
                prerequisites: top.prerequisites ?? [],
                difficulty: top.difficulty,
                priority: top.priority,
                estimatedMinutes: top.estimatedMinutes,
                actualMinutes: 0,
                status: 'NOT_STARTED',
                orderIndex: top.orderIndex,
              },
            });
          }
        }
      }

      return newRoadmap;
    },
    {
      timeout: 60000,
      maxWait: 15000,
      isolationLevel: Prisma.TransactionIsolationLevel.Serializable,
    },
  );

  return getRoadmapById(cloned.id, userId);
}

export async function createSection(roadmapId: string, userId: string, input: CreateSectionInput) {
  const [roadmap, count] = await Promise.all([
    prisma.roadmap.findUnique({
      where: { id: roadmapId },
      select: { id: true, userId: true },
    }),
    input.orderIndex !== undefined
      ? Promise.resolve(0)
      : prisma.section.count({ where: { roadmapId } }),
  ]);
  if (!roadmap) throw new NotFoundError('Roadmap not found');
  if (roadmap.userId !== userId) throw new ForbiddenError('Access denied');

  const [section] = await Promise.all([
    prisma.section.create({
      data: {
        roadmapId,
        title: input.title,
        description: input.description ?? '',
        phaseLabel: input.phaseLabel ?? null,
        orderIndex: input.orderIndex ?? count,
      },
    }),
    prisma.roadmap.update({
      where: { id: roadmapId },
      data: { lastActivityAt: new Date() },
    }),
  ]);

  return { ...section, topics: [] };
}

export async function updateSection(sectionId: string, userId: string, input: UpdateSectionInput) {
  const section = await prisma.section.findUnique({
    where: { id: sectionId },
    include: { roadmap: { select: { userId: true } } },
  });
  if (!section) throw new NotFoundError('Section not found');
  if (section.roadmap.userId !== userId) throw new ForbiddenError('Access denied');

  return prisma.section.update({
    where: { id: sectionId },
    data: {
      ...(input.title !== undefined ? { title: input.title } : {}),
      ...(input.description !== undefined ? { description: input.description } : {}),
      ...(input.phaseLabel !== undefined ? { phaseLabel: input.phaseLabel } : {}),
      ...(input.orderIndex !== undefined ? { orderIndex: input.orderIndex } : {}),
    },
  });
}

export async function deleteSection(sectionId: string, userId: string): Promise<void> {
  const section = await prisma.section.findUnique({
    where: { id: sectionId },
    include: { roadmap: { select: { userId: true } } },
  });
  if (!section) throw new NotFoundError('Section not found');
  if (section.roadmap.userId !== userId) throw new ForbiddenError('Access denied');

  await prisma.section.delete({ where: { id: sectionId } });
}

export async function reorderSections(
  userId: string,
  roadmapId: string,
  sectionIds: string[],
): Promise<void> {
  const roadmap = await prisma.roadmap.findUnique({
    where: { id: roadmapId },
    select: { id: true, userId: true },
  });
  if (!roadmap) throw new NotFoundError('Roadmap not found');
  if (roadmap.userId !== userId) throw new ForbiddenError('Access denied');

  if (sectionIds.length === 0) return;

  if (typeof prisma.$executeRaw === 'function') {
    const values = Prisma.join(
      sectionIds.map((id, index) => Prisma.sql`(${id}::uuid, ${index}::int)`),
    );
    await prisma.$executeRaw`
      UPDATE "Section" AS s
      SET "orderIndex" = v.ord, "updatedAt" = NOW()
      FROM (VALUES ${values}) AS v(id, ord)
      WHERE s."id" = v.id AND s."roadmapId" = ${roadmapId}::uuid
    `;
    return;
  }

  await prisma.$transaction(
    sectionIds.map((id, index) =>
      prisma.section.updateMany({
        where: { id, roadmapId },
        data: { orderIndex: index },
      }),
    ),
  );
}

export async function createTopic(sectionId: string, userId: string, input: CreateTopicInput) {
  const section = await prisma.section.findUnique({
    where: { id: sectionId },
    include: { roadmap: { select: { id: true, userId: true } } },
  });
  if (!section) throw new NotFoundError('Section not found');
  if (section.roadmap.userId !== userId) throw new ForbiddenError('Access denied');

  const count = await prisma.topic.count({ where: { sectionId } });
  const now = new Date();

  const topic = await prisma.$transaction(async (tx) => {
    const created = await tx.topic.create({
      data: {
        sectionId,
        roadmapId: section.roadmap.id,
        userId,
        title: input.title,
        description: input.description ?? '',
        notes: input.notes ?? '',
        learningObjectives: input.learningObjectives ?? [],
        subtopics: input.subtopics ?? [],
        prerequisites: input.prerequisites ?? [],
        difficulty: input.difficulty,
        priority: input.priority,
        estimatedMinutes: input.estimatedMinutes,
        actualMinutes: input.actualMinutes ?? 0,
        status: input.status,
        orderIndex: input.orderIndex ?? count,
        startedAt: input.status === 'IN_PROGRESS' ? now : null,
        completedAt: input.status === 'COMPLETED' ? now : null,
      },
    });
    if (input.url?.trim()) {
      await tx.resource.create({
        data: {
          userId,
          roadmapId: section.roadmap.id,
          topicId: created.id,
          title: input.title,
          url: input.url.trim(),
          type: 'OTHER',
        },
      });
    }
    await tx.roadmap.update({
      where: { id: section.roadmap.id },
      data: { lastActivityAt: now },
    });
    return tx.topic.findUniqueOrThrow({
      where: { id: created.id },
      include: { resources: true },
    });
  });

  return topic;
}

export async function updateTopic(topicId: string, userId: string, input: UpdateTopicInput) {
  const [existing, targetSection] = await Promise.all([
    prisma.topic.findUnique({
      where: { id: topicId },
      select: { id: true, userId: true, roadmapId: true, status: true, startedAt: true },
    }),
    input.sectionId
      ? prisma.section.findUnique({
          where: { id: input.sectionId },
          select: { roadmapId: true },
        })
      : Promise.resolve(null),
  ]);
  if (!existing) throw new NotFoundError('Topic not found');
  if (existing.userId !== userId) throw new ForbiddenError('Access denied');

  if (input.sectionId && (!targetSection || targetSection.roadmapId !== existing.roadmapId)) {
    throw new AppError('Target section does not belong to this roadmap', 400);
  }

  const now = new Date();
  let startedAtUpdate: Date | undefined;
  let completedAtUpdate: Date | null | undefined;

  if (input.status && input.status !== existing.status) {
    if (input.status === 'IN_PROGRESS' && !existing.startedAt) {
      startedAtUpdate = now;
    }
    if (input.status === 'COMPLETED') {
      if (!existing.startedAt) startedAtUpdate = now;
      completedAtUpdate = now;
    } else if (existing.status === 'COMPLETED') {
      completedAtUpdate = null;
    }
  }

  const topicData: Prisma.TopicUncheckedUpdateInput = {
    ...(input.sectionId !== undefined ? { sectionId: input.sectionId } : {}),
    ...(input.title !== undefined ? { title: input.title } : {}),
    ...(input.description !== undefined ? { description: input.description } : {}),
    ...(input.notes !== undefined ? { notes: input.notes } : {}),
    ...(input.learningObjectives !== undefined
      ? { learningObjectives: input.learningObjectives }
      : {}),
    ...(input.subtopics !== undefined ? { subtopics: input.subtopics } : {}),
    ...(input.prerequisites !== undefined ? { prerequisites: input.prerequisites } : {}),
    ...(input.difficulty !== undefined ? { difficulty: input.difficulty } : {}),
    ...(input.priority !== undefined ? { priority: input.priority } : {}),
    ...(input.estimatedMinutes !== undefined
      ? { estimatedMinutes: input.estimatedMinutes }
      : {}),
    ...(input.actualMinutes !== undefined ? { actualMinutes: input.actualMinutes } : {}),
    ...(input.status !== undefined ? { status: input.status } : {}),
    ...(input.orderIndex !== undefined ? { orderIndex: input.orderIndex } : {}),
    ...(startedAtUpdate !== undefined ? { startedAt: startedAtUpdate } : {}),
    ...(completedAtUpdate !== undefined ? { completedAt: completedAtUpdate } : {}),
  };

  if (input.url === undefined) {
    const [saved, resources] = await Promise.all([
      prisma.topic.update({
        where: { id: topicId },
        data: topicData,
      }),
      prisma.resource.findMany({ where: { topicId } }),
      prisma.roadmap.update({
        where: { id: existing.roadmapId },
        data: { lastActivityAt: now },
      }),
    ]);
    return { ...saved, resources };
  }

  const updated = await prisma.$transaction(async (tx) => {
    const trimmedUrl = input.url!.trim();
    const firstResource = await tx.resource.findFirst({
      where: { topicId, userId },
      orderBy: { createdAt: 'asc' },
    });
    if (trimmedUrl) {
      if (firstResource) {
        await tx.resource.update({
          where: { id: firstResource.id },
          data: { url: trimmedUrl },
        });
      } else {
        await tx.resource.create({
          data: {
            userId,
            roadmapId: existing.roadmapId,
            topicId,
            title: input.title ?? 'Topic Link',
            url: trimmedUrl,
            type: 'OTHER',
          },
        });
      }
    } else if (firstResource) {
      await tx.resource.update({
        where: { id: firstResource.id },
        data: { url: null },
      });
    }

    const saved = await tx.topic.update({
      where: { id: topicId },
      data: topicData,
      include: { resources: true },
    });

    await tx.roadmap.update({
      where: { id: existing.roadmapId },
      data: { lastActivityAt: now },
    });

    return saved;
  });

  return updated;
}

export async function updateTopicStatus(topicId: string, userId: string, status: TopicStatus) {
  return updateTopic(topicId, userId, { status });
}

export async function toggleTopicBookmark(topicId: string, userId: string) {
  const existing = await prisma.topic.findUnique({
    where: { id: topicId },
    select: { id: true, userId: true, isBookmarked: true },
  });
  if (!existing) throw new NotFoundError('Topic not found');
  if (existing.userId !== userId) throw new ForbiddenError('Access denied');

  const [updated, resources] = await Promise.all([
    prisma.topic.update({
      where: { id: topicId },
      data: { isBookmarked: !existing.isBookmarked },
    }),
    prisma.resource.findMany({ where: { topicId } }),
  ]);
  return { ...updated, resources };
}

export async function recordTopicRevision(topicId: string, userId: string) {
  const existing = await prisma.topic.findUnique({
    where: { id: topicId },
    select: { id: true, userId: true, roadmapId: true, revisionCount: true },
  });
  if (!existing) throw new NotFoundError('Topic not found');
  if (existing.userId !== userId) throw new ForbiddenError('Access denied');

  const now = new Date();
  const [updated, resources] = await Promise.all([
    prisma.topic.update({
      where: { id: topicId },
      data: {
        revisionCount: (existing.revisionCount ?? 0) + 1,
        lastReviewedAt: now,
      },
    }),
    prisma.resource.findMany({ where: { topicId } }),
    prisma.roadmap.update({
      where: { id: existing.roadmapId },
      data: { lastActivityAt: now },
    }),
  ]);
  return { ...updated, resources };
}

export async function exportRoadmapData(roadmapId: string, userId: string) {
  const roadmap = await getRoadmapById(roadmapId, userId);
  return {
    exportedAt: new Date().toISOString(),
    format: 'roadcode-roadmap-v1',
    roadmap: {
      title: roadmap.title,
      description: roadmap.description,
      category: roadmap.category,
      difficulty: roadmap.difficulty,
      targetDurationDays: roadmap.targetDurationDays,
      dailyStudyMinutes: roadmap.dailyStudyMinutes,
      sections: roadmap.sections.map((s) => ({
        title: s.title,
        description: s.description,
        phaseLabel: s.phaseLabel,
        topics: s.topics.map((t) => ({
          title: t.title,
          description: t.description,
          difficulty: t.difficulty,
          priority: t.priority,
          estimatedMinutes: t.estimatedMinutes,
          status: t.status,
          learningObjectives: t.learningObjectives,
          subtopics: t.subtopics,
          prerequisites: t.prerequisites,
        })),
      })),
    },
  };
}

export async function deleteTopic(topicId: string, userId: string): Promise<void> {
  const existing = await prisma.topic.findUnique({
    where: { id: topicId },
    select: { id: true, userId: true, roadmapId: true },
  });
  if (!existing) throw new NotFoundError('Topic not found');
  if (existing.userId !== userId) throw new ForbiddenError('Access denied');

  await Promise.all([
    prisma.topic.delete({ where: { id: topicId } }),
    prisma.roadmap.update({
      where: { id: existing.roadmapId },
      data: { lastActivityAt: new Date() },
    }),
  ]);
}

export async function reorderTopics(
  userId: string,
  roadmapId: string,
  items: Array<{ id: string; sectionId: string; orderIndex: number }>,
): Promise<void> {
  const [roadmap, validSections] = await Promise.all([
    prisma.roadmap.findUnique({
      where: { id: roadmapId },
      select: { id: true, userId: true },
    }),
    prisma.section.findMany({
      where: { roadmapId },
      select: { id: true },
    }),
  ]);
  if (!roadmap) throw new NotFoundError('Roadmap not found');
  if (roadmap.userId !== userId) throw new ForbiddenError('Access denied');

  const validSectionSet = new Set(validSections.map((s) => s.id));

  for (const item of items) {
    if (!validSectionSet.has(item.sectionId)) {
      throw new AppError('Invalid target section for reorder', 400);
    }
  }

  if (items.length === 0) return;

  if (typeof prisma.$executeRaw === 'function') {
    const values = Prisma.join(
      items.map(
        (item) => Prisma.sql`(${item.id}::uuid, ${item.sectionId}::uuid, ${item.orderIndex}::int)`,
      ),
    );
    await Promise.all([
      prisma.$executeRaw`
        UPDATE "Topic" AS t
        SET "sectionId" = v.section_id, "orderIndex" = v.ord, "updatedAt" = NOW()
        FROM (VALUES ${values}) AS v(id, section_id, ord)
        WHERE t."id" = v.id AND t."roadmapId" = ${roadmapId}::uuid AND t."userId" = ${userId}::uuid
      `,
      prisma.roadmap.update({
        where: { id: roadmapId },
        data: { lastActivityAt: new Date() },
      }),
    ]);
    return;
  }

  await prisma.$transaction([
    ...items.map((item) =>
      prisma.topic.updateMany({
        where: { id: item.id, roadmapId, userId },
        data: { sectionId: item.sectionId, orderIndex: item.orderIndex },
      }),
    ),
    prisma.roadmap.update({
      where: { id: roadmapId },
      data: { lastActivityAt: new Date() },
    }),
  ]);
}

function organizeGraphIntoSections(nodes: GraphNodeInput[], edges: GraphEdgeInput[]) {
  const nodeById = new Map(nodes.map((n) => [n.id, n]));
  const phaseNodes = nodes
    .filter((n) => n.kind === 'PHASE')
    .sort((a, b) => (a.y !== b.y ? a.y - b.y : a.x - b.x));

  const effectivePhases: Array<{
    id: string;
    title: string;
    description: string;
    y: number;
    x: number;
  }> =
    phaseNodes.length > 0
      ? phaseNodes
      : [
          {
            id: '__default_phase__',
            title: 'Core Learning Path',
            description: 'Nodes connected in the visual graph builder',
            y: 0,
            x: 0,
          },
        ];

  const phaseSet = new Set(effectivePhases.map((p) => p.id));

  // Reverse edges: target -> sources
  const incomingMap = new Map<string, string[]>();
  const outgoingMap = new Map<string, string[]>();
  for (const edge of edges) {
    if (!nodeById.has(edge.source) || !nodeById.has(edge.target)) continue;
    if (edge.source === edge.target) continue;

    const inc = incomingMap.get(edge.target) || [];
    inc.push(edge.source);
    incomingMap.set(edge.target, inc);

    const out = outgoingMap.get(edge.source) || [];
    out.push(edge.target);
    outgoingMap.set(edge.source, out);
  }

  // Assign each topic node to an ancestor phase node (BFS backwards), or nearest phase above it
  const topicNodes = nodes.filter((n) => n.kind === 'TOPIC');
  const topicsByPhase = new Map<string, GraphNodeInput[]>();
  for (const p of effectivePhases) topicsByPhase.set(p.id, []);

  for (const topic of topicNodes) {
    let assignedPhaseId: string | null = null;
    const queue = [...(incomingMap.get(topic.id) || [])];
    const visited = new Set<string>([topic.id]);

    while (queue.length > 0 && !assignedPhaseId) {
      const curr = queue.shift()!;
      if (visited.has(curr)) continue;
      visited.add(curr);
      if (phaseSet.has(curr)) {
        assignedPhaseId = curr;
        break;
      }
      for (const prev of incomingMap.get(curr) || []) {
        if (!visited.has(prev)) queue.push(prev);
      }
    }

    if (!assignedPhaseId) {
      // Fall back to nearest phase above topic, or first phase
      const above = effectivePhases.filter((p) => p.y <= topic.y);
      assignedPhaseId = above.length > 0 ? above[above.length - 1].id : effectivePhases[0].id;
    }

    topicsByPhase.get(assignedPhaseId)!.push(topic);
  }

  // Topologically sort topics within each phase using topic->topic arrows
  return effectivePhases.map((phase, pIdx) => {
    const group = topicsByPhase.get(phase.id) || [];
    const groupIds = new Set(group.map((t) => t.id));
    const inDegree = new Map<string, number>();
    for (const t of group) inDegree.set(t.id, 0);

    for (const t of group) {
      for (const src of incomingMap.get(t.id) || []) {
        if (groupIds.has(src)) {
          inDegree.set(t.id, (inDegree.get(t.id) || 0) + 1);
        }
      }
    }

    const sortByPos = (a: GraphNodeInput, b: GraphNodeInput) =>
      a.y !== b.y ? a.y - b.y : a.x - b.x;

    const ready = group.filter((t) => (inDegree.get(t.id) || 0) === 0).sort(sortByPos);
    const ordered: GraphNodeInput[] = [];
    const seen = new Set<string>();

    while (ready.length > 0) {
      const curr = ready.shift()!;
      if (seen.has(curr.id)) continue;
      seen.add(curr.id);
      ordered.push(curr);

      for (const nextId of outgoingMap.get(curr.id) || []) {
        if (!groupIds.has(nextId)) continue;
        const deg = (inDegree.get(nextId) || 1) - 1;
        inDegree.set(nextId, deg);
        if (deg <= 0) {
          const nextNode = nodeById.get(nextId);
          if (nextNode && !seen.has(nextId)) {
            ready.push(nextNode);
            ready.sort(sortByPos);
          }
        }
      }
    }

    // Append any nodes involved in cycles deterministically
    for (const remaining of group.filter((t) => !seen.has(t.id)).sort(sortByPos)) {
      ordered.push(remaining);
    }

    return {
      phase,
      phaseLabel: `Phase ${pIdx + 1}`,
      topics: ordered.map((t) => ({
        node: t,
        prerequisites: (incomingMap.get(t.id) || [])
          .map((srcId) => nodeById.get(srcId))
          .filter((src): src is GraphNodeInput => Boolean(src && src.kind === 'TOPIC'))
          .map((src) => src.title),
      })),
    };
  });
}

export async function createRoadmapFromGraph(userId: string, input: CreateRoadmapFromGraphInput) {
  const { settings } = await getPlatformSettings();
  if (input.visibility === 'PUBLIC' && !settings.allowPublicRoadmapSubmissions) {
    throw new ForbiddenError(
      'Public roadmap submissions are currently disabled by an administrator.',
      'PUBLIC_SUBMISSIONS_DISABLED',
    );
  }
  const moderationStatus =
    input.visibility === 'PUBLIC' && settings.requireModerationForPublicRoadmaps
      ? 'PENDING_REVIEW'
      : 'NONE';

  const organized = organizeGraphIntoSections(input.nodes, input.edges);

  const createdId = await prisma.$transaction(
    async (tx) => {
      await assertRoadmapLimitNotReached(userId, tx);
      const roadmap = await tx.roadmap.create({
        data: {
          userId,
          title: input.title,
          description: input.description ?? '',
          category: input.category,
          difficulty: input.difficulty,
          visibility: input.visibility,
          status: 'ACTIVE',
          moderationStatus,
        },
      });

      const topicNodeMap: Record<string, string> = {};
      const sectionIds = organized.map(() => crypto.randomUUID());
      const canBatch =
        typeof tx.section.createMany === 'function' && typeof tx.topic.createMany === 'function';

      for (let sIdx = 0; sIdx < organized.length; sIdx++) {
        const grp = organized[sIdx];
        const sectionId = sectionIds[sIdx];
        if (!canBatch) {
          await tx.section.create({
            data: {
              id: sectionId,
              roadmapId: roadmap.id,
              title: grp.phase.title,
              phaseLabel: grp.phaseLabel,
              description: grp.phase.description ?? '',
              orderIndex: sIdx,
            },
          });
        }

        for (let tIdx = 0; tIdx < grp.topics.length; tIdx++) {
          const item = grp.topics[tIdx];
          const topicId = crypto.randomUUID();
          const topicData = {
            id: topicId,
            sectionId,
            roadmapId: roadmap.id,
            userId,
            title: item.node.title,
            description: item.node.description ?? '',
            prerequisites: item.prerequisites,
            difficulty: item.node.difficulty ?? input.difficulty,
            priority: item.node.priority ?? 'MEDIUM',
            estimatedMinutes: item.node.estimatedMinutes ?? 60,
            status: 'NOT_STARTED' as const,
            orderIndex: tIdx,
          };
          if (!canBatch) {
            await tx.topic.create({ data: topicData });
          }
          topicNodeMap[item.node.id] = topicId;
        }
      }

      if (canBatch) {
        if (organized.length > 0) {
          await tx.section.createMany({
            data: organized.map((grp, sIdx) => ({
              id: sectionIds[sIdx],
              roadmapId: roadmap.id,
              title: grp.phase.title,
              phaseLabel: grp.phaseLabel,
              description: grp.phase.description ?? '',
              orderIndex: sIdx,
            })),
          });
        }
        const topics = organized.flatMap((grp, sIdx) =>
          grp.topics.map((item, tIdx) => {
            const id = topicNodeMap[item.node.id];
            return {
              id,
              sectionId: sectionIds[sIdx],
              roadmapId: roadmap.id,
              userId,
              title: item.node.title,
              description: item.node.description ?? '',
              prerequisites: item.prerequisites,
              difficulty: item.node.difficulty ?? input.difficulty,
              priority: item.node.priority ?? 'MEDIUM',
              estimatedMinutes: item.node.estimatedMinutes ?? 60,
              status: 'NOT_STARTED' as const,
              orderIndex: tIdx,
            };
          }),
        );
        if (topics.length > 0) await tx.topic.createMany({ data: topics });
      }

      await tx.roadmap.update({
        where: { id: roadmap.id },
        data: {
          graphData: {
            nodes: input.nodes,
            edges: input.edges,
            topicNodeMap,
          } as unknown as Prisma.InputJsonValue,
        },
      });

      return roadmap.id;
    },
    { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
  );

  return getRoadmapById(createdId, userId);
}

export async function updateRoadmapGraph(
  roadmapId: string,
  userId: string,
  input: UpdateRoadmapGraphInput,
) {
  const existing = await prisma.roadmap.findUnique({
    where: { id: roadmapId },
    include: {
      topics: true,
      sections: { select: { id: true } },
    },
  });
  if (!existing) throw new NotFoundError('Roadmap not found');
  if (existing.userId !== userId) throw new ForbiddenError('Access denied');

  const prevGraph =
    (existing.graphData as {
      topicNodeMap?: Record<string, string>;
    } | null) || {};
  const prevMap = prevGraph.topicNodeMap || {};
  const existingTopicsById = new Map(existing.topics.map((t) => [t.id, t]));
  const existingSectionIds = existing.sections.map((s) => s.id);
  const organized = organizeGraphIntoSections(input.nodes, input.edges);

  await prisma.$transaction(
    async (tx) => {
      const keptTopicIds = new Set<string>();
      const nextTopicNodeMap: Record<string, string> = {};
      const canBatch =
        typeof tx.section.createMany === 'function' && typeof tx.topic.createMany === 'function';

      const sectionRows = organized.map((grp, sIdx) => ({
        id: crypto.randomUUID(),
        roadmapId,
        title: grp.phase.title,
        phaseLabel: grp.phaseLabel,
        description: grp.phase.description ?? '',
        orderIndex: sIdx,
      }));

      const newTopicRows: Prisma.TopicCreateManyInput[] = [];
      const matchedTopicUpdates: Array<{
        id: string;
        data: Prisma.TopicUncheckedUpdateInput;
      }> = [];

      for (let sIdx = 0; sIdx < organized.length; sIdx++) {
        const grp = organized[sIdx];
        const secId = sectionRows[sIdx].id;

        for (let tIdx = 0; tIdx < grp.topics.length; tIdx++) {
          const item = grp.topics[tIdx];
          const matchedTopicId = prevMap[item.node.id];
          const matchedTopic =
            (matchedTopicId ? existingTopicsById.get(matchedTopicId) : undefined) ||
            existing.topics.find(
              (topic) =>
                !keptTopicIds.has(topic.id) &&
                topic.title.trim().toLowerCase() === item.node.title.trim().toLowerCase(),
            );

          if (matchedTopic) {
            keptTopicIds.add(matchedTopic.id);
            matchedTopicUpdates.push({
              id: matchedTopic.id,
              data: {
                sectionId: secId,
                title: item.node.title,
                description: item.node.description ?? '',
                prerequisites: item.prerequisites,
                difficulty: item.node.difficulty ?? matchedTopic.difficulty,
                priority: item.node.priority ?? matchedTopic.priority,
                estimatedMinutes: item.node.estimatedMinutes ?? matchedTopic.estimatedMinutes,
                notes: matchedTopic.notes,
                status: matchedTopic.status,
                subtopics: matchedTopic.subtopics as Prisma.InputJsonValue,
                actualMinutes: matchedTopic.actualMinutes,
                startedAt: matchedTopic.startedAt,
                completedAt: matchedTopic.completedAt,
                orderIndex: tIdx,
              },
            });
            nextTopicNodeMap[item.node.id] = matchedTopic.id;
          } else {
            const newId = crypto.randomUUID();
            newTopicRows.push({
              id: newId,
              sectionId: secId,
              roadmapId,
              userId,
              title: item.node.title,
              description: item.node.description ?? '',
              prerequisites: item.prerequisites,
              difficulty: item.node.difficulty ?? existing.difficulty,
              priority: item.node.priority ?? 'MEDIUM',
              estimatedMinutes: item.node.estimatedMinutes ?? 60,
              status: 'NOT_STARTED',
              orderIndex: tIdx,
            });
            keptTopicIds.add(newId);
            nextTopicNodeMap[item.node.id] = newId;
          }
        }
      }

      if (sectionRows.length > 0) {
        if (canBatch) {
          await tx.section.createMany({ data: sectionRows });
        } else {
          for (const data of sectionRows) {
            await tx.section.create({ data });
          }
        }
      }

      for (const upd of matchedTopicUpdates) {
        await tx.topic.update({ where: { id: upd.id }, data: upd.data });
      }

      if (newTopicRows.length > 0) {
        if (canBatch) {
          await tx.topic.createMany({ data: newTopicRows });
        } else {
          for (const data of newTopicRows) {
            await tx.topic.create({ data });
          }
        }
      }

      // Delete topics removed from the graph and old sections in batches
      const removedTopicIds = existing.topics
        .filter((t) => !keptTopicIds.has(t.id))
        .map((t) => t.id);

      if (removedTopicIds.length > 0) {
        await tx.topic.deleteMany({ where: { id: { in: removedTopicIds } } });
      }

      if (existingSectionIds.length > 0) {
        await tx.section.deleteMany({ where: { id: { in: existingSectionIds } } });
      }

      await tx.roadmap.update({
        where: { id: roadmapId },
        data: {
          lastActivityAt: new Date(),
          graphData: {
            nodes: input.nodes,
            edges: input.edges,
            topicNodeMap: nextTopicNodeMap,
          } as unknown as Prisma.InputJsonValue,
        },
      });
    },
    { timeout: 30000, maxWait: 10000 },
  );

  return getRoadmapById(roadmapId, userId);
}
