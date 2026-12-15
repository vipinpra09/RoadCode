import type {
  CreateRoadmapInput,
  CreateSectionInput,
  CreateTopicInput,
  TopicStatus,
  UpdateRoadmapInput,
  UpdateSectionInput,
  UpdateTopicInput,
} from '@zuno/shared';
import { env } from '../config/env.js';
import { prisma } from '../db/prisma.js';
import { AppError, ForbiddenError, NotFoundError } from '../utils/errors.js';
import { calculateRoadmapProgress } from '../utils/progress.js';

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
  const page = Math.max(1, opts.page || 1);
  const limit = Math.min(50, Math.max(1, opts.limit || 20));
  const skip = (page - 1) * limit;

  const where: Record<string, unknown> =
    scope === 'public'
      ? { visibility: 'PUBLIC' }
      : { userId };

  if (opts.category && opts.category !== 'ALL') {
    where.category = opts.category;
  }
  if (opts.status && opts.status !== 'ALL') {
    where.status = opts.status;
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
      orderBy: [{ lastActivityAt: 'desc' }, { updatedAt: 'desc' }],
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

  const items = roadmaps.map((rm) => ({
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
    status: rm.status,
    lastActivityAt: rm.lastActivityAt,
    createdAt: rm.createdAt,
    updatedAt: rm.updatedAt,
    sectionCount: rm._count.sections,
    resourceCount: rm._count.resources,
    sectionPreviews: rm.sections,
    progress: calculateRoadmapProgress(rm.topics),
  }));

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
    },
  });

  if (!roadmap) {
    throw new NotFoundError('Roadmap not found');
  }

  if (roadmap.userId !== userId && roadmap.visibility !== 'PUBLIC') {
    throw new ForbiddenError('You do not have access to this roadmap');
  }

  const allTopics = roadmap.sections.flatMap((s) => s.topics);

  return {
    ...roadmap,
    ownerUsername: roadmap.user.username,
    isOwner: roadmap.userId === userId,
    progress: calculateRoadmapProgress(allTopics),
  };
}

export async function createRoadmap(userId: string, input: CreateRoadmapInput) {
  const existingCount = await prisma.roadmap.count({ where: { userId } });
  if (existingCount >= env.maxRoadmapsPerUser) {
    throw new AppError(
      `Maximum limit of ${env.maxRoadmapsPerUser} roadmaps reached`,
      400,
      'ROADMAP_LIMIT_REACHED',
    );
  }

  const roadmap = await prisma.roadmap.create({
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
    },
    include: {
      sections: true,
      topics: true,
    },
  });

  return {
    ...roadmap,
    progress: calculateRoadmapProgress(roadmap.topics),
  };
}

export async function updateRoadmap(
  roadmapId: string,
  userId: string,
  input: UpdateRoadmapInput,
) {
  const existing = await prisma.roadmap.findUnique({
    where: { id: roadmapId },
    select: { id: true, userId: true },
  });

  if (!existing) throw new NotFoundError('Roadmap not found');
  if (existing.userId !== userId) throw new ForbiddenError('Access denied');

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
  if (source.visibility !== 'PUBLIC' && source.userId !== userId) {
    throw new ForbiddenError('Cannot clone a private roadmap');
  }

  const cloned = await prisma.$transaction(async (tx) => {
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
      },
    });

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

    return newRoadmap;
  });

  return getRoadmapById(cloned.id, userId);
}

export async function createSection(
  roadmapId: string,
  userId: string,
  input: CreateSectionInput,
) {
  const roadmap = await prisma.roadmap.findUnique({
    where: { id: roadmapId },
    select: { id: true, userId: true },
  });
  if (!roadmap) throw new NotFoundError('Roadmap not found');
  if (roadmap.userId !== userId) throw new ForbiddenError('Access denied');

  const count = await prisma.section.count({ where: { roadmapId } });

  const [section] = await prisma.$transaction([
    prisma.section.create({
      data: {
        roadmapId,
        title: input.title,
        description: input.description ?? '',
        phaseLabel: input.phaseLabel ?? null,
        orderIndex: input.orderIndex ?? count,
      },
      include: { topics: true },
    }),
    prisma.roadmap.update({
      where: { id: roadmapId },
      data: { lastActivityAt: new Date() },
    }),
  ]);

  return section;
}

