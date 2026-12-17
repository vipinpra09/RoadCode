import type { Prisma } from '@prisma/client';
import {
  generatedRoadmapSchema,
  improvedRoadmapResponseSchema,
  type GeneratedRoadmap,
} from '@zuno/shared';
import crypto from 'node:crypto';
import { prisma } from '../../db/prisma.js';
import { NotFoundError } from '../../utils/errors.js';
import { callGeminiStructured } from '../ai.service.js';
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

async function createGeneratedSectionsAndTopics(
  tx: Prisma.TransactionClient,
  roadmapId: string,
  userId: string,
  sections: GeneratedRoadmap['sections'],
  defaultDifficulty: 'BEGINNER' | 'INTERMEDIATE' | 'ADVANCED' | 'EXPERT',
) {
  for (let sIdx = 0; sIdx < sections.length; sIdx++) {
    const sec = sections[sIdx];
    const createdSection = await tx.section.create({
      data: {
        roadmapId,
        title: sec.title,
        phaseLabel: sec.phaseLabel || `Phase ${sIdx + 1}`,
        description: sec.description ?? '',
        orderIndex: sIdx,
      },
    });

    for (let tIdx = 0; tIdx < sec.topics.length; tIdx++) {
      const top = sec.topics[tIdx];
      await tx.topic.create({
        data: {
          userId,
          roadmapId,
          sectionId: createdSection.id,
          title: top.title,
          description: top.description ?? '',
          learningObjectives: top.learningObjectives ?? [],
          subtopics: (top.subtopics ?? []).map((st, idx) => ({
            id: `st-${sIdx}-${tIdx}-${idx}-${crypto.randomBytes(3).toString('hex')}`,
            title: st,
            completed: false,
          })),
          prerequisites: top.prerequisites ?? [],
          difficulty: top.difficulty ?? defaultDifficulty,
          priority: top.priority ?? 'MEDIUM',
          estimatedMinutes: top.estimatedMinutes ?? 60,
          status: 'NOT_STARTED',
          orderIndex: tIdx,
        },
      });
    }
  }
}

export async function generateAdminRoadmapWithAi(
  actorId: string,
  input: {
    pastedRoadmap: string;
    title?: string;
    category?: string;
    difficulty?: 'BEGINNER' | 'INTERMEDIATE' | 'ADVANCED' | 'EXPERT';
    model?: string;
  },
) {
  const systemInstruction = `You are Zuno AI, an expert curriculum architect for the ZUNO learning platform.
An administrator is creating a curated PUBLIC roadmap by pasting their own roadmap outline, syllabus, markdown, or topic prompt.
Return ONLY valid JSON matching this exact schema (no markdown fences, no commentary):
{
  "title": "string (2-140 chars)",
  "description": "string (clear summary)",
  "category": "string (e.g. Computer Science, Web Development, Data Science, Systems, AI/ML)",
  "difficulty": "BEGINNER" | "INTERMEDIATE" | "ADVANCED" | "EXPERT",
  "targetDurationDays": integer (1 to 1825),
  "dailyStudyMinutes": integer (15 to 720),
  "sections": [
    {
      "title": "string",
      "phaseLabel": "string (e.g. Phase 1)",
      "description": "string",
      "topics": [
        {
          "title": "string",
          "description": "string",
          "difficulty": "BEGINNER" | "INTERMEDIATE" | "ADVANCED" | "EXPERT",
          "priority": "LOW" | "MEDIUM" | "HIGH" | "CRITICAL",
          "estimatedMinutes": integer (10 to 2400),
          "prerequisites": ["string"],
          "learningObjectives": ["string"],
          "subtopics": ["string"],
          "recommendedResources": []
        }
      ]
    }
  ]
}
Rules:
- If the admin pasted a structured list, outline, or syllabus, faithfully preserve ALL of their phases, topics, and ordering while enriching descriptions, subtopics, prerequisites, learningObjectives, and realistic estimatedMinutes.
- If the admin pasted a short topic/prompt, design a comprehensive 3-6 phase roadmap.
- Never fabricate URLs; keep recommendedResources empty ([]) unless exact official URLs were provided.`;

  const userPrompt = `Optional Title Hint: ${input.title || 'Infer from pasted content'}
Optional Category Hint: ${input.category || 'Infer from pasted content'}
Optional Difficulty Hint: ${input.difficulty || 'Infer from pasted content'}

Pasted Roadmap / Curriculum Content:
${input.pastedRoadmap}`;

  const draft = await callGeminiStructured(generatedRoadmapSchema, {
    systemInstruction,
    userPrompt,
    temperature: 0.3,
    model: input.model,
    userId: actorId,
    feature: 'admin_ai_generate_roadmap',
  });

  return { draft };
}

