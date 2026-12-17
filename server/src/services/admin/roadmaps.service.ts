import type { Prisma } from '@prisma/client';
import { prisma } from '../../db/prisma.js';
import { NotFoundError } from '../../utils/errors.js';
import { recordAdminAuditLog } from './audit.service.js';

export async function listAdminRoadmaps(opts: {
  page?: number;
  limit?: number;
  search?: string;
  visibility?: string;
  moderationStatus?: string;
  category?: string;
}) {
  const page = Math.min(10000, Math.max(1, Math.floor(Number(opts.page) || 1)));
  const limit = Math.min(100, Math.max(1, Math.floor(Number(opts.limit) || 20)));
  const skip = (page - 1) * limit;

  const where: Prisma.RoadmapWhereInput = {};
  if (opts.visibility === 'PUBLIC' || opts.visibility === 'PRIVATE') {
    where.visibility = opts.visibility;
  }
  if (
    opts.moderationStatus &&
    ['NONE', 'PENDING_REVIEW', 'APPROVED', 'REJECTED', 'REPORTED'].includes(opts.moderationStatus)
  ) {
    where.moderationStatus = opts.moderationStatus as Prisma.EnumModerationStatusFilter;
  }
  if (opts.category && opts.category !== 'ALL') {
    where.category = opts.category;
  }
  if (opts.search?.trim()) {
    const q = opts.search.trim();
    where.OR = [
      { title: { contains: q, mode: 'insensitive' } },
      { category: { contains: q, mode: 'insensitive' } },
      { user: { username: { contains: q, mode: 'insensitive' } } },
    ];
  }

  const [total, roadmaps] = await Promise.all([
    prisma.roadmap.count({ where }),
    prisma.roadmap.findMany({
      where,
      skip,
      take: limit,
      orderBy: { updatedAt: 'desc' },
      select: {
        id: true,
        title: true,
        category: true,
        difficulty: true,
        visibility: true,
        status: true,
        isFeatured: true,
        moderationStatus: true,
        moderationReason: true,
        moderatedAt: true,
        clonedFromId: true,
        createdAt: true,
        updatedAt: true,
        user: { select: { id: true, username: true, name: true } },
        _count: { select: { sections: true, topics: true } },
      },
    }),
  ]);

  const roadmapIds = roadmaps.map((r) => r.id);
  const cloneCounts = new Map<string, number>();
  if (roadmapIds.length > 0) {
    const clones = await prisma.roadmap.findMany({
      where: { clonedFromId: { in: roadmapIds } },
      select: { clonedFromId: true },
    });
    for (const c of clones) {
      if (c.clonedFromId) {
        cloneCounts.set(c.clonedFromId, (cloneCounts.get(c.clonedFromId) ?? 0) + 1);
      }
    }
  }

  return {
    items: roadmaps.map((r) => ({
      id: r.id,
      title: r.title,
      category: r.category,
      difficulty: r.difficulty,
      visibility: r.visibility,
      status: r.status,
      isFeatured: r.isFeatured,
      moderationStatus: r.moderationStatus,
      moderationReason: r.moderationReason,
      moderatedAt: r.moderatedAt,
      createdAt: r.createdAt,
      updatedAt: r.updatedAt,
      creator: r.user,
      phaseCount: r._count.sections,
      topicCount: r._count.topics,
      cloneCount: cloneCounts.get(r.id) ?? 0,
    })),
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / limit)),
    },
  };
}

export async function getAdminRoadmapDetail(roadmapId: string) {
  const roadmap = await prisma.roadmap.findUnique({
    where: { id: roadmapId },
    include: {
      user: { select: { id: true, username: true, name: true } },
      sections: {
        orderBy: { orderIndex: 'asc' },
        include: {
          topics: {
            orderBy: { orderIndex: 'asc' },
            select: {
              id: true,
              title: true,
              difficulty: true,
              priority: true,
              estimatedMinutes: true,
              status: true,
            },
          },
        },
      },
      _count: { select: { resources: true } },
    },
  });

  if (!roadmap) throw new NotFoundError('Roadmap not found');
  const cloneCount = await prisma.roadmap.count({ where: { clonedFromId: roadmapId } });

  return {
    ...roadmap,
    cloneCount,
  };
}