export async function updateSection(
  sectionId: string,
  userId: string,
  input: UpdateSectionInput,
) {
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

  await prisma.$transaction(
    sectionIds.map((id, index) =>
      prisma.section.updateMany({
        where: { id, roadmapId },
        data: { orderIndex: index },
      }),
    ),
  );
}

export async function createTopic(
  sectionId: string,
  userId: string,
  input: CreateTopicInput,
) {
  const section = await prisma.section.findUnique({
    where: { id: sectionId },
    include: { roadmap: { select: { id: true, userId: true } } },
  });
  if (!section) throw new NotFoundError('Section not found');
  if (section.roadmap.userId !== userId) throw new ForbiddenError('Access denied');

  const count = await prisma.topic.count({ where: { sectionId } });
  const now = new Date();

  const [topic] = await prisma.$transaction([
    prisma.topic.create({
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
    }),
    prisma.roadmap.update({
      where: { id: section.roadmap.id },
      data: { lastActivityAt: now },
    }),
  ]);

  return topic;
}

export async function updateTopic(
  topicId: string,
  userId: string,
  input: UpdateTopicInput,
) {
  const existing = await prisma.topic.findUnique({
    where: { id: topicId },
    select: { id: true, userId: true, roadmapId: true, status: true, startedAt: true },
  });
  if (!existing) throw new NotFoundError('Topic not found');
  if (existing.userId !== userId) throw new ForbiddenError('Access denied');

  if (input.sectionId) {
    const targetSection = await prisma.section.findUnique({
      where: { id: input.sectionId },
      select: { roadmapId: true },
    });
    if (!targetSection || targetSection.roadmapId !== existing.roadmapId) {
      throw new AppError('Target section does not belong to this roadmap', 400);
    }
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

  const [updated] = await prisma.$transaction([
    prisma.topic.update({
      where: { id: topicId },
      data: {
        ...(input.sectionId !== undefined ? { sectionId: input.sectionId } : {}),
        ...(input.title !== undefined ? { title: input.title } : {}),
        ...(input.description !== undefined ? { description: input.description } : {}),
        ...(input.notes !== undefined ? { notes: input.notes } : {}),
        ...(input.learningObjectives !== undefined
          ? { learningObjectives: input.learningObjectives }
          : {}),
        ...(input.subtopics !== undefined ? { subtopics: input.subtopics } : {}),
        ...(input.prerequisites !== undefined
          ? { prerequisites: input.prerequisites }
          : {}),
        ...(input.difficulty !== undefined ? { difficulty: input.difficulty } : {}),
        ...(input.priority !== undefined ? { priority: input.priority } : {}),
        ...(input.estimatedMinutes !== undefined
          ? { estimatedMinutes: input.estimatedMinutes }
          : {}),
        ...(input.actualMinutes !== undefined
          ? { actualMinutes: input.actualMinutes }
          : {}),
        ...(input.status !== undefined ? { status: input.status } : {}),
        ...(input.orderIndex !== undefined ? { orderIndex: input.orderIndex } : {}),
        ...(startedAtUpdate !== undefined ? { startedAt: startedAtUpdate } : {}),
        ...(completedAtUpdate !== undefined ? { completedAt: completedAtUpdate } : {}),
      },
      include: { resources: true },
    }),
    prisma.roadmap.update({
      where: { id: existing.roadmapId },
      data: { lastActivityAt: now },
    }),
  ]);

  return updated;
}

export async function updateTopicStatus(
  topicId: string,
  userId: string,
  status: TopicStatus,
) {
  return updateTopic(topicId, userId, { status });
}

export async function deleteTopic(topicId: string, userId: string): Promise<void> {
  const existing = await prisma.topic.findUnique({
    where: { id: topicId },
    select: { id: true, userId: true, roadmapId: true },
  });
  if (!existing) throw new NotFoundError('Topic not found');
  if (existing.userId !== userId) throw new ForbiddenError('Access denied');

  await prisma.$transaction([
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
  const roadmap = await prisma.roadmap.findUnique({
    where: { id: roadmapId },
    select: { id: true, userId: true },
  });
  if (!roadmap) throw new NotFoundError('Roadmap not found');
  if (roadmap.userId !== userId) throw new ForbiddenError('Access denied');

  const validSections = await prisma.section.findMany({
    where: { roadmapId },
    select: { id: true },
  });
  const validSectionSet = new Set(validSections.map((s) => s.id));

  for (const item of items) {
    if (!validSectionSet.has(item.sectionId)) {
      throw new AppError('Invalid target section for reorder', 400);
    }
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