export async function saveAdminAiRoadmap(
  actorId: string,
  input: { draft: GeneratedRoadmap; isFeatured?: boolean },
  ipAddress?: string,
) {
  const { draft } = input;
  return prisma.$transaction(
    async (tx) => {
      const roadmap = await tx.roadmap.create({
        data: {
          userId: actorId,
          title: draft.title,
          description: draft.description ?? '',
          category: draft.category,
          difficulty: draft.difficulty,
          targetDurationDays: draft.targetDurationDays,
          dailyStudyMinutes: draft.dailyStudyMinutes,
          visibility: 'PUBLIC',
          status: 'ACTIVE',
          isFeatured: input.isFeatured ?? false,
          moderationStatus: 'APPROVED',
          moderatedAt: new Date(),
          moderatedById: actorId,
        },
      });

      await createGeneratedSectionsAndTopics(
        tx,
        roadmap.id,
        actorId,
        draft.sections,
        draft.difficulty,
      );

      await recordAdminAuditLog(
        {
          actorId,
          action: 'ROADMAP_CREATED',
          targetType: 'Roadmap',
          targetId: roadmap.id,
          metadata: {
            source: 'AI',
            title: roadmap.title,
            category: roadmap.category,
            visibility: 'PUBLIC',
            isFeatured: roadmap.isFeatured,
            sectionCount: draft.sections.length,
          },
          ipAddress: ipAddress ?? null,
        },
        tx,
      );

      return roadmap;
    },
    { timeout: 30000, maxWait: 10000 },
  );
}

export async function proposeAdminRoadmapEditWithAi(
  roadmapId: string,
  actorId: string,
  input: { instruction: string; preset?: string; model?: string },
) {
  const roadmap = await prisma.roadmap.findUnique({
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

  if (!roadmap) {
    throw new NotFoundError('Roadmap not found');
  }

  const compactRoadmap = {
    title: roadmap.title,
    description: roadmap.description,
    category: roadmap.category,
    difficulty: roadmap.difficulty,
    targetDurationDays: roadmap.targetDurationDays ?? 60,
    dailyStudyMinutes: roadmap.dailyStudyMinutes ?? 90,
    sections: roadmap.sections.map((s) => ({
      title: s.title,
      phaseLabel: s.phaseLabel || 'Phase',
      description: s.description,
      topics: s.topics.map((t) => ({
        title: t.title,
        description: t.description,
        difficulty: t.difficulty,
        priority: t.priority,
        estimatedMinutes: t.estimatedMinutes,
        prerequisites: t.prerequisites,
        learningObjectives: t.learningObjectives,
        subtopics: Array.isArray(t.subtopics)
          ? (t.subtopics as Array<{ title?: string } | string>).map((st) =>
              typeof st === 'string' ? st : st.title || '',
            )
          : [],
      })),
    })),
  };

  const systemInstruction = `You are Zuno AI, a learning roadmap editor assisting an administrator in updating a public roadmap.
Given the existing roadmap JSON and an admin instruction (which may include pasted topics or structural changes), return ONLY valid JSON:
{
  "summary": "string (high-level summary of edits)",
  "rationale": ["string (bullet points explaining changes)"],
  "proposedRoadmap": { ...same exact schema as generatedRoadmapSchema... }
}
Never fabricate URLs; set recommendedResources to [] unless exact URLs were provided.`;

  const userPrompt = `Edit Preset: ${input.preset || 'CUSTOM'}
Admin Instruction: ${input.instruction}

Current Roadmap JSON:
${JSON.stringify(compactRoadmap)}`;

  const proposal = await callGeminiStructured(improvedRoadmapResponseSchema, {
    systemInstruction,
    userPrompt,
    temperature: 0.35,
    model: input.model,
    userId: actorId,
    feature: 'admin_ai_edit_roadmap',
  });

  return {
    roadmap: {
      id: roadmap.id,
      title: roadmap.title,
      visibility: roadmap.visibility,
      moderationStatus: roadmap.moderationStatus,
    },
    proposal,
  };
}

export async function applyAdminRoadmapAiEdit(
  roadmapId: string,
  actorId: string,
  proposedRoadmap: GeneratedRoadmap,
  ipAddress?: string,
) {
  const existing = await prisma.roadmap.findUnique({
    where: { id: roadmapId },
    select: { id: true, title: true, userId: true },
  });
  if (!existing) {
    throw new NotFoundError('Roadmap not found');
  }

  return prisma.$transaction(
    async (tx) => {
      const updated = await tx.roadmap.update({
        where: { id: roadmapId },
        data: {
          title: proposedRoadmap.title,
          description: proposedRoadmap.description ?? '',
          category: proposedRoadmap.category,
          difficulty: proposedRoadmap.difficulty,
          targetDurationDays: proposedRoadmap.targetDurationDays,
          dailyStudyMinutes: proposedRoadmap.dailyStudyMinutes,
          lastActivityAt: new Date(),
        },
        select: {
          id: true,
          title: true,
          category: true,
          difficulty: true,
          visibility: true,
          moderationStatus: true,
          updatedAt: true,
        },
      });

      await tx.topic.deleteMany({ where: { roadmapId } });
      await tx.section.deleteMany({ where: { roadmapId } });

      await createGeneratedSectionsAndTopics(
        tx,
        roadmapId,
        existing.userId,
        proposedRoadmap.sections,
        proposedRoadmap.difficulty,
      );

      await recordAdminAuditLog(
        {
          actorId,
          action: 'ROADMAP_AI_EDITED',
          targetType: 'Roadmap',
          targetId: roadmapId,
          metadata: {
            previousTitle: existing.title,
            newTitle: updated.title,
            sectionCount: proposedRoadmap.sections.length,
          },
          ipAddress: ipAddress ?? null,
        },
        tx,
      );

      return updated;
    },
    { timeout: 30000, maxWait: 10000 },
  );
}
