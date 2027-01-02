import { isPublicRoadmap } from '../utils/publicRoadmap.js';
import crypto from 'node:crypto';
import {
  isReservedGraphKey,
  type CreateRoadmapFromGraphInput,
  type CreateRoadmapInput,
  type CreateSectionInput,
  type CreateTopicInput,
  type GraphEdgeInput,
  type GraphNodeInput,
  type TopicStatus,
  type UpdateRoadmapGraphInput,
  type UpdateRoadmapInput,
  type UpdateSectionInput,
  type UpdateTopicInput,
} from '@roadcode/shared';
import { Prisma } from '@prisma/client';
import { env } from '../config/env.js';
import { prisma } from '../db/prisma.js';
import { AppError, ConflictError, ForbiddenError, NotFoundError } from '../utils/errors.js';
import { hasUnlimitedUserQuotas } from '../utils/quotas.js';
import { calculateRoadmapProgress } from '../utils/progress.js';
import { getPlatformSettings } from './admin/settings.service.js';
import {
  getRoadmapCommunitySummaries,
  getUpstreamUpdateInfo,
} from './roadmapCommunity.service.js';

function escapeLikePattern(raw: string): string {
  return raw.replace(/[\\%_]/g, '\\$&');
}

function buildSectionPreviewsFromRows(raw: unknown, isPublicScope: boolean) {
  const arr = Array.isArray(raw) ? raw : [];
  return arr.map((sec) => {
    const s = sec as {
      id: string;
      title: string;
      phaseLabel: string | null;
      topics?: Array<{ id: string; title: string; status: string }>;
    };
    return {
      id: s.id,
      title: s.title,
      phaseLabel: s.phaseLabel,
      topics: (Array.isArray(s.topics) ? s.topics : []).map((t) => ({
        id: t.id,
        title: t.title,
        status: isPublicScope ? ('NOT_STARTED' as const) : (t.status as TopicStatus),
      })),
    };
  });
}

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
  const limit = Math.min(100, Math.max(1, Math.floor(Number(opts.limit) || 20)));
  const skip = (page - 1) * limit;

  if (scope === 'mine' && opts.status && opts.status !== 'ALL') {
    if (!['ACTIVE', 'COMPLETED', 'PAUSED', 'ARCHIVED'].includes(opts.status)) {
      throw new AppError(`Invalid roadmap status filter: ${opts.status}`, 400, 'INVALID_STATUS');
    }
  }

  const trimmedSearch = opts.search?.trim() || '';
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
    where.status = opts.status;
  }
  if (trimmedSearch) {
    where.OR = [
      { title: { contains: trimmedSearch, mode: 'insensitive' } },
      { description: { contains: trimmedSearch, mode: 'insensitive' } },
      { category: { contains: trimmedSearch, mode: 'insensitive' } },
    ];
  }

  if (typeof prisma.$queryRaw === 'function') {
    const conditions: Prisma.Sql[] =
      scope === 'public'
        ? [
            Prisma.sql`r."visibility" = 'PUBLIC'`,
            Prisma.sql`r."moderationStatus" IN ('NONE', 'APPROVED')`,
            Prisma.sql`r."status" IN ('ACTIVE', 'COMPLETED', 'PAUSED')`,
          ]
        : [Prisma.sql`r."userId" = ${userId}::uuid`];

    if (opts.category && opts.category !== 'ALL') {
      conditions.push(Prisma.sql`r."category" = ${opts.category}`);
    }
    if (scope === 'mine' && opts.status && opts.status !== 'ALL') {
      conditions.push(Prisma.sql`r."status"::text = ${opts.status}`);
    }
    if (trimmedSearch) {
      const like = `%${escapeLikePattern(trimmedSearch)}%`;
      conditions.push(
        Prisma.sql`(r."title" ILIKE ${like} ESCAPE '\\' OR r."description" ILIKE ${like} ESCAPE '\\' OR r."category" ILIKE ${like} ESCAPE '\\')`,
      );
    }

    const whereSql = Prisma.join(conditions, ' AND ');
    const orderBySql =
      scope === 'public'
        ? Prisma.sql`r."isFeatured" DESC, r."lastActivityAt" DESC, r."updatedAt" DESC, r."id" ASC`
        : Prisma.sql`r."lastActivityAt" DESC, r."updatedAt" DESC`;

    type RoadmapSummaryRow = {
      id: string;
      userId: string;
      ownerUsername: string;
      title: string;
      description: string;
      category: string;
      difficulty: string;
      targetDurationDays: number | null;
      targetCompletionDate: Date | null;
      dailyStudyMinutes: number | null;
      visibility: string;
      isFeatured: boolean;
      status: string;
      lastActivityAt: Date;
      createdAt: Date;
      updatedAt: Date;
      sectionCount: number;
      resourceCount: number;
      totalTopics: number;
      completedTopics: number;
      inProgressTopics: number;
      onHoldTopics: number;
      totalEstimatedMinutes: number;
      totalActualMinutes: number;
      sectionPreviews: unknown;
      likeCount: number;
      bookmarkCount: number;
      cloneCount: number;
      userLiked: boolean;
      userBookmarked: boolean;
      feedbackCount: number;
      avgHoursSpent: number | null;
      topDifficulty: string | null;
      totalCount: number;
    };

    const viewerLikedSql = userId
      ? Prisma.sql`COALESCE(BOOL_OR(rr."liked" AND rr."userId" = ${userId}::uuid), false)`
      : Prisma.sql`false`;
    const viewerBookmarkedSql = userId
      ? Prisma.sql`COALESCE(BOOL_OR(rr."bookmarked" AND rr."userId" = ${userId}::uuid), false)`
      : Prisma.sql`false`;

    const rows = await prisma.$queryRaw<RoadmapSummaryRow[]>`
      WITH paged AS (
        SELECT
          r."id",
          r."userId",
          r."title",
          r."description",
          r."category",
          r."difficulty"::text AS "difficulty",
          r."targetDurationDays",
          r."targetCompletionDate",
          r."dailyStudyMinutes",
          r."visibility"::text AS "visibility",
          r."isFeatured",
          r."status"::text AS "status",
          r."lastActivityAt",
          r."createdAt",
          r."updatedAt",
          COUNT(*) OVER()::int AS "totalCount"
        FROM "Roadmap" r
        WHERE ${whereSql}
        ORDER BY ${orderBySql}
        LIMIT ${limit} OFFSET ${skip}
      )
      SELECT
        r."id",
        r."userId",
        u."username" AS "ownerUsername",
        r."title",
        r."description",
        r."category",
        r."difficulty",
        r."targetDurationDays",
        r."targetCompletionDate",
        r."dailyStudyMinutes",
        r."visibility",
        r."isFeatured",
        r."status",
        r."lastActivityAt",
        r."createdAt",
        r."updatedAt",
        COALESCE(sc."sectionCount", 0)::int AS "sectionCount",
        COALESCE(rc."resourceCount", 0)::int AS "resourceCount",
        COALESCE(tp."totalTopics", 0)::int AS "totalTopics",
        COALESCE(tp."completedTopics", 0)::int AS "completedTopics",
        COALESCE(tp."inProgressTopics", 0)::int AS "inProgressTopics",
        COALESCE(tp."onHoldTopics", 0)::int AS "onHoldTopics",
        COALESCE(tp."totalEstimatedMinutes", 0)::int AS "totalEstimatedMinutes",
        COALESCE(tp."totalActualMinutes", 0)::int AS "totalActualMinutes",
        COALESCE(sp."sectionPreviews", '[]'::json) AS "sectionPreviews",
        COALESCE(rx."likeCount", 0)::int AS "likeCount",
        COALESCE(rx."bookmarkCount", 0)::int AS "bookmarkCount",
        COALESCE(rx."userLiked", false) AS "userLiked",
        COALESCE(rx."userBookmarked", false) AS "userBookmarked",
        COALESCE(cl."cloneCount", 0)::int AS "cloneCount",
        COALESCE(fb."feedbackCount", 0)::int AS "feedbackCount",
        fb."avgHoursSpent",
        fb."topDifficulty",
        r."totalCount"
      FROM paged r
      INNER JOIN "User" u ON u."id" = r."userId"
      LEFT JOIN LATERAL (
        SELECT COUNT(*)::int AS "sectionCount"
        FROM "Section" s
        WHERE s."roadmapId" = r."id"
      ) sc ON true
      LEFT JOIN LATERAL (
        SELECT COUNT(*)::int AS "resourceCount"
        FROM "Resource" res
        WHERE res."roadmapId" = r."id"
      ) rc ON true
      LEFT JOIN LATERAL (
        SELECT
          COUNT(*)::int AS "totalTopics",
          COUNT(*) FILTER (WHERE t."status" = 'COMPLETED')::int AS "completedTopics",
          COUNT(*) FILTER (WHERE t."status" = 'IN_PROGRESS')::int AS "inProgressTopics",
          COUNT(*) FILTER (WHERE t."status" = 'ON_HOLD')::int AS "onHoldTopics",
          COALESCE(SUM(t."estimatedMinutes"), 0)::int AS "totalEstimatedMinutes",
          COALESCE(SUM(t."actualMinutes"), 0)::int AS "totalActualMinutes"
        FROM "Topic" t
        WHERE t."roadmapId" = r."id"
      ) tp ON true
      LEFT JOIN LATERAL (
        SELECT
          COUNT(*) FILTER (WHERE rr."liked" = true)::int AS "likeCount",
          COUNT(*) FILTER (WHERE rr."bookmarked" = true)::int AS "bookmarkCount",
          ${viewerLikedSql} AS "userLiked",
          ${viewerBookmarkedSql} AS "userBookmarked"
        FROM "RoadmapReaction" rr
        WHERE rr."roadmapId" = r."id"
      ) rx ON true
      LEFT JOIN LATERAL (
        SELECT COUNT(*)::int AS "cloneCount"
        FROM "Roadmap" c
        WHERE c."clonedFromId" = r."id"
      ) cl ON true
      LEFT JOIN LATERAL (
        SELECT
          COUNT(*)::int AS "feedbackCount",
          ROUND(AVG(f."hoursSpent") FILTER (WHERE f."hoursSpent" > 0)::numeric, 1)::float AS "avgHoursSpent",
          (MODE() WITHIN GROUP (ORDER BY f."perceivedDifficulty") FILTER (WHERE f."perceivedDifficulty" IS NOT NULL))::text AS "topDifficulty"
        FROM "RoadmapFeedback" f
        WHERE f."roadmapId" = r."id"
      ) fb ON true
      LEFT JOIN LATERAL (
        SELECT json_agg(sec_json ORDER BY sec_json."orderIndex") AS "sectionPreviews"
        FROM (
          SELECT
            s."id",
            s."title",
            s."phaseLabel",
            s."orderIndex",
            COALESCE((
              SELECT json_agg(top_json ORDER BY top_json."orderIndex")
              FROM (
                SELECT t."id", t."title", t."status"::text AS "status", t."orderIndex"
                FROM "Topic" t
                WHERE t."sectionId" = s."id"
                ORDER BY t."orderIndex" ASC
                LIMIT 4
              ) top_json
            ), '[]'::json) AS "topics"
          FROM "Section" s
          WHERE s."roadmapId" = r."id"
          ORDER BY s."orderIndex" ASC
          LIMIT 4
        ) sec_json
      ) sp ON true
      ORDER BY ${orderBySql}
    `;

    const isPublicScope = scope === 'public';
    let total = Number(rows[0]?.totalCount ?? 0);
    if (rows.length === 0 && skip > 0) {
      const [result] = await prisma.$queryRaw<{ count: number }[]>`
        SELECT COUNT(*)::int AS "count"
        FROM "Roadmap" r
        WHERE ${whereSql}
      `;
      total = result.count;
    }

    const items = rows.map((rm) => {
      const totalTopics = Number(rm.totalTopics) || 0;
      const completedTopics = isPublicScope ? 0 : Number(rm.completedTopics) || 0;
      const inProgressTopics = isPublicScope ? 0 : Number(rm.inProgressTopics) || 0;
      const onHoldTopics = isPublicScope ? 0 : Number(rm.onHoldTopics) || 0;
      const notStartedTopics = isPublicScope
        ? totalTopics
        : Math.max(0, totalTopics - completedTopics - inProgressTopics - onHoldTopics);
      const percentage =
        totalTopics === 0 ? 0 : Math.round((completedTopics / totalTopics) * 100);

      return {
        id: rm.id,
        userId: rm.userId,
        ownerUsername: rm.ownerUsername,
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
        sectionCount: Number(rm.sectionCount) || 0,
        resourceCount: Number(rm.resourceCount) || 0,
        sectionPreviews: buildSectionPreviewsFromRows(rm.sectionPreviews, isPublicScope),
        progress: {
          totalTopics,
          completedTopics,
          inProgressTopics,
          onHoldTopics,
          notStartedTopics,
          percentage,
          totalEstimatedMinutes: Number(rm.totalEstimatedMinutes) || 0,
          totalActualMinutes: isPublicScope ? 0 : Number(rm.totalActualMinutes) || 0,
        },
        community: {
          likeCount: Number(rm.likeCount) || 0,
          bookmarkCount: Number(rm.bookmarkCount) || 0,
          cloneCount: Number(rm.cloneCount) || 0,
          userLiked: Boolean(rm.userLiked),
          userBookmarked: Boolean(rm.userBookmarked),
          feedbackCount: Number(rm.feedbackCount) || 0,
          avgHoursSpent:
            typeof rm.avgHoursSpent === 'number' && Number.isFinite(rm.avgHoursSpent)
              ? rm.avgHoursSpent
              : null,
          topDifficulty: (rm.topDifficulty as
            | 'BEGINNER'
            | 'INTERMEDIATE'
            | 'ADVANCED'
            | 'EXPERT'
            | null) ?? null,
        },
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

  const [total, roadmaps] = await Promise.all([
    prisma.roadmap.count({ where }),
    prisma.roadmap.findMany({
      where,
      skip,
      take: limit,
      orderBy:
        scope === 'public'
          ? [{ isFeatured: 'desc' }, { lastActivityAt: 'desc' }, { updatedAt: 'desc' }, { id: 'asc' }]
          : [{ lastActivityAt: 'desc' }, { updatedAt: 'desc' }],
      select: {
        id: true,
        userId: true,
        title: true,
        description: true,
        category: true,
        difficulty: true,
        targetDurationDays: true,
        targetCompletionDate: true,
        dailyStudyMinutes: true,
        visibility: true,
        isFeatured: true,
        status: true,
        lastActivityAt: true,
        createdAt: true,
        updatedAt: true,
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
  type FullRoadmapRow = {
    id: string;
    userId: string;
    title: string;
    description: string;
    category: string;
    difficulty: string;
    targetDurationDays: number | null;
    targetCompletionDate: Date | null;
    dailyStudyMinutes: number | null;
    visibility: string;
    status: string;
    isFeatured: boolean;
    moderationStatus: string;
    moderationReason: string;
    moderatedAt: Date | null;
    moderatedById: string | null;
    clonedFromId: string | null;
    upstreamSyncedAt?: Date | string | null;
    shareSlug?: string | null;
    shareProgressEnabled?: boolean;
    graphData: Prisma.JsonValue | null;
    lastActivityAt: Date;
    createdAt: Date;
    updatedAt: Date;
    ownerId: string;
    ownerUsername: string;
    sections: unknown;
    resources: unknown;
    attachments: unknown;
    likeCount?: number;
    bookmarkCount?: number;
    cloneCount?: number;
    userLiked?: boolean;
    userBookmarked?: boolean;
    feedbackCount?: number;
    avgHoursSpent?: number | null;
    topDifficulty?: string | null;
  };

  let roadmap: {
    id: string;
    userId: string;
    title: string;
    description: string;
    category: string;
    difficulty: string;
    targetDurationDays: number | null;
    targetCompletionDate: Date | null;
    dailyStudyMinutes: number | null;
    visibility: string;
    status: string;
    isFeatured: boolean;
    moderationStatus: string;
    moderationReason: string;
    moderatedAt: Date | null;
    moderatedById: string | null;
    clonedFromId: string | null;
    upstreamSyncedAt?: Date | string | null;
    shareSlug?: string | null;
    shareProgressEnabled?: boolean;
    graphData: Prisma.JsonValue | null;
    lastActivityAt: Date;
    createdAt: Date;
    updatedAt: Date;
    user: { id: string; username: string };
    sections: Array<{
      id: string;
      roadmapId: string;
      title: string;
      description: string;
      phaseLabel: string | null;
      orderIndex: number;
      createdAt: Date | string;
      updatedAt: Date | string;
      topics: Array<{
        id: string;
        sectionId: string;
        roadmapId: string;
        userId: string;
        title: string;
        description: string;
        notes: string;
        learningObjectives: Prisma.JsonValue;
        subtopics: Prisma.JsonValue;
        prerequisites: Prisma.JsonValue;
        difficulty: string;
        priority: string;
        estimatedMinutes: number;
        actualMinutes: number;
        status: string;
        orderIndex: number;
        isBookmarked: boolean;
        revisionCount: number;
        lastReviewedAt: Date | string | null;
        startedAt: Date | string | null;
        completedAt: Date | string | null;
        createdAt: Date | string;
        updatedAt: Date | string;
        resources: Array<{
          id: string;
          userId: string;
          roadmapId: string | null;
          sectionId?: string | null;
          topicId: string | null;
          title: string;
          url: string | null;
          description: string;
          type: string;
          visibility: string;
          notes: string;
          verified: boolean;
          moderationStatus: string;
          moderationReason: string;
          moderatedAt: Date | string | null;
          moderatedById: string | null;
          createdAt: Date | string;
          updatedAt: Date | string;
        }>;
      }>;
    }>;
    resources: Array<{
      id: string;
      userId: string;
      roadmapId: string | null;
      sectionId?: string | null;
      topicId: string | null;
      title: string;
      url: string | null;
      description: string;
      type: string;
      visibility: string;
      notes: string;
      verified: boolean;
      moderationStatus: string;
      moderationReason: string;
      moderatedAt: Date | string | null;
      moderatedById: string | null;
      createdAt: Date | string;
      updatedAt: Date | string;
    }>;
    attachments: Array<{
      id: string;
      roadmapId: string;
      fileName: string;
      fileType: string;
      mimeType: string;
      sizeBytes: number;
      createdAt: Date | string;
    }>;
  } | null = null;
  let inlinedCommunity: {
    likeCount: number;
    bookmarkCount: number;
    cloneCount: number;
    userLiked: boolean;
    userBookmarked: boolean;
    feedbackCount: number;
    avgHoursSpent: number | null;
    topDifficulty: 'BEGINNER' | 'INTERMEDIATE' | 'ADVANCED' | 'EXPERT' | null;
  } | null = null;

  if (typeof prisma.$queryRaw === 'function') {
    const rows = await prisma.$queryRaw<FullRoadmapRow[]>`
      SELECT
        r."id",
        r."userId",
        r."title",
        r."description",
        r."category",
        r."difficulty"::text AS "difficulty",
        r."targetDurationDays",
        r."targetCompletionDate",
        r."dailyStudyMinutes",
        r."visibility"::text AS "visibility",
        r."status"::text AS "status",
        r."isFeatured",
        r."moderationStatus"::text AS "moderationStatus",
        r."moderationReason",
        r."moderatedAt",
        r."moderatedById",
        r."clonedFromId",
        r."upstreamSyncedAt",
        r."shareSlug",
        r."shareProgressEnabled",
        r."graphData",
        r."lastActivityAt",
        r."createdAt",
        r."updatedAt",
        u."id" AS "ownerId",
        u."username" AS "ownerUsername",
        COALESCE((
          SELECT json_agg(sec_json ORDER BY sec_json."orderIndex" ASC)
          FROM (
            SELECT
              s."id",
              s."roadmapId",
              s."title",
              s."description",
              s."phaseLabel",
              s."orderIndex",
              to_char(s."createdAt", 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') AS "createdAt",
              to_char(s."updatedAt", 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') AS "updatedAt",
              COALESCE((
                SELECT json_agg(top_json ORDER BY top_json."orderIndex" ASC)
                FROM (
                  SELECT
                    t."id",
                    t."sectionId",
                    t."roadmapId",
                    t."userId",
                    t."title",
                    t."description",
                    t."notes",
                    t."learningObjectives",
                    t."subtopics",
                    t."prerequisites",
                    t."difficulty"::text AS "difficulty",
                    t."priority"::text AS "priority",
                    t."estimatedMinutes",
                    t."actualMinutes",
                    t."status"::text AS "status",
                    t."orderIndex",
                    t."isBookmarked",
                    t."revisionCount",
                    CASE WHEN t."lastReviewedAt" IS NULL THEN NULL ELSE to_char(t."lastReviewedAt", 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') END AS "lastReviewedAt",
                    CASE WHEN t."startedAt" IS NULL THEN NULL ELSE to_char(t."startedAt", 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') END AS "startedAt",
                    CASE WHEN t."completedAt" IS NULL THEN NULL ELSE to_char(t."completedAt", 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') END AS "completedAt",
                    to_char(t."createdAt", 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') AS "createdAt",
                    to_char(t."updatedAt", 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') AS "updatedAt",
                    COALESCE((
                      SELECT json_agg(
                        json_build_object(
                          'id', tr."id",
                          'userId', tr."userId",
                          'roadmapId', tr."roadmapId",
                          'sectionId', tr."sectionId",
                          'topicId', tr."topicId",
                          'title', tr."title",
                          'url', tr."url",
                          'description', tr."description",
                          'type', tr."type"::text,
                          'visibility', tr."visibility"::text,
                          'notes', tr."notes",
                          'verified', tr."verified",
                          'moderationStatus', tr."moderationStatus"::text,
                          'moderationReason', tr."moderationReason",
                          'moderatedAt', CASE WHEN tr."moderatedAt" IS NULL THEN NULL ELSE to_char(tr."moderatedAt", 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') END,
                          'moderatedById', tr."moderatedById",
                          'createdAt', to_char(tr."createdAt", 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'),
                          'updatedAt', to_char(tr."updatedAt", 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"')
                        )
                      )
                      FROM "Resource" tr
                      WHERE tr."topicId" = t."id"
                    ), '[]'::json) AS "resources"
                  FROM "Topic" t
                  WHERE t."sectionId" = s."id"
                  ORDER BY t."orderIndex" ASC
                ) top_json
              ), '[]'::json) AS "topics"
            FROM "Section" s
            WHERE s."roadmapId" = r."id"
            ORDER BY s."orderIndex" ASC
          ) sec_json
        ), '[]'::json) AS "sections",
        COALESCE((
          SELECT json_agg(
            json_build_object(
              'id', rr."id",
              'userId', rr."userId",
              'roadmapId', rr."roadmapId",
              'sectionId', rr."sectionId",
              'topicId', rr."topicId",
              'title', rr."title",
              'url', rr."url",
              'description', rr."description",
              'type', rr."type"::text,
              'visibility', rr."visibility"::text,
              'notes', rr."notes",
              'verified', rr."verified",
              'moderationStatus', rr."moderationStatus"::text,
              'moderationReason', rr."moderationReason",
              'moderatedAt', CASE WHEN rr."moderatedAt" IS NULL THEN NULL ELSE to_char(rr."moderatedAt", 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') END,
              'moderatedById', rr."moderatedById",
              'createdAt', to_char(rr."createdAt", 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'),
              'updatedAt', to_char(rr."updatedAt", 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"')
            ) ORDER BY rr."createdAt" DESC
          )
          FROM "Resource" rr
          WHERE rr."roadmapId" = r."id"
        ), '[]'::json) AS "resources",
        COALESCE((
          SELECT json_agg(
            json_build_object(
              'id', att."id",
              'roadmapId', att."roadmapId",
              'fileName', att."fileName",
              'fileType', att."fileType",
              'mimeType', att."mimeType",
              'sizeBytes', att."sizeBytes",
              'createdAt', to_char(att."createdAt", 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"')
            ) ORDER BY att."createdAt" DESC
          )
          FROM "RoadmapAttachment" att
          WHERE att."roadmapId" = r."id"
        ), '[]'::json) AS "attachments",
        COALESCE(rx."likeCount", 0)::int AS "likeCount",
        COALESCE(rx."bookmarkCount", 0)::int AS "bookmarkCount",
        COALESCE(rx."userLiked", false) AS "userLiked",
        COALESCE(rx."userBookmarked", false) AS "userBookmarked",
        (SELECT COUNT(*)::int FROM "Roadmap" c WHERE c."clonedFromId" = r."id") AS "cloneCount",
        COALESCE(fb."feedbackCount", 0)::int AS "feedbackCount",
        fb."avgHoursSpent",
        fb."topDifficulty"
      FROM "Roadmap" r
      INNER JOIN "User" u ON u."id" = r."userId"
      LEFT JOIN LATERAL (
        SELECT
          COUNT(*) FILTER (WHERE rr."liked" = true)::int AS "likeCount",
          COUNT(*) FILTER (WHERE rr."bookmarked" = true)::int AS "bookmarkCount",
          ${
            userId
              ? Prisma.sql`COALESCE(BOOL_OR(rr."liked" AND rr."userId" = ${userId}::uuid), false)`
              : Prisma.sql`false`
          } AS "userLiked",
          ${
            userId
              ? Prisma.sql`COALESCE(BOOL_OR(rr."bookmarked" AND rr."userId" = ${userId}::uuid), false)`
              : Prisma.sql`false`
          } AS "userBookmarked"
        FROM "RoadmapReaction" rr
        WHERE rr."roadmapId" = r."id"
      ) rx ON true
      LEFT JOIN LATERAL (
        SELECT
          COUNT(*)::int AS "feedbackCount",
          ROUND(AVG(f."hoursSpent") FILTER (WHERE f."hoursSpent" > 0)::numeric, 1)::float AS "avgHoursSpent",
          (MODE() WITHIN GROUP (ORDER BY f."perceivedDifficulty") FILTER (WHERE f."perceivedDifficulty" IS NOT NULL))::text AS "topDifficulty"
        FROM "RoadmapFeedback" f
        WHERE f."roadmapId" = r."id"
      ) fb ON true
      WHERE r."id" = ${roadmapId}::uuid
      LIMIT 1
    `;

    const row = rows[0];
    if (row) {
      inlinedCommunity = {
        likeCount: Number(row.likeCount) || 0,
        bookmarkCount: Number(row.bookmarkCount) || 0,
        cloneCount: Number(row.cloneCount) || 0,
        userLiked: Boolean(row.userLiked),
        userBookmarked: Boolean(row.userBookmarked),
        feedbackCount: Number(row.feedbackCount) || 0,
        avgHoursSpent:
          typeof row.avgHoursSpent === 'number' && Number.isFinite(row.avgHoursSpent)
            ? row.avgHoursSpent
            : null,
        topDifficulty: (row.topDifficulty as
          | 'BEGINNER'
          | 'INTERMEDIATE'
          | 'ADVANCED'
          | 'EXPERT'
          | null) ?? null,
      };
      roadmap = {
        ...row,
        user: { id: row.ownerId, username: row.ownerUsername },
        sections: Array.isArray(row.sections) ? row.sections : [],
        resources: Array.isArray(row.resources) ? row.resources : [],
        attachments: Array.isArray(row.attachments) ? row.attachments : [],
      };
    }
  } else {
    roadmap = await prisma.roadmap.findUnique({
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
  }

  if (!roadmap) {
    throw new NotFoundError('Roadmap not found');
  }

  const isOwner = roadmap.userId === userId;
  if (!isOwner && !isPublicRoadmap(roadmap)) {
    throw new ForbiddenError('You do not have access to this roadmap');
  }

  const sanitizePublicResource = <
    T extends {
      userId: string;
      visibility: string;
      moderationStatus: string;
      notes: string;
      moderatedById?: string | null;
      moderatedAt?: Date | string | null;
      moderationReason?: string | null;
    },
  >(
    res: T,
  ) => {
    const { moderatedById, moderatedAt, moderationReason, notes, ...rest } = res;
    return {
      ...rest,
      notes: res.userId === userId ? notes : '',
      ...(res.userId === userId ? { moderatedById, moderatedAt, moderationReason } : {}),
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
          lastReviewedAt: null,
          startedAt: null,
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
        shareSlug: null,
        shareProgressEnabled: false,
      };

  const [community, upstreamUpdate] = await Promise.all([
    inlinedCommunity
      ? Promise.resolve(inlinedCommunity)
      : getRoadmapCommunitySummaries([roadmap.id], userId).then(
          (m) =>
            m.get(roadmap.id) ?? {
              likeCount: 0,
              bookmarkCount: 0,
              cloneCount: 0,
              userLiked: false,
              userBookmarked: false,
              feedbackCount: 0,
              avgHoursSpent: null,
              topDifficulty: null,
            },
        ),
    isOwner && roadmap.clonedFromId
      ? getUpstreamUpdateInfo({
          id: roadmap.id,
          userId: roadmap.userId,
          clonedFromId: roadmap.clonedFromId,
          upstreamSyncedAt: (roadmap as { upstreamSyncedAt?: Date | string | null }).upstreamSyncedAt
            ? new Date((roadmap as { upstreamSyncedAt?: Date | string | null }).upstreamSyncedAt!)
            : null,
          createdAt:
            roadmap.createdAt instanceof Date ? roadmap.createdAt : new Date(roadmap.createdAt),
          sections: roadmap.sections.map((s) => ({
            title: s.title,
            topics: s.topics.map((t) => ({ title: t.title })),
          })),
        })
      : Promise.resolve(null),
  ]);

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
    community,
    upstreamUpdate,
  };
}

export async function lockUserQuotaRow(
  tx: Prisma.TransactionClient,
  userId: string,
): Promise<void> {
  if (typeof tx.$queryRaw !== 'function') return;
  const rows = await tx.$queryRaw<Array<{ id: string }>>`
    SELECT "id"
    FROM "User"
    WHERE "id" = ${userId}::uuid
    FOR NO KEY UPDATE
  `;
  if (rows.length === 0) {
    throw new NotFoundError('User not found');
  }
}

/** Ensures a user has not exceeded the maximum number of saved roadmaps. */
export async function assertRoadmapLimitNotReached(
  userId: string,
  client: Pick<Prisma.TransactionClient, 'roadmap'> & {
    user?: Pick<Prisma.TransactionClient['user'], 'findUnique'>;
  } = prisma,
  knownUnlimited?: boolean,
): Promise<void> {
  const unlimited =
    knownUnlimited ??
    hasUnlimitedUserQuotas(
      await (client.user ?? prisma.user).findUnique({
        where: { id: userId },
        select: { role: true, username: true },
      }),
    );
  if (unlimited) {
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

/** Ensures a user has enough remaining resource quota before adding or copying resources. */
export async function assertResourceLimitNotReached(
  userId: string,
  additionalCount: number,
  client: Pick<Prisma.TransactionClient, 'resource'> & {
    user?: Pick<Prisma.TransactionClient['user'], 'findUnique'>;
  } = prisma,
  knownUnlimited?: boolean,
  limitMessage?: string,
): Promise<void> {
  if (additionalCount <= 0) return;
  const unlimited =
    knownUnlimited ??
    hasUnlimitedUserQuotas(
      await (client.user ?? prisma.user).findUnique({
        where: { id: userId },
        select: { role: true, username: true },
      }),
    );
  if (unlimited) {
    return;
  }
  const existingCount = await client.resource.count({ where: { userId } });
  const limit = env.maxResourcesPerUser;
  if (existingCount + additionalCount > limit) {
    const remaining = Math.max(0, limit - existingCount);
    throw new AppError(
      limitMessage ??
        `Cloning this roadmap requires ${additionalCount} resource slot${additionalCount === 1 ? '' : 's'}, but you only have ${remaining} of ${limit} remaining.`,
      400,
      'RESOURCE_LIMIT_REACHED',
    );
  }
}

export async function createRoadmap(userId: string, input: CreateRoadmapInput) {
  const trimmedUrl = input.url?.trim() || '';
  const { settings } = await getPlatformSettings();
  if (input.visibility === 'PUBLIC' && !settings.allowPublicRoadmapSubmissions) {
    throw new ForbiddenError(
      'Public roadmap submissions are currently disabled by an administrator.',
      'PUBLIC_SUBMISSIONS_DISABLED',
    );
  }
  if (trimmedUrl && !settings.allowResourceSubmissions) {
    throw new ForbiddenError(
      'Resource submissions are currently disabled by an administrator.',
      'RESOURCE_SUBMISSIONS_DISABLED',
    );
  }
  const moderationStatus =
    input.visibility === 'PUBLIC' && settings.requireModerationForPublicRoadmaps
      ? 'PENDING_REVIEW'
      : 'NONE';

  const roadmap = await prisma.$transaction(
    async (tx) => {
      await lockUserQuotaRow(tx, userId);
      const user = await (tx.user ?? prisma.user).findUnique({
        where: { id: userId },
        select: { role: true, username: true },
      });
      const isUnlimited = hasUnlimitedUserQuotas(user);
      await assertRoadmapLimitNotReached(userId, tx, isUnlimited);
      if (trimmedUrl) {
        await assertResourceLimitNotReached(
          userId,
          1,
          tx,
          isUnlimited,
          `Maximum limit of ${env.maxResourcesPerUser} resources reached`,
        );
      }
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
      if (trimmedUrl) {
        await tx.resource.create({
          data: {
            userId,
            roadmapId: created.id,
            title: input.title,
            url: trimmedUrl,
            type: 'OTHER',
            visibility: input.visibility,
            verified: false,
          },
        });
      }
      return created;
    },
    { isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted },
  );

  return {
    ...roadmap,
    progress: calculateRoadmapProgress(roadmap.topics),
  };
}

export async function getRenewedModerationData(roadmap: {
  visibility: string;
  moderationStatus: string;
}): Promise<
  | {
      moderationStatus: 'PENDING_REVIEW';
      moderationReason: string;
      moderatedAt: null;
      moderatedById: null;
    }
  | Record<string, never>
> {
  if (roadmap.visibility !== 'PUBLIC' || roadmap.moderationStatus !== 'APPROVED') {
    return {};
  }
  const { settings } = await getPlatformSettings();
  if (!settings.requireModerationForPublicRoadmaps) {
    return {};
  }
  return {
    moderationStatus: 'PENDING_REVIEW',
    moderationReason: '',
    moderatedAt: null,
    moderatedById: null,
  };
}

function normalizeJsonValue(value: unknown): string {
  return JSON.stringify(value ?? []);
}

function normalizeSubtopicsMaterial(value: unknown): string {
  const arr = Array.isArray(value) ? value : [];
  return JSON.stringify(
    arr.map((item) => {
      if (typeof item === 'string') return { title: item };
      if (item && typeof item === 'object') {
        const rec = item as { id?: unknown; title?: unknown };
        return { id: rec.id ?? null, title: rec.title ?? '' };
      }
      return item;
    }),
  );
}

function graphMaterialSignature(
  nodes: Array<{
    id: string;
    kind: string;
    title: string;
    description?: string;
    url?: string;
    difficulty?: string;
    priority?: string;
    estimatedMinutes?: number;
  }>,
  edges: Array<{ source: string; target: string; label?: string }>,
): string {
  const normNodes = [...nodes]
    .map((n) => ({
      id: n.id,
      kind: n.kind,
      title: n.title,
      description: n.description ?? '',
      url: n.url?.trim() || null,
      difficulty: n.difficulty ?? null,
      priority: n.priority ?? null,
      estimatedMinutes: n.estimatedMinutes ?? null,
    }))
    .sort((a, b) => a.id.localeCompare(b.id));
  const normEdges = [...edges]
    .map((e) => ({ source: e.source, target: e.target, label: e.label?.trim() || '' }))
    .sort((a, b) =>
      `${a.source}->${a.target}:${a.label}`.localeCompare(`${b.source}->${b.target}:${b.label}`),
    );
  return JSON.stringify({ nodes: normNodes, edges: normEdges });
}

export async function updateRoadmap(roadmapId: string, userId: string, input: UpdateRoadmapInput) {
  const existing = await prisma.roadmap.findUnique({
    where: { id: roadmapId },
    select: {
      id: true,
      userId: true,
      title: true,
      description: true,
      category: true,
      difficulty: true,
      visibility: true,
      moderationStatus: true,
    },
  });

  if (!existing) throw new NotFoundError('Roadmap not found');
  if (existing.userId !== userId) throw new ForbiddenError('Access denied');

  const nextVisibility = input.visibility !== undefined ? input.visibility : existing.visibility;
  const materialChanged =
    (input.title !== undefined && input.title !== existing.title) ||
    (input.description !== undefined && input.description !== existing.description) ||
    (input.category !== undefined && input.category !== existing.category) ||
    (input.difficulty !== undefined && input.difficulty !== existing.difficulty);

  let moderationUpdate: {
    moderationStatus?: 'NONE' | 'PENDING_REVIEW';
    moderationReason?: string;
    moderatedAt?: Date | null;
    moderatedById?: string | null;
  } = {};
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
    } else if (materialChanged && settings.requireModerationForPublicRoadmaps) {
      moderationUpdate = {
        moderationStatus: 'PENDING_REVIEW',
        moderationReason: '',
        moderatedAt: null,
        moderatedById: null,
      };
    }
  } else if (materialChanged && nextVisibility === 'PUBLIC') {
    moderationUpdate = await getRenewedModerationData(existing);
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
  await prisma.$transaction(async (tx) => {
    let existing: { id: string; userId: string } | null;
    if (typeof tx.$queryRaw === 'function') {
      const rows = await tx.$queryRaw<Array<{ id: string; userId: string }>>`
        SELECT "id", "userId"
        FROM "Roadmap"
        WHERE "id" = ${roadmapId}::uuid
        FOR UPDATE
      `;
      existing = rows[0] ?? null;
    } else {
      existing = await tx.roadmap.findUnique({
        where: { id: roadmapId },
        select: { id: true, userId: true },
      });
    }

    if (!existing) throw new NotFoundError('Roadmap not found');
    if (existing.userId !== userId) throw new ForbiddenError('Access denied');

    const attachments = await tx.roadmapAttachment.findMany({
      where: { roadmapId, fileKey: { not: null } },
      select: { fileKey: true },
    });
    const fileKeys = Array.from(
      new Set(
        attachments
          .map((row) => row.fileKey)
          .filter((key): key is string => typeof key === 'string' && key.length > 0),
      ),
    );
    if (fileKeys.length > 0) {
      await tx.storageCleanupJob.createMany({
        data: fileKeys.map((fileKey) => ({
          fileKey,
          action: 'DELETE',
          nextAttemptAt: new Date(),
        })),
        skipDuplicates: true,
      });
    }

    await tx.roadmap.delete({ where: { id: roadmapId } });
  });
}

function toSafeIdMap(raw: unknown): Map<string, string> {
  const map = new Map<string, string>();
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return map;
  }
  for (const [key, value] of Object.entries(raw)) {
    if (isReservedGraphKey(key) || typeof value !== 'string') {
      continue;
    }
    map.set(key, value);
  }
  return map;
}

function idMapToRecord(map: Map<string, string>): Record<string, string> {
  const record: Record<string, string> = Object.create(null);
  for (const [key, value] of map.entries()) {
    if (isReservedGraphKey(key)) continue;
    record[key] = value;
  }
  return record;
}

function remapIdRecord(
  rawMap: unknown,
  idMap: Map<string, string>,
): Record<string, string> {
  const sourceMap = toSafeIdMap(rawMap);
  const remapped = new Map<string, string>();
  for (const [nodeId, oldId] of sourceMap.entries()) {
    const newId = idMap.get(oldId);
    if (newId) {
      remapped.set(nodeId, newId);
    }
  }
  return idMapToRecord(remapped);
}

function cloneGraphData(
  rawGraphData: Prisma.JsonValue | null | undefined,
  sectionIdMap: Map<string, string>,
  topicIdMap: Map<string, string>,
): Prisma.InputJsonValue | undefined {
  if (!rawGraphData || typeof rawGraphData !== 'object' || Array.isArray(rawGraphData)) {
    return undefined;
  }
  const cloned = structuredClone(rawGraphData) as Record<string, unknown>;
  cloned.topicNodeMap = remapIdRecord(cloned.topicNodeMap, topicIdMap);
  if ('sectionNodeMap' in cloned) {
    cloned.sectionNodeMap = remapIdRecord(cloned.sectionNodeMap, sectionIdMap);
  }
  return cloned as Prisma.InputJsonValue;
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
      resources: true,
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

  // Existing public resources may be copied even when new submissions are disabled.
  const { settings } = await getPlatformSettings();
  const resourcesToClone = settings.allowResourceSubmissions
    ? source.resources
    : source.resources.filter((resource) => resource.visibility === 'PUBLIC' &&
      !['REJECTED', 'REPORTED', 'PENDING_REVIEW'].includes(resource.moderationStatus));
  const incomingResourceCount = resourcesToClone.length;

  const cloned = await prisma.$transaction(
    async (tx) => {
      await lockUserQuotaRow(tx, userId);
      const destUser = await (tx.user ?? prisma.user).findUnique({
        where: { id: userId },
        select: { role: true, username: true },
      });
      const isUnlimited = hasUnlimitedUserQuotas(destUser);
      await assertRoadmapLimitNotReached(userId, tx, isUnlimited);
      await assertResourceLimitNotReached(userId, incomingResourceCount, tx, isUnlimited);

      const newRoadmap = await tx.roadmap.create({
        data: {
          userId,
          title: `${Array.from(source.title).slice(0, 133).join('')} (Copy)`,
          description: source.description,
          category: source.category,
          difficulty: source.difficulty,
          targetDurationDays: source.targetDurationDays,
          dailyStudyMinutes: source.dailyStudyMinutes,
          visibility: 'PRIVATE',
          status: 'ACTIVE',
          clonedFromId: source.id,
          upstreamSyncedAt: new Date(),
          upstreamIdentityInitialized: true,
        },
      });

      const canBatch =
        typeof tx.section.createMany === 'function' && typeof tx.topic.createMany === 'function';

      const sectionIdMap = new Map<string, string>();
      const topicIdMap = new Map<string, string>();

      if (canBatch) {
        const sectionRows = source.sections.map((sec) => {
          const newId = crypto.randomUUID();
          sectionIdMap.set(sec.id, newId);
          return {
            id: newId,
            roadmapId: newRoadmap.id,
            upstreamSectionId: sec.id,
            title: sec.title,
            description: sec.description,
            phaseLabel: sec.phaseLabel,
            orderIndex: sec.orderIndex,
          };
        });

        const topicRows = source.sections.flatMap((sec, sIdx) => {
          const newSectionId = sectionRows[sIdx].id;
          return sec.topics.map((top) => {
            const newTopicId = crypto.randomUUID();
            topicIdMap.set(top.id, newTopicId);
            return {
              id: newTopicId,
              sectionId: newSectionId,
              roadmapId: newRoadmap.id,
              upstreamTopicId: top.id,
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
            };
          });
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
              upstreamSectionId: sec.id,
              title: sec.title,
              description: sec.description,
              phaseLabel: sec.phaseLabel,
              orderIndex: sec.orderIndex,
            },
          });
          sectionIdMap.set(sec.id, newSec.id);

          for (const top of sec.topics) {
            const newTop = await tx.topic.create({
              data: {
                sectionId: newSec.id,
                roadmapId: newRoadmap.id,
                upstreamTopicId: top.id,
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
            topicIdMap.set(top.id, newTop.id);
          }
        }
      }

      if (resourcesToClone.length > 0) {
        const resourceRows = resourcesToClone.map((res) => ({
          id: crypto.randomUUID(),
          userId,
          roadmapId: newRoadmap.id,
          sectionId: res.sectionId ? (sectionIdMap.get(res.sectionId) ?? null) : null,
          topicId: res.topicId ? (topicIdMap.get(res.topicId) ?? null) : null,
          title: res.title,
          url: res.url,
          description: res.description,
          type: res.type,
          visibility: 'PRIVATE' as const,
          notes: '',
          verified: res.verified,
        }));

        if (typeof tx.resource?.createMany === 'function') {
          await tx.resource.createMany({ data: resourceRows });
        } else if (typeof tx.resource?.create === 'function') {
          for (const row of resourceRows) {
            await tx.resource.create({ data: row });
          }
        }
      }

      const clonedGraphData = cloneGraphData(source.graphData, sectionIdMap, topicIdMap);
      if (clonedGraphData !== undefined) {
        await tx.roadmap.update({
          where: { id: newRoadmap.id },
          data: { graphData: clonedGraphData },
        });
      }

      return newRoadmap;
    },
    {
      timeout: 60000,
      maxWait: 15000,
      isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted,
    },
  );

  return getRoadmapById(cloned.id, userId);
}

export async function createSection(roadmapId: string, userId: string, input: CreateSectionInput) {
  const [roadmap, count] = await Promise.all([
    prisma.roadmap.findUnique({
      where: { id: roadmapId },
      select: { id: true, userId: true, visibility: true, moderationStatus: true },
    }),
    input.orderIndex !== undefined
      ? Promise.resolve(0)
      : prisma.section.count({ where: { roadmapId } }),
  ]);
  if (!roadmap) throw new NotFoundError('Roadmap not found');
  if (roadmap.userId !== userId) throw new ForbiddenError('Access denied');

  const renewedModeration = await getRenewedModerationData(roadmap);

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
      data: { lastActivityAt: new Date(), ...renewedModeration },
    }),
  ]);

  return { ...section, topics: [] };
}

export async function updateSection(sectionId: string, userId: string, input: UpdateSectionInput) {
  const section = await prisma.section.findUnique({
    where: { id: sectionId },
    include: {
      roadmap: { select: { id: true, userId: true, visibility: true, moderationStatus: true } },
    },
  });
  if (!section) throw new NotFoundError('Section not found');
  if (section.roadmap.userId !== userId) throw new ForbiddenError('Access denied');

  const materialChanged =
    (input.title !== undefined && input.title !== section.title) ||
    (input.description !== undefined && input.description !== section.description) ||
    (input.phaseLabel !== undefined && input.phaseLabel !== section.phaseLabel) ||
    (input.orderIndex !== undefined && input.orderIndex !== section.orderIndex);
  const renewedModeration = materialChanged
    ? await getRenewedModerationData(section.roadmap)
    : {};

  const [updated] = await Promise.all([
    prisma.section.update({
      where: { id: sectionId },
      data: {
        ...(input.title !== undefined ? { title: input.title } : {}),
        ...(input.description !== undefined ? { description: input.description } : {}),
        ...(input.phaseLabel !== undefined ? { phaseLabel: input.phaseLabel } : {}),
        ...(input.orderIndex !== undefined ? { orderIndex: input.orderIndex } : {}),
      },
    }),
    ...(Object.keys(renewedModeration).length > 0
      ? [
          prisma.roadmap.update({
            where: { id: section.roadmapId },
            data: { lastActivityAt: new Date(), ...renewedModeration },
          }),
        ]
      : []),
  ]);
  return updated;
}

export async function deleteSection(sectionId: string, userId: string): Promise<void> {
  const section = await prisma.section.findUnique({
    where: { id: sectionId },
    include: {
      roadmap: { select: { id: true, userId: true, visibility: true, moderationStatus: true } },
    },
  });
  if (!section) throw new NotFoundError('Section not found');
  if (section.roadmap.userId !== userId) throw new ForbiddenError('Access denied');

  const renewedModeration = await getRenewedModerationData(section.roadmap);

  await Promise.all([
    prisma.section.delete({ where: { id: sectionId } }),
    ...(Object.keys(renewedModeration).length > 0
      ? [
          prisma.roadmap.update({
            where: { id: section.roadmapId },
            data: { lastActivityAt: new Date(), ...renewedModeration },
          }),
        ]
      : []),
  ]);
}

export async function reorderSections(
  userId: string,
  roadmapId: string,
  sectionIds: string[],
): Promise<void> {
  const [roadmap, existingSections] = await Promise.all([
    prisma.roadmap.findUnique({
      where: { id: roadmapId },
      select: { id: true, userId: true, visibility: true, moderationStatus: true },
    }),
    prisma.section.findMany({
      where: { roadmapId },
      orderBy: { orderIndex: 'asc' },
      select: { id: true, orderIndex: true },
    }),
  ]);
  if (!roadmap) throw new NotFoundError('Roadmap not found');
  if (roadmap.userId !== userId) throw new ForbiddenError('Access denied');

  if (sectionIds.length === 0) return;

  const existingOrder = new Map(existingSections.map((s) => [s.id, s.orderIndex]));
  const orderChanged = sectionIds.some(
    (id, index) => existingOrder.has(id) && existingOrder.get(id) !== index,
  );
  const renewedModeration = orderChanged ? await getRenewedModerationData(roadmap) : {};

  if (typeof prisma.$executeRaw === 'function') {
    const values = Prisma.join(
      sectionIds.map((id, index) => Prisma.sql`(${id}::uuid, ${index}::int)`),
    );
    await Promise.all([
      prisma.$executeRaw`
        UPDATE "Section" AS s
        SET "orderIndex" = v.ord, "updatedAt" = NOW()
        FROM (VALUES ${values}) AS v(id, ord)
        WHERE s."id" = v.id AND s."roadmapId" = ${roadmapId}::uuid
      `,
      ...(Object.keys(renewedModeration).length > 0
        ? [
            prisma.roadmap.update({
              where: { id: roadmapId },
              data: { lastActivityAt: new Date(), ...renewedModeration },
            }),
          ]
        : []),
    ]);
    return;
  }

  await prisma.$transaction([
    ...sectionIds.map((id, index) =>
      prisma.section.updateMany({
        where: { id, roadmapId },
        data: { orderIndex: index },
      }),
    ),
    ...(Object.keys(renewedModeration).length > 0
      ? [
          prisma.roadmap.update({
            where: { id: roadmapId },
            data: { lastActivityAt: new Date(), ...renewedModeration },
          }),
        ]
      : []),
  ]);
}

export async function createTopic(sectionId: string, userId: string, input: CreateTopicInput) {
  const section = await prisma.section.findUnique({
    where: { id: sectionId },
    include: {
      roadmap: { select: { id: true, userId: true, visibility: true, moderationStatus: true } },
    },
  });
  if (!section) throw new NotFoundError('Section not found');
  if (section.roadmap.userId !== userId) throw new ForbiddenError('Access denied');

  const count = await prisma.topic.count({ where: { sectionId } });
  const renewedModeration = await getRenewedModerationData(section.roadmap);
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
    await tx.roadmap.update({
      where: { id: section.roadmap.id },
      data: { lastActivityAt: now, ...renewedModeration },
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
      select: {
        id: true,
        userId: true,
        roadmapId: true,
        sectionId: true,
        title: true,
        description: true,
        learningObjectives: true,
        subtopics: true,
        prerequisites: true,
        difficulty: true,
        priority: true,
        estimatedMinutes: true,
        orderIndex: true,
        status: true,
        startedAt: true,
        roadmap: { select: { visibility: true, moderationStatus: true } },
      },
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

  const materialChanged =
    (input.sectionId !== undefined && input.sectionId !== existing.sectionId) ||
    (input.title !== undefined && input.title !== existing.title) ||
    (input.description !== undefined && input.description !== existing.description) ||
    (input.learningObjectives !== undefined &&
      normalizeJsonValue(input.learningObjectives) !==
        normalizeJsonValue(existing.learningObjectives)) ||
    (input.subtopics !== undefined &&
      normalizeSubtopicsMaterial(input.subtopics) !==
        normalizeSubtopicsMaterial(existing.subtopics)) ||
    (input.prerequisites !== undefined &&
      normalizeJsonValue(input.prerequisites) !== normalizeJsonValue(existing.prerequisites)) ||
    (input.difficulty !== undefined && input.difficulty !== existing.difficulty) ||
    (input.priority !== undefined && input.priority !== existing.priority) ||
    (input.estimatedMinutes !== undefined && input.estimatedMinutes !== existing.estimatedMinutes) ||
    (input.orderIndex !== undefined && input.orderIndex !== existing.orderIndex);
  const renewedModeration =
    materialChanged && existing.roadmap
      ? await getRenewedModerationData(existing.roadmap)
      : {};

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

  const [saved, resources] = await Promise.all([
    prisma.topic.update({
      where: { id: topicId },
      data: topicData,
    }),
    prisma.resource.findMany({ where: { topicId } }),
    prisma.roadmap.update({
      where: { id: existing.roadmapId },
      data: { lastActivityAt: now, ...renewedModeration },
    }),
  ]);
  return { ...saved, resources };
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
    select: { id: true, userId: true, roadmapId: true },
  });
  if (!existing) throw new NotFoundError('Topic not found');
  if (existing.userId !== userId) throw new ForbiddenError('Access denied');

  const now = new Date();
  return prisma.$transaction(async (tx) => {
    if (typeof tx.$queryRaw === 'function' && typeof tx.$executeRaw === 'function') {
      const updatedRows = await tx.$queryRaw<
        Array<{ id: string; roadmapId: string; lastReviewedAt: Date | null }>
      >`
        UPDATE "Topic"
        SET
          "revisionCount" = "revisionCount" + 1,
          "lastReviewedAt" = GREATEST(COALESCE("lastReviewedAt", ${now}), ${now}),
          "updatedAt" = GREATEST("updatedAt", ${now})
        WHERE "id" = ${topicId}::uuid AND "userId" = ${userId}::uuid
        RETURNING "id", "roadmapId", "lastReviewedAt"
      `;
      if (updatedRows.length === 0) {
        throw new NotFoundError('Topic not found');
      }
      const effectiveTimestamp = updatedRows[0].lastReviewedAt ?? now;
      await tx.$executeRaw`
        UPDATE "Roadmap"
        SET
          "lastActivityAt" = GREATEST("lastActivityAt", ${effectiveTimestamp}),
          "updatedAt" = GREATEST("updatedAt", ${effectiveTimestamp})
        WHERE "id" = ${updatedRows[0].roadmapId}::uuid
      `;
      const [updated, resources] = await Promise.all([
        tx.topic.findUniqueOrThrow({ where: { id: topicId } }),
        tx.resource.findMany({ where: { topicId } }),
      ]);
      return { ...updated, resources };
    }

    const updated = await tx.topic.update({
      where: { id: topicId },
      data: {
        revisionCount: { increment: 1 },
        lastReviewedAt: now,
      },
    });
    await tx.roadmap.update({
      where: { id: updated.roadmapId },
      data: { lastActivityAt: now },
    });
    const resources = await tx.resource.findMany({ where: { topicId } });
    return { ...updated, resources };
  });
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
    select: {
      id: true,
      userId: true,
      roadmapId: true,
      roadmap: { select: { visibility: true, moderationStatus: true } },
    },
  });
  if (!existing) throw new NotFoundError('Topic not found');
  if (existing.userId !== userId) throw new ForbiddenError('Access denied');

  const renewedModeration = existing.roadmap
    ? await getRenewedModerationData(existing.roadmap)
    : {};

  await Promise.all([
    prisma.topic.delete({ where: { id: topicId } }),
    prisma.roadmap.update({
      where: { id: existing.roadmapId },
      data: { lastActivityAt: new Date(), ...renewedModeration },
    }),
  ]);
}

export async function reorderTopics(
  userId: string,
  roadmapId: string,
  items: Array<{ id: string; sectionId: string; orderIndex: number }>,
): Promise<void> {
  const [roadmap, validSections, existingTopics] = await Promise.all([
    prisma.roadmap.findUnique({
      where: { id: roadmapId },
      select: { id: true, userId: true, visibility: true, moderationStatus: true },
    }),
    prisma.section.findMany({
      where: { roadmapId },
      select: { id: true },
    }),
    prisma.topic.findMany({
      where: { roadmapId, userId },
      select: { id: true, sectionId: true, orderIndex: true },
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

  const existingById = new Map(existingTopics.map((t) => [t.id, t]));
  const layoutChanged = items.some((item) => {
    const prev = existingById.get(item.id);
    return prev && (prev.sectionId !== item.sectionId || prev.orderIndex !== item.orderIndex);
  });
  const renewedModeration = layoutChanged ? await getRenewedModerationData(roadmap) : {};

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
        data: { lastActivityAt: new Date(), ...renewedModeration },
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
      data: { lastActivityAt: new Date(), ...renewedModeration },
    }),
  ]);
}

export function assertValidGraphData(nodes: GraphNodeInput[], edges: GraphEdgeInput[]): void {
  const details: Array<{ path: string; message: string }> = [];
  const nodeIds = new Set<string>();

  nodes.forEach((node, index) => {
    if (isReservedGraphKey(node.id)) {
      details.push({
        path: `nodes.${index}.id`,
        message: `Node ID "${node.id}" is reserved and cannot be used`,
      });
      return;
    }
    if (nodeIds.has(node.id)) {
      details.push({
        path: `nodes.${index}.id`,
        message: `Duplicate node ID "${node.id}"`,
      });
    } else {
      nodeIds.add(node.id);
    }
  });

  const edgeIds = new Set<string>();
  edges.forEach((edge, index) => {
    if (isReservedGraphKey(edge.id)) {
      details.push({
        path: `edges.${index}.id`,
        message: `Edge ID "${edge.id}" is reserved and cannot be used`,
      });
      return;
    }
    if (edgeIds.has(edge.id)) {
      details.push({
        path: `edges.${index}.id`,
        message: `Duplicate edge ID "${edge.id}"`,
      });
    } else {
      edgeIds.add(edge.id);
    }

    if (isReservedGraphKey(edge.source)) {
      details.push({
        path: `edges.${index}.source`,
        message: `Edge "${edge.id}" references reserved source node "${edge.source}"`,
      });
    } else if (!nodeIds.has(edge.source)) {
      details.push({
        path: `edges.${index}.source`,
        message: `Edge "${edge.id}" references missing source node "${edge.source}"`,
      });
    }
    if (isReservedGraphKey(edge.target)) {
      details.push({
        path: `edges.${index}.target`,
        message: `Edge "${edge.id}" references reserved target node "${edge.target}"`,
      });
    } else if (!nodeIds.has(edge.target)) {
      details.push({
        path: `edges.${index}.target`,
        message: `Edge "${edge.id}" references missing target node "${edge.target}"`,
      });
    }
    if (edge.source === edge.target) {
      details.push({
        path: `edges.${index}`,
        message: `Edge "${edge.id}" cannot connect node "${edge.source}" to itself`,
      });
    }
  });

  if (details.length > 0) {
    throw new AppError(details[0].message, 400, 'INVALID_GRAPH_DATA', details);
  }
}

function organizeGraphIntoSections(nodes: GraphNodeInput[], edges: GraphEdgeInput[]) {
  assertValidGraphData(nodes, edges);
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
      await lockUserQuotaRow(tx, userId);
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

      const topicNodeMap = new Map<string, string>();
      const sectionNodeMap = new Map<string, string>();
      const sectionIds = organized.map(() => crypto.randomUUID());
      organized.forEach((grp, sIdx) => {
        sectionNodeMap.set(grp.phase.id, sectionIds[sIdx]);
      });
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
          topicNodeMap.set(item.node.id, topicId);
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
            const id = topicNodeMap.get(item.node.id)!;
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
            topicNodeMap: idMapToRecord(topicNodeMap),
            sectionNodeMap: idMapToRecord(sectionNodeMap),
          } as unknown as Prisma.InputJsonValue,
        },
      });

      return roadmap.id;
    },
    { isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted },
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
      sections: {
        orderBy: { orderIndex: 'asc' },
        select: { id: true, title: true, orderIndex: true },
      },
    },
  });
  if (!existing) throw new NotFoundError('Roadmap not found');
  if (existing.userId !== userId) throw new ForbiddenError('Access denied');

  const organized = organizeGraphIntoSections(input.nodes, input.edges);
  const prevGraph =
    (existing.graphData as {
      nodes?: GraphNodeInput[];
      edges?: GraphEdgeInput[];
      topicNodeMap?: Record<string, string>;
      sectionNodeMap?: Record<string, string>;
    } | null) || {};
  const prevMap = toSafeIdMap(prevGraph.topicNodeMap);
  const prevSectionMap = toSafeIdMap(prevGraph.sectionNodeMap);
  const graphMaterialChanged =
    !Array.isArray(prevGraph.nodes) ||
    !Array.isArray(prevGraph.edges) ||
    graphMaterialSignature(prevGraph.nodes, prevGraph.edges) !==
      graphMaterialSignature(input.nodes, input.edges);
  const renewedModeration = graphMaterialChanged ? await getRenewedModerationData(existing) : {};
  const existingTopicsById = new Map(existing.topics.map((t) => [t.id, t]));
  const existingSectionsById = new Map(existing.sections.map((s) => [s.id, s]));
  // Reserve explicit node mappings before title-based fallback can claim them.
  const reservedTopicIds = new Set(
    input.nodes
      .filter((node) => node.kind === 'TOPIC')
      .map((node) => prevMap.get(node.id))
      .filter((id): id is string => Boolean(id)),
  );
  const reservedSectionIds = new Set<string>();
  for (const grp of organized) {
    const explicitId = prevSectionMap.get(grp.phase.id);
    if (explicitId && existingSectionsById.has(explicitId)) {
      reservedSectionIds.add(explicitId);
    }
  }
  for (const grp of organized) {
    if (!prevSectionMap.has(grp.phase.id) && grp.phase.id.startsWith('phase-')) {
      const legacyId = grp.phase.id.slice('phase-'.length);
      if (existingSectionsById.has(legacyId) && !reservedSectionIds.has(legacyId)) {
        reservedSectionIds.add(legacyId);
      }
    }
  }

  await prisma.$transaction(
    async (tx) => {
      const claim = await tx.roadmap.updateMany({ where: { id: roadmapId, userId, updatedAt: existing.updatedAt }, data: { lastActivityAt: new Date() } });
      if (claim.count !== 1) throw new ConflictError('Roadmap changed while saving. Refresh and try again.');
      const keptTopicIds = new Set<string>();
      const plannedTopicsByPhase = organized.map((grp) =>
        grp.topics.map((item) => {
          const matchedTopicId = prevMap.get(item.node.id);
          const matchedTopic =
            (matchedTopicId && !keptTopicIds.has(matchedTopicId)
              ? existingTopicsById.get(matchedTopicId)
              : undefined) ||
            existing.topics.find(
              (topic) =>
                !keptTopicIds.has(topic.id) &&
                !reservedTopicIds.has(topic.id) &&
                topic.title.trim().toLowerCase() === item.node.title.trim().toLowerCase(),
            );
          if (matchedTopic) {
            keptTopicIds.add(matchedTopic.id);
          }
          return { item, matchedTopic };
        }),
      );

      // Reuse stable existing section IDs so section-linked resources stay attached.
      const keptSectionIds = new Set<string>();
      const resolvedSectionIds = new Array<string | null>(organized.length).fill(null);

      // Pass 1a: explicit sectionNodeMap match
      for (let sIdx = 0; sIdx < organized.length; sIdx++) {
        const phaseId = organized[sIdx].phase.id;
        const explicitId = prevSectionMap.get(phaseId);
        if (explicitId && existingSectionsById.has(explicitId) && !keptSectionIds.has(explicitId)) {
          resolvedSectionIds[sIdx] = explicitId;
          keptSectionIds.add(explicitId);
        }
      }

      // Pass 1b: legacy phase-<sectionId> match for nodes without an explicit mapping
      for (let sIdx = 0; sIdx < organized.length; sIdx++) {
        if (resolvedSectionIds[sIdx]) continue;
        const phaseId = organized[sIdx].phase.id;
        if (!prevSectionMap.has(phaseId) && phaseId.startsWith('phase-')) {
          const legacyId = phaseId.slice('phase-'.length);
          if (existingSectionsById.has(legacyId) && !keptSectionIds.has(legacyId)) {
            resolvedSectionIds[sIdx] = legacyId;
            keptSectionIds.add(legacyId);
          }
        }
      }

      // Pass 2: case-insensitive title match among unclaimed, unreserved sections
      for (let sIdx = 0; sIdx < organized.length; sIdx++) {
        if (resolvedSectionIds[sIdx]) continue;
        const normalizedTitle = organized[sIdx].phase.title.trim().toLowerCase();
        const titleMatch = existing.sections.find(
          (sec) =>
            !keptSectionIds.has(sec.id) &&
            !reservedSectionIds.has(sec.id) &&
            sec.title.trim().toLowerCase() === normalizedTitle,
        );
        if (titleMatch) {
          resolvedSectionIds[sIdx] = titleMatch.id;
          keptSectionIds.add(titleMatch.id);
        }
      }

      // Pass 3: single default phase reuses the sole remaining unclaimed section
      if (organized.length === 1 && organized[0].phase.id === '__default_phase__' && !resolvedSectionIds[0]) {
        const remaining = existing.sections.filter((sec) => !keptSectionIds.has(sec.id));
        if (remaining.length === 1) {
          resolvedSectionIds[0] = remaining[0].id;
          keptSectionIds.add(remaining[0].id);
        }
      }

      // Pass 4: unmatched phase nodes inherit an unclaimed section via unique topic overlap
      const overlapByPhase = new Map<number, Map<string, number>>();
      const overlapBySection = new Map<string, Map<number, number>>();
      for (let sIdx = 0; sIdx < organized.length; sIdx++) {
        if (resolvedSectionIds[sIdx]) continue;
        for (const planned of plannedTopicsByPhase[sIdx]) {
          const oldSectionId = planned.matchedTopic?.sectionId;
          if (!oldSectionId || keptSectionIds.has(oldSectionId) || !existingSectionsById.has(oldSectionId)) {
            continue;
          }
          const phaseCounts = overlapByPhase.get(sIdx) ?? new Map<string, number>();
          phaseCounts.set(oldSectionId, (phaseCounts.get(oldSectionId) ?? 0) + 1);
          overlapByPhase.set(sIdx, phaseCounts);

          const sectionCounts = overlapBySection.get(oldSectionId) ?? new Map<number, number>();
          sectionCounts.set(sIdx, (sectionCounts.get(sIdx) ?? 0) + 1);
          overlapBySection.set(oldSectionId, sectionCounts);
        }
      }

      const candidatePairs: Array<{ sIdx: number; sectionId: string; count: number }> = [];
      for (const [sIdx, counts] of overlapByPhase.entries()) {
        for (const [sectionId, count] of counts.entries()) {
          candidatePairs.push({ sIdx, sectionId, count });
        }
      }
      candidatePairs.sort((a, b) => b.count - a.count);

      for (const { sIdx, sectionId, count } of candidatePairs) {
        if (resolvedSectionIds[sIdx] || keptSectionIds.has(sectionId)) continue;
        const phaseBest = Array.from(overlapByPhase.get(sIdx)?.entries() ?? []).filter(
          ([sid]) => !keptSectionIds.has(sid),
        );
        const phaseMax = Math.max(...phaseBest.map(([, c]) => c));
        const phaseTied = count < phaseMax || phaseBest.filter(([, c]) => c === count).length > 1;
        const sectionBest = Array.from(overlapBySection.get(sectionId)?.entries() ?? []).filter(
          ([idx]) => !resolvedSectionIds[idx],
        );
        const sectionMax = Math.max(...sectionBest.map(([, c]) => c));
        const sectionTied =
          count < sectionMax || sectionBest.filter(([, c]) => c === count).length > 1;
        if (phaseTied || sectionTied) continue;
        resolvedSectionIds[sIdx] = sectionId;
        keptSectionIds.add(sectionId);
      }

      const canBatch =
        typeof tx.section.createMany === 'function' && typeof tx.topic.createMany === 'function';

      const newSectionRows: Prisma.SectionCreateManyInput[] = [];
      const matchedSectionUpdates: Array<{
        id: string;
        data: Prisma.SectionUncheckedUpdateInput;
      }> = [];
      const nextSectionNodeMap = new Map<string, string>();
      const nextTopicNodeMap = new Map<string, string>();
      const newTopicRows: Prisma.TopicCreateManyInput[] = [];
      const matchedTopicUpdates: Array<{
        id: string;
        data: Prisma.TopicUncheckedUpdateInput;
      }> = [];

      for (let sIdx = 0; sIdx < organized.length; sIdx++) {
        const grp = organized[sIdx];
        const reusedSectionId = resolvedSectionIds[sIdx];
        const secId = reusedSectionId ?? crypto.randomUUID();
        nextSectionNodeMap.set(grp.phase.id, secId);

        if (reusedSectionId) {
          matchedSectionUpdates.push({
            id: reusedSectionId,
            data: {
              title: grp.phase.title,
              phaseLabel: grp.phaseLabel,
              description: grp.phase.description ?? '',
              orderIndex: sIdx,
            },
          });
        } else {
          newSectionRows.push({
            id: secId,
            roadmapId,
            title: grp.phase.title,
            phaseLabel: grp.phaseLabel,
            description: grp.phase.description ?? '',
            orderIndex: sIdx,
          });
        }

        const plannedTopics = plannedTopicsByPhase[sIdx];
        for (let tIdx = 0; tIdx < plannedTopics.length; tIdx++) {
          const { item, matchedTopic } = plannedTopics[tIdx];

          if (matchedTopic) {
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
                orderIndex: tIdx,
              },
            });
            nextTopicNodeMap.set(item.node.id, matchedTopic.id);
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
            nextTopicNodeMap.set(item.node.id, newId);
          }
        }
      }

      if (newSectionRows.length > 0) {
        if (canBatch) {
          await tx.section.createMany({ data: newSectionRows });
        } else {
          for (const data of newSectionRows) {
            await tx.section.create({ data });
          }
        }
      }

      for (const upd of matchedSectionUpdates) {
        await tx.section.update({ where: { id: upd.id }, data: upd.data });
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

      // Delete only topics and sections genuinely removed from the graph
      const removedTopicIds = existing.topics
        .filter((t) => !keptTopicIds.has(t.id))
        .map((t) => t.id);

      if (removedTopicIds.length > 0) {
        await tx.topic.deleteMany({ where: { id: { in: removedTopicIds } } });
      }

      const removedSectionIds = existing.sections
        .filter((s) => !keptSectionIds.has(s.id))
        .map((s) => s.id);

      if (removedSectionIds.length > 0) {
        await tx.section.deleteMany({ where: { id: { in: removedSectionIds } } });
      }

      await tx.roadmap.update({
        where: { id: roadmapId },
        data: {
          lastActivityAt: new Date(),
          ...renewedModeration,
          graphData: {
            nodes: input.nodes,
            edges: input.edges,
            topicNodeMap: idMapToRecord(nextTopicNodeMap),
            sectionNodeMap: idMapToRecord(nextSectionNodeMap),
          } as unknown as Prisma.InputJsonValue,
        },
      });
    },
    { timeout: 30000, maxWait: 10000 },
  );

  return getRoadmapById(roadmapId, userId);
}
