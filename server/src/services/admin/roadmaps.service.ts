import { Prisma } from '@prisma/client';
import {
  generatedRoadmapSchema,
  improvedRoadmapResponseSchema,
  type GeneratedRoadmap,
} from '@roadcode/shared';
import crypto from 'node:crypto';
import { prisma } from '../../db/prisma.js';
import { NotFoundError } from '../../utils/errors.js';
import { callGeminiStructured } from '../ai.service.js';
import { recordAdminAuditLog } from './audit.service.js';

function escapeLikePattern(raw: string): string {
  return raw.replace(/[\\%_]/g, '\\$&');
}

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
  const hasModFilter =
    opts.moderationStatus &&
    ['NONE', 'PENDING_REVIEW', 'APPROVED', 'REJECTED', 'REPORTED'].includes(opts.moderationStatus);
  if (hasModFilter) {
    where.moderationStatus = opts.moderationStatus as Prisma.EnumModerationStatusFilter;
  }
  if (opts.category && opts.category !== 'ALL') {
    where.category = opts.category;
  }
  const q = opts.search?.trim() || '';
  if (q) {
    where.OR = [
      { title: { contains: q, mode: 'insensitive' } },
      { category: { contains: q, mode: 'insensitive' } },
      { user: { username: { contains: q, mode: 'insensitive' } } },
    ];
  }

  if (typeof prisma.$queryRaw === 'function') {
    const conditions: Prisma.Sql[] = [];
    if (opts.visibility === 'PUBLIC' || opts.visibility === 'PRIVATE') {
      conditions.push(Prisma.sql`r."visibility"::text = ${opts.visibility}`);
    }
    if (hasModFilter) {
      conditions.push(Prisma.sql`r."moderationStatus"::text = ${opts.moderationStatus}`);
    }
    if (opts.category && opts.category !== 'ALL') {
      conditions.push(Prisma.sql`r."category" = ${opts.category}`);
    }
    if (q) {
      const like = `%${escapeLikePattern(q)}%`;
      conditions.push(
        Prisma.sql`(r."title" ILIKE ${like} ESCAPE '\\' OR r."category" ILIKE ${like} ESCAPE '\\' OR u."username" ILIKE ${like} ESCAPE '\\')`,
      );
    }

    const whereSql =
      conditions.length > 0 ? Prisma.sql`WHERE ${Prisma.join(conditions, ' AND ')}` : Prisma.empty;

    type AdminRoadmapRow = {
      id: string;
      title: string;
      category: string;
      difficulty: string;
      visibility: string;
      status: string;
      isFeatured: boolean;
      moderationStatus: string;
      moderationReason: string;
      moderatedAt: Date | null;
      createdAt: Date;
      updatedAt: Date;
      creatorId: string;
      creatorUsername: string;
      creatorName: string;
      phaseCount: number;
      topicCount: number;
      cloneCount: number;
      totalCount: number;
    };

    const rows = await prisma.$queryRaw<AdminRoadmapRow[]>`
      WITH paged AS (
        SELECT
          r."id",
          r."title",
          r."category",
          r."difficulty"::text AS "difficulty",
          r."visibility"::text AS "visibility",
          r."status"::text AS "status",
          r."isFeatured",
          r."moderationStatus"::text AS "moderationStatus",
          r."moderationReason",
          r."moderatedAt",
          r."createdAt",
          r."updatedAt",
          u."id" AS "creatorId",
          u."username" AS "creatorUsername",
          u."name" AS "creatorName",
          COUNT(*) OVER()::int AS "totalCount"
        FROM "Roadmap" r
        INNER JOIN "User" u ON u."id" = r."userId"
        ${whereSql}
        ORDER BY r."updatedAt" DESC
        LIMIT ${limit} OFFSET ${skip}
      )
      SELECT
        r."id",
        r."title",
        r."category",
        r."difficulty",
        r."visibility",
        r."status",
        r."isFeatured",
        r."moderationStatus",
        r."moderationReason",
        r."moderatedAt",
        r."createdAt",
        r."updatedAt",
        r."creatorId",
        r."creatorUsername",
        r."creatorName",
        COALESCE(sc."phaseCount", 0)::int AS "phaseCount",
        COALESCE(tc."topicCount", 0)::int AS "topicCount",
        COALESCE(cc."cloneCount", 0)::int AS "cloneCount",
        r."totalCount"
      FROM paged r
      LEFT JOIN LATERAL (
        SELECT COUNT(*)::int AS "phaseCount" FROM "Section" s WHERE s."roadmapId" = r."id"
      ) sc ON true
      LEFT JOIN LATERAL (
        SELECT COUNT(*)::int AS "topicCount" FROM "Topic" t WHERE t."roadmapId" = r."id"
      ) tc ON true
      LEFT JOIN LATERAL (
        SELECT COUNT(*)::int AS "cloneCount" FROM "Roadmap" c WHERE c."clonedFromId" = r."id"
      ) cc ON true
      ORDER BY r."updatedAt" DESC
    `;

    let total = Number(rows[0]?.totalCount ?? 0);
    if (rows.length === 0 && skip > 0) {
      const [result] = await prisma.$queryRaw<{ count: number }[]>`
        SELECT COUNT(*)::int AS "count"
        FROM "Roadmap" r
        INNER JOIN "User" u ON u."id" = r."userId"
        ${whereSql}
      `;
      total = result.count;
    }

    return {
      items: rows.map((r) => ({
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
        creator: {
          id: r.creatorId,
          username: r.creatorUsername,
          name: r.creatorName,
        },
        phaseCount: Number(r.phaseCount) || 0,
        topicCount: Number(r.topicCount) || 0,
        cloneCount: Number(r.cloneCount) || 0,
      })),
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.max(1, Math.ceil(total / limit)),
      },
    };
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
              description: true,
              learningObjectives: true,
              subtopics: true,
              prerequisites: true,
              difficulty: true,
              priority: true,
              estimatedMinutes: true,
              status: true,
              resources: {
                orderBy: { createdAt: 'asc' },
                select: {
                  id: true,
                  title: true,
                  type: true,
                  url: true,
                  description: true,
                  verified: true,
                },
              },
            },
          },
        },
      },
      resources: {
        orderBy: { createdAt: 'desc' },
        select: {
          id: true,
          sectionId: true,
          topicId: true,
          title: true,
          type: true,
          url: true,
          description: true,
          visibility: true,
          verified: true,
          createdAt: true,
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
      },
    });

    const sections = input.sections ?? [];
    const sectionRows = sections.map((sec, sIdx) => ({
      id: crypto.randomUUID(),
      roadmapId: roadmap.id,
      title: sec.title,
      phaseLabel: sec.phaseLabel?.trim() || `Phase ${sIdx + 1}`,
      description: sec.description ?? '',
      orderIndex: sIdx,
    }));
    const topicRows = sections.flatMap((sec, sIdx) =>
      (sec.topics ?? []).map((topic, tIdx) => ({
        id: crypto.randomUUID(),
        userId: actorId,
        roadmapId: roadmap.id,
        sectionId: sectionRows[sIdx].id,
        title: topic.title,
        description: topic.description ?? '',
        estimatedMinutes: topic.estimatedMinutes ?? 60,
        difficulty: topic.difficulty ?? input.difficulty ?? 'BEGINNER',
        orderIndex: tIdx,
      })),
    );

    if (typeof tx.section.createMany === 'function' && typeof tx.topic.createMany === 'function') {
      if (sectionRows.length > 0) await tx.section.createMany({ data: sectionRows });
      if (topicRows.length > 0) await tx.topic.createMany({ data: topicRows });
    } else {
      for (let sIdx = 0; sIdx < sections.length; sIdx++) {
        const sec = sections[sIdx];
        const createdSection = await tx.section.create({
          data: {
            roadmapId: roadmap.id,
            title: sec.title,
            phaseLabel: sectionRows[sIdx].phaseLabel,
            description: sec.description ?? '',
            orderIndex: sIdx,
          },
        });
        for (let tIdx = 0; tIdx < (sec.topics ?? []).length; tIdx++) {
          const topic = sec.topics![tIdx];
          await tx.topic.create({
            data: {
              userId: actorId,
              roadmapId: roadmap.id,
              sectionId: createdSection.id,
              title: topic.title,
              description: topic.description ?? '',
              estimatedMinutes: topic.estimatedMinutes ?? 60,
              difficulty: topic.difficulty ?? input.difficulty ?? 'BEGINNER',
              orderIndex: tIdx,
            },
          });
        }
      }
    }

    const approvedRoadmap = await tx.roadmap.update({
      where: { id: roadmap.id },
      data: { moderationStatus: 'APPROVED', moderatedAt: new Date(), moderatedById: actorId },
    });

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

    return approvedRoadmap;
  });
}