export async function moderateAdminRoadmap(
  roadmapId: string,
  input: {
    moderationStatus?: 'NONE' | 'PENDING_REVIEW' | 'APPROVED' | 'REJECTED' | 'REPORTED';
    moderationReason?: string;
    visibility?: 'PUBLIC' | 'PRIVATE';
    status?: 'ACTIVE' | 'COMPLETED' | 'PAUSED' | 'ARCHIVED';
    isFeatured?: boolean;
  },
  actorId: string,
  ipAddress?: string,
) {
  const existing = await prisma.roadmap.findUnique({
    where: { id: roadmapId },
    select: {
      id: true,
      title: true,
      visibility: true,
      status: true,
      moderationStatus: true,
      isFeatured: true,
    },
  });
  if (!existing) throw new NotFoundError('Roadmap not found');

  // Note: Only updates this specific roadmap record. Private user clones have distinct IDs
  // and are never modified by public roadmap moderation actions.
  const updated = await prisma.$transaction(async (tx) => {
    const rm = await tx.roadmap.update({
      where: { id: roadmapId },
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
        ...(input.status !== undefined ? { status: input.status } : {}),
        ...(input.isFeatured !== undefined ? { isFeatured: input.isFeatured } : {}),
      },
      select: {
        id: true,
        title: true,
        visibility: true,
        status: true,
        isFeatured: true,
        moderationStatus: true,
        moderationReason: true,
        moderatedAt: true,
        updatedAt: true,
      },
    });

    await recordAdminAuditLog(
      {
        actorId,
        action: 'ROADMAP_MODERATED',
        targetType: 'Roadmap',
        targetId: roadmapId,
        metadata: {
          title: existing.title,
          previous: {
            visibility: existing.visibility,
            status: existing.status,
            moderationStatus: existing.moderationStatus,
            isFeatured: existing.isFeatured,
          },
          changes: input,
        },
        ipAddress: ipAddress ?? null,
      },
      tx,
    );

    return rm;
  });

  return updated;
}

export async function createAdminRoadmap(
  input: {
    title: string;
    description?: string;
    category: string;
    difficulty?: 'BEGINNER' | 'INTERMEDIATE' | 'ADVANCED' | 'EXPERT';
    dailyStudyMinutes?: number | null;
    visibility?: 'PUBLIC' | 'PRIVATE';
    isFeatured?: boolean;
    sections?: Array<{
      title: string;
      phaseLabel?: string | null;
      description?: string;
      topics?: Array<{
        title: string;
        description?: string;
        estimatedMinutes?: number;
        difficulty?: 'BEGINNER' | 'INTERMEDIATE' | 'ADVANCED' | 'EXPERT';
      }>;
    }>;
  },
  actorId: string,
  ipAddress?: string,
) {
  return prisma.$transaction(async (tx) => {
    const roadmap = await tx.roadmap.create({
      data: {
        userId: actorId,
        title: input.title,
        description: input.description ?? '',
        category: input.category,
        difficulty: input.difficulty ?? 'BEGINNER',
        dailyStudyMinutes: input.dailyStudyMinutes ?? 60,
        visibility: input.visibility ?? 'PUBLIC',
        status: 'ACTIVE',
        isFeatured: input.isFeatured ?? false,
        moderationStatus: 'APPROVED',
        moderatedAt: new Date(),
        moderatedById: actorId,
      },
    });

    const sections = input.sections ?? [];
    for (let sIdx = 0; sIdx < sections.length; sIdx++) {
      const sec = sections[sIdx];
      const createdSection = await tx.section.create({
        data: {
          roadmapId: roadmap.id,
          title: sec.title,
          phaseLabel: sec.phaseLabel?.trim() || `Phase ${sIdx + 1}`,
          description: sec.description ?? '',
          orderIndex: sIdx,
        },
      });

      const topics = sec.topics ?? [];
      for (let tIdx = 0; tIdx < topics.length; tIdx++) {
        const t = topics[tIdx];
        await tx.topic.create({
          data: {
            userId: actorId,
            roadmapId: roadmap.id,
            sectionId: createdSection.id,
            title: t.title,
            description: t.description ?? '',
            estimatedMinutes: t.estimatedMinutes ?? 60,
            difficulty: t.difficulty ?? input.difficulty ?? 'BEGINNER',
            orderIndex: tIdx,
          },
        });
      }
    }

    await recordAdminAuditLog(
      {
        actorId,
        action: 'ROADMAP_CREATED',
        targetType: 'Roadmap',
        targetId: roadmap.id,
        metadata: {
          title: roadmap.title,
          category: roadmap.category,
          visibility: roadmap.visibility,
          isFeatured: roadmap.isFeatured,
          sectionCount: sections.length,
        },
        ipAddress: ipAddress ?? null,
      },
      tx,
    );

    return roadmap;
  });
}