async function createGeneratedSectionsAndTopics(
  tx: Prisma.TransactionClient,
  roadmapId: string,
  userId: string,
  sections: GeneratedRoadmap['sections'],
  defaultDifficulty: 'BEGINNER' | 'INTERMEDIATE' | 'ADVANCED' | 'EXPERT',
) {
  if (typeof tx.section.createMany === 'function' && typeof tx.topic.createMany === 'function') {
    const sectionRows = sections.map((section, sIdx) => ({
      id: crypto.randomUUID(),
      roadmapId,
      title: section.title,
      phaseLabel: section.phaseLabel || `Phase ${sIdx + 1}`,
      description: section.description ?? '',
      orderIndex: sIdx,
    }));
    const topicRows = sections.flatMap((section, sIdx) =>
      section.topics.map((topic, tIdx) => ({
        id: crypto.randomUUID(),
        userId,
        roadmapId,
        sectionId: sectionRows[sIdx].id,
        title: topic.title,
        description: topic.description ?? '',
        learningObjectives: topic.learningObjectives ?? [],
        subtopics: (topic.subtopics ?? []).map((st, idx) => ({
          id: `st-${sIdx}-${tIdx}-${idx}-${crypto.randomBytes(3).toString('hex')}`,
          title: st,
          completed: false,
        })),
        prerequisites: topic.prerequisites ?? [],
        difficulty: topic.difficulty ?? defaultDifficulty,
        priority: topic.priority ?? 'MEDIUM',
        estimatedMinutes: topic.estimatedMinutes ?? 60,
        status: 'NOT_STARTED' as const,
        orderIndex: tIdx,
      })),
    );
    if (sectionRows.length > 0) await tx.section.createMany({ data: sectionRows });
    if (topicRows.length > 0) await tx.topic.createMany({ data: topicRows });
    return;
  }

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
  const systemInstruction = `You are Zuno AI, an expert curriculum architect for the ROADCODE learning platform.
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
        },
      });

      await createGeneratedSectionsAndTopics(
        tx,
        roadmap.id,
        actorId,
        draft.sections,
        draft.difficulty,
      );

      const approvedRoadmap = await tx.roadmap.update({
        where: { id: roadmap.id },
        data: { moderationStatus: 'APPROVED', moderatedAt: new Date(), moderatedById: actorId },
      });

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

      return approvedRoadmap;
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
Given the existing roadmap JSON and an admin instruction (which may include pasted topics or structural changes), return ONLY valid JSON matching this exact schema (no markdown fences, no commentary):
{
  "summary": "string (high-level summary of edits)",
  "rationale": ["string (bullet points explaining changes)"],
  "proposedRoadmap": {
    "title": "string (2-140 chars)",
    "description": "string",
    "category": "string (1-60 chars)",
    "difficulty": "BEGINNER" | "INTERMEDIATE" | "ADVANCED" | "EXPERT",
    "targetDurationDays": integer (1 to 1825),
    "dailyStudyMinutes": integer (15 to 720),
    "sections": [
      {
        "title": "string (1-140 chars)",
        "phaseLabel": "string",
        "description": "string",
        "topics": [
          {
            "title": "string (1-180 chars)",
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
}
Rules:
- Keep descriptions concise so the full JSON fits cleanly.
- Never fabricate URLs; set recommendedResources to [] unless exact official URLs were provided.`;

  const userPrompt = `Edit Preset: ${input.preset || 'CUSTOM'}
Admin Instruction: ${input.instruction}

Current Roadmap JSON:
${JSON.stringify(compactRoadmap)}`;

  const proposal = await callGeminiStructured(improvedRoadmapResponseSchema, {
    systemInstruction,
    userPrompt,
    temperature: 0.3,
    maxOutputTokens: 16384,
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

async function replaceAdminRoadmapContent(
  roadmapId: string,
  actorId: string,
  nextRoadmap: GeneratedRoadmap,
  opts: {
    auditAction: 'ROADMAP_AI_EDITED' | 'ROADMAP_MANUALLY_EDITED';
    visibility?: 'PUBLIC' | 'PRIVATE';
    isFeatured?: boolean;
    ipAddress?: string;
  },
) {
  const existing = await prisma.roadmap.findUnique({
    where: { id: roadmapId },
    include: {
      sections: {
        orderBy: { orderIndex: 'asc' },
        include: { topics: { orderBy: { orderIndex: 'asc' } } },
      },
    },
  });
  if (!existing) {
    throw new NotFoundError('Roadmap not found');
  }

  const normalize = (value: string) => value.trim().toLocaleLowerCase();
  const topicQueues = new Map<string, (typeof existing.sections)[number]['topics']>();
  const sectionTopicQueues = new Map<string, (typeof existing.sections)[number]['topics']>();
  for (const section of existing.sections) {
    const sectionKey = normalize(section.title);
    for (const topic of section.topics) {
      const topicKey = normalize(topic.title);
      topicQueues.set(topicKey, [...(topicQueues.get(topicKey) ?? []), topic]);
      const scopedKey = `${sectionKey}\u0000${topicKey}`;
      sectionTopicQueues.set(scopedKey, [...(sectionTopicQueues.get(scopedKey) ?? []), topic]);
    }
  }

  return prisma.$transaction(
    async (tx) => {
      const updated = await tx.roadmap.update({
        where: { id: roadmapId },
        data: {
          title: nextRoadmap.title,
          description: nextRoadmap.description ?? '',
          category: nextRoadmap.category,
          difficulty: nextRoadmap.difficulty,
          targetDurationDays: nextRoadmap.targetDurationDays,
          dailyStudyMinutes: nextRoadmap.dailyStudyMinutes,
          ...(opts.visibility !== undefined ? { visibility: opts.visibility } : {}),
          ...(opts.isFeatured !== undefined ? { isFeatured: opts.isFeatured } : {}),
          lastActivityAt: new Date(),
        },
        select: {
          id: true,
          title: true,
          category: true,
          difficulty: true,
          visibility: true,
          isFeatured: true,
          moderationStatus: true,
          updatedAt: true,
        },
      });

      const keptTopicIds = new Set<string>();
      const newSectionRows = nextRoadmap.sections.map((section, sIdx) => ({
        id: crypto.randomUUID(),
        roadmapId,
        title: section.title,
        phaseLabel: section.phaseLabel || `Phase ${sIdx + 1}`,
        description: section.description ?? '',
        orderIndex: sIdx,
      }));
      const newSectionIds = new Set<string>(newSectionRows.map((row) => row.id));

      const canBatch =
        typeof tx.section.createMany === 'function' &&
        typeof tx.topic.createMany === 'function' &&
        typeof tx.resource.createMany === 'function';

      if (canBatch) {
        if (newSectionRows.length > 0) {
          await tx.section.createMany({ data: newSectionRows });
        }

        const topicsToCreate: Prisma.TopicCreateManyInput[] = [];
        const topicsToUpdate: Array<{ id: string; data: Prisma.TopicUncheckedUpdateInput }> = [];
        const touchedTopicIds: string[] = [];
        const resourcesToCreate: Prisma.ResourceCreateManyInput[] = [];
        const isPublicRoadmap = existing.visibility === 'PUBLIC';
        const now = new Date();

        for (let sIdx = 0; sIdx < nextRoadmap.sections.length; sIdx++) {
          const section = nextRoadmap.sections[sIdx];
          const sectionId = newSectionRows[sIdx].id;

          for (let tIdx = 0; tIdx < section.topics.length; tIdx++) {
            const topic = section.topics[tIdx];
            const topicKey = normalize(topic.title);
            const scopedKey = `${normalize(section.title)}\u0000${topicKey}`;
            const scopedQueue = sectionTopicQueues.get(scopedKey);
            const fallbackQueue = topicQueues.get(topicKey);
            const preserved =
              scopedQueue?.shift() ??
              fallbackQueue?.find((candidate) => !keptTopicIds.has(candidate.id));
            const subtopicCompletion = new Map(
              (Array.isArray(preserved?.subtopics)
                ? (preserved.subtopics as Array<{ title?: string; completed?: boolean }>)
                : []
              ).map((item) => [normalize(item.title ?? ''), item.completed ?? false]),
            );
            const subtopics = (topic.subtopics ?? []).map((title, idx) => ({
              id: `st-${sIdx}-${tIdx}-${idx}-${crypto.randomBytes(3).toString('hex')}`,
              title,
              completed: subtopicCompletion.get(normalize(title)) ?? false,
            }));
            const baseData = {
              sectionId,
              title: topic.title,
              description: topic.description ?? '',
              learningObjectives: topic.learningObjectives ?? [],
              subtopics,
              prerequisites: topic.prerequisites ?? [],
              difficulty: topic.difficulty ?? nextRoadmap.difficulty,
              priority: topic.priority ?? 'MEDIUM',
              estimatedMinutes: topic.estimatedMinutes ?? 60,
              orderIndex: tIdx,
            };

            let targetTopicId: string;
            if (preserved) {
              keptTopicIds.add(preserved.id);
              targetTopicId = preserved.id;
              topicsToUpdate.push({ id: preserved.id, data: baseData });
            } else {
              targetTopicId = crypto.randomUUID();
              keptTopicIds.add(targetTopicId);
              topicsToCreate.push({
                id: targetTopicId,
                ...baseData,
                userId: existing.userId,
                roadmapId,
                status: 'NOT_STARTED',
                actualMinutes: 0,
              });
            }

            const validResources = (topic.recommendedResources ?? []).filter(
              (res): res is typeof res & { url: string } =>
                typeof res.url === 'string' && res.url.trim().length > 0,
            );
            if (
              opts.auditAction !== 'ROADMAP_AI_EDITED' ||
              !preserved ||
              validResources.length > 0
            ) {
              touchedTopicIds.push(targetTopicId);
            }
            for (const res of validResources) {
              resourcesToCreate.push({
                userId: existing.userId,
                roadmapId,
                topicId: targetTopicId,
                title: res.title.trim() || topic.title,
                type: res.type ?? 'DOCUMENTATION',
                url: res.url.trim(),
                description: res.description ?? '',
                visibility: existing.visibility,
                moderationStatus: isPublicRoadmap ? 'APPROVED' : 'NONE',
                moderatedById: isPublicRoadmap ? actorId : null,
                moderatedAt: isPublicRoadmap ? now : null,
                verified: true,
              });
            }
          }
        }

        if (topicsToCreate.length > 0) {
          await tx.topic.createMany({ data: topicsToCreate });
        }
        if (topicsToUpdate.length > 0) {
          await Promise.all(
            topicsToUpdate.map((entry) =>
              tx.topic.update({ where: { id: entry.id }, data: entry.data }),
            ),
          );
        }
        if (touchedTopicIds.length > 0) {
          await tx.resource.deleteMany({ where: { topicId: { in: touchedTopicIds } } });
        }
        if (resourcesToCreate.length > 0) {
          await tx.resource.createMany({ data: resourcesToCreate });
        }
      } else {
        for (let sIdx = 0; sIdx < nextRoadmap.sections.length; sIdx++) {
          const section = nextRoadmap.sections[sIdx];
          const sectionId = newSectionRows[sIdx].id;
          await tx.section.create({ data: newSectionRows[sIdx] });

          for (let tIdx = 0; tIdx < section.topics.length; tIdx++) {
            const topic = section.topics[tIdx];
            const topicKey = normalize(topic.title);
            const scopedKey = `${normalize(section.title)}\u0000${topicKey}`;
            const scopedQueue = sectionTopicQueues.get(scopedKey);
            const fallbackQueue = topicQueues.get(topicKey);
            const preserved =
              scopedQueue?.shift() ??
              fallbackQueue?.find((candidate) => !keptTopicIds.has(candidate.id));
            const subtopicCompletion = new Map(
              (Array.isArray(preserved?.subtopics)
                ? (preserved.subtopics as Array<{ title?: string; completed?: boolean }>)
                : []
              ).map((item) => [normalize(item.title ?? ''), item.completed ?? false]),
            );
            const subtopics = (topic.subtopics ?? []).map((title, idx) => ({
              id: `st-${sIdx}-${tIdx}-${idx}-${crypto.randomBytes(3).toString('hex')}`,
              title,
              completed: subtopicCompletion.get(normalize(title)) ?? false,
            }));
            const data = {
              sectionId,
              title: topic.title,
              description: topic.description ?? '',
              learningObjectives: topic.learningObjectives ?? [],
              subtopics,
              prerequisites: topic.prerequisites ?? [],
              difficulty: topic.difficulty ?? nextRoadmap.difficulty,
              priority: topic.priority ?? 'MEDIUM',
              estimatedMinutes: topic.estimatedMinutes ?? 60,
              orderIndex: tIdx,
            };

            let targetTopicId: string;
            if (preserved) {
              keptTopicIds.add(preserved.id);
              targetTopicId = preserved.id;
              await tx.topic.update({
                where: { id: preserved.id },
                data,
              });
            } else {
              const created = await tx.topic.create({
                data: {
                  ...data,
                  userId: existing.userId,
                  roadmapId,
                  status: 'NOT_STARTED',
                  actualMinutes: 0,
                },
              });
              targetTopicId = created.id;
              keptTopicIds.add(created.id);
            }

            const validResources = (topic.recommendedResources ?? []).filter(
              (res): res is typeof res & { url: string } =>
                typeof res.url === 'string' && res.url.trim().length > 0,
            );
            if (
              opts.auditAction !== 'ROADMAP_AI_EDITED' ||
              !preserved ||
              validResources.length > 0
            ) {
              await tx.resource.deleteMany({ where: { topicId: targetTopicId } });
            }
            if (validResources.length > 0) {
              const isPublicRoadmap = existing.visibility === 'PUBLIC';
              await tx.resource.createMany({
                data: validResources.map((res) => ({
                  userId: existing.userId,
                  roadmapId,
                  topicId: targetTopicId,
                  title: res.title.trim() || topic.title,
                  type: res.type ?? 'DOCUMENTATION',
                  url: res.url.trim(),
                  description: res.description ?? '',
                  visibility: existing.visibility,
                  moderationStatus: isPublicRoadmap ? 'APPROVED' : 'NONE',
                  moderatedById: isPublicRoadmap ? actorId : null,
                  moderatedAt: isPublicRoadmap ? new Date() : null,
                  verified: true,
                })),
              });
            }
          }
        }
      }

      const removedTopicIds = existing.sections
        .flatMap((section) => section.topics)
        .filter((topic) => !keptTopicIds.has(topic.id))
        .map((topic) => topic.id);
      const removedSectionIds = existing.sections
        .map((section) => section.id)
        .filter((id) => !newSectionIds.has(id));
      if (removedTopicIds.length > 0) {
        await tx.topic.deleteMany({ where: { id: { in: removedTopicIds } } });
      }
      if (removedSectionIds.length > 0) {
        await tx.section.deleteMany({ where: { id: { in: removedSectionIds } } });
      }

      await recordAdminAuditLog(
        {
          actorId,
          action: opts.auditAction,
          targetType: 'Roadmap',
          targetId: roadmapId,
          metadata: {
            previousTitle: existing.title,
            newTitle: updated.title,
            sectionCount: nextRoadmap.sections.length,
          },
          ipAddress: opts.ipAddress ?? null,
        },
        tx,
      );

      return updated;
    },
    { timeout: 30000, maxWait: 10000 },
  );
}

export async function applyAdminRoadmapAiEdit(
  roadmapId: string,
  actorId: string,
  proposedRoadmap: GeneratedRoadmap,
  ipAddress?: string,
) {
  return replaceAdminRoadmapContent(roadmapId, actorId, proposedRoadmap, {
    auditAction: 'ROADMAP_AI_EDITED',
    ipAddress,
  });
}

export async function updateAdminRoadmap(
  roadmapId: string,
  actorId: string,
  input: {
    roadmap: GeneratedRoadmap;
    visibility?: 'PUBLIC' | 'PRIVATE';
    isFeatured?: boolean;
  },
  ipAddress?: string,
) {
  return replaceAdminRoadmapContent(roadmapId, actorId, input.roadmap, {
    auditAction: 'ROADMAP_MANUALLY_EDITED',
    visibility: input.visibility,
    isFeatured: input.isFeatured,
    ipAddress,
  });
}

export async function addAdminRoadmapResource(
  roadmapId: string,
  actorId: string,
  input: {
    sectionId?: string | null;
    topicId?: string | null;
    title: string;
    url: string;
    type?: 'DOCUMENTATION' | 'YOUTUBE' | 'COURSE' | 'ARTICLE' | 'GITHUB' | 'BOOK' | 'OTHER';
    description?: string;
  },
  ipAddress?: string,
) {
  const roadmap = await prisma.roadmap.findUnique({
    where: { id: roadmapId },
    select: { id: true, userId: true, visibility: true },
  });
  if (!roadmap) {
    throw new NotFoundError('Roadmap not found');
  }

  if (input.sectionId) {
    const section = await prisma.section.findFirst({
      where: { id: input.sectionId, roadmapId },
      select: { id: true },
    });
    if (!section) {
      throw new NotFoundError('Section not found on this roadmap');
    }
  }

  if (input.topicId) {
    const topic = await prisma.topic.findFirst({
      where: { id: input.topicId, roadmapId },
      select: { id: true },
    });
    if (!topic) {
      throw new NotFoundError('Topic not found on this roadmap');
    }
  }

  const created = await prisma.resource.create({
    data: {
      userId: roadmap.userId,
      roadmapId,
      sectionId: input.sectionId ?? null,
      topicId: input.topicId ?? null,
      title: input.title.trim(),
      url: input.url.trim(),
      description: input.description ?? '',
      type: input.type ?? 'YOUTUBE',
      visibility: roadmap.visibility,
      verified: true,
    },
  });

  await recordAdminAuditLog({
    actorId,
    action: 'ROADMAP_RESOURCE_ADDED',
    targetType: 'Roadmap',
    targetId: roadmapId,
    metadata: {
      resourceId: created.id,
      sectionId: created.sectionId,
      title: created.title,
      type: created.type,
    },
    ipAddress: ipAddress ?? null,
  });

  return created;
}

export async function deleteAdminRoadmapResource(
  roadmapId: string,
  resourceId: string,
  actorId: string,
  ipAddress?: string,
) {
  const existing = await prisma.resource.findFirst({
    where: {
      id: resourceId,
      OR: [{ roadmapId }, { topic: { roadmapId } }, { section: { roadmapId } }],
    },
    select: { id: true, title: true, type: true },
  });
  if (!existing) {
    throw new NotFoundError('Resource not found on this roadmap');
  }

  await prisma.resource.delete({ where: { id: resourceId } });

  await recordAdminAuditLog({
    actorId,
    action: 'ROADMAP_RESOURCE_DELETED',
    targetType: 'Roadmap',
    targetId: roadmapId,
    metadata: {
      resourceId: existing.id,
      title: existing.title,
      type: existing.type,
    },
    ipAddress: ipAddress ?? null,
  });

  return { deleted: true, id: existing.id };
}
