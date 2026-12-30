import { isPublicRoadmap } from '../utils/publicRoadmap.js';
import type {
  Difficulty,
  RoadmapCommunitySummary,
  RoadmapFeedbackEntry,
  RoadmapFeedbackInput,
  RoadmapUpstreamUpdateInfo,
} from '@roadcode/shared';
import { Prisma } from '@prisma/client';
import { prisma } from '../db/prisma.js';
import { AppError, ForbiddenError, NotFoundError } from '../utils/errors.js';
import { getPlatformSettings } from './admin/settings.service.js';

function emptyCommunitySummary(): RoadmapCommunitySummary {
  return {
    likeCount: 0,
    bookmarkCount: 0,
    cloneCount: 0,
    userLiked: false,
    userBookmarked: false,
    feedbackCount: 0,
    avgHoursSpent: null,
    topDifficulty: null,
  };
}

async function assertPublicOrOwnedRoadmap(roadmapId: string, userId: string) {
  const roadmap = await prisma.roadmap.findUnique({
    where: { id: roadmapId },
    select: {
      id: true,
      userId: true,
      visibility: true,
      status: true,
      moderationStatus: true,
    },
  });

  if (!roadmap) {
    throw new NotFoundError('Roadmap not found');
  }

  const isOwner = Boolean(userId) && roadmap.userId === userId;
  if (!isOwner && !isPublicRoadmap(roadmap)) {
    throw new ForbiddenError('You do not have access to this roadmap');
  }

  return { roadmap, isOwner };
}

function computeTopDifficulty(values: Array<Difficulty | null>): Difficulty | null {
  const counts = new Map<Difficulty, number>();
  for (const val of values) {
    if (!val) continue;
    counts.set(val, (counts.get(val) ?? 0) + 1);
  }
  let top: Difficulty | null = null;
  let maxCount = 0;
  for (const [diff, count] of counts.entries()) {
    if (count > maxCount) {
      top = diff;
      maxCount = count;
    }
  }
  return top;
}

export async function getRoadmapCommunitySummaries(
  roadmapIds: string[],
  viewerUserId: string,
): Promise<Map<string, RoadmapCommunitySummary>> {
  const result = new Map<string, RoadmapCommunitySummary>();
  if (roadmapIds.length === 0) return result;

  for (const id of roadmapIds) {
    result.set(id, emptyCommunitySummary());
  }

  if (typeof prisma.$queryRaw === 'function') {
    const idParams = Prisma.join(roadmapIds.map((id) => Prisma.sql`${id}::uuid`));

    type ReactionAggRow = {
      roadmapId: string;
      likeCount: number;
      bookmarkCount: number;
      userLiked: boolean;
      userBookmarked: boolean;
    };
    type CloneAggRow = {
      clonedFromId: string;
      cloneCount: number;
    };
    type FeedbackAggRow = {
      roadmapId: string;
      feedbackCount: number;
      avgHoursSpent: number | null;
      topDifficulty: string | null;
    };

    const viewerCheck = viewerUserId
      ? Prisma.sql`BOOL_OR("liked" AND "userId" = ${viewerUserId}::uuid)`
      : Prisma.sql`false`;
    const viewerBookmarkCheck = viewerUserId
      ? Prisma.sql`BOOL_OR("bookmarked" AND "userId" = ${viewerUserId}::uuid)`
      : Prisma.sql`false`;

    const [reactionRows, cloneRows, feedbackRows] = await Promise.all([
      prisma.$queryRaw<ReactionAggRow[]>`
        SELECT
          "roadmapId",
          COUNT(*) FILTER (WHERE "liked" = true)::int AS "likeCount",
          COUNT(*) FILTER (WHERE "bookmarked" = true)::int AS "bookmarkCount",
          COALESCE(${viewerCheck}, false) AS "userLiked",
          COALESCE(${viewerBookmarkCheck}, false) AS "userBookmarked"
        FROM "RoadmapReaction"
        WHERE "roadmapId" IN (${idParams})
        GROUP BY "roadmapId"
      `,
      prisma.$queryRaw<CloneAggRow[]>`
        SELECT
          "clonedFromId",
          COUNT(*)::int AS "cloneCount"
        FROM "Roadmap"
        WHERE "clonedFromId" IN (${idParams})
        GROUP BY "clonedFromId"
      `,
      prisma.$queryRaw<FeedbackAggRow[]>`
        SELECT
          f."roadmapId",
          COUNT(*)::int AS "feedbackCount",
          ROUND(AVG(f."hoursSpent") FILTER (WHERE f."hoursSpent" > 0)::numeric, 1)::float AS "avgHoursSpent",
          (MODE() WITHIN GROUP (ORDER BY f."perceivedDifficulty") FILTER (WHERE f."perceivedDifficulty" IS NOT NULL))::text AS "topDifficulty"
        FROM "RoadmapFeedback" f
        WHERE f."roadmapId" IN (${idParams})
        GROUP BY f."roadmapId"
      `,
    ]);

    for (const row of reactionRows) {
      const entry = result.get(row.roadmapId);
      if (!entry) continue;
      entry.likeCount = Number(row.likeCount) || 0;
      entry.bookmarkCount = Number(row.bookmarkCount) || 0;
      entry.userLiked = Boolean(row.userLiked);
      entry.userBookmarked = Boolean(row.userBookmarked);
    }

    for (const row of cloneRows) {
      const entry = result.get(row.clonedFromId);
      if (entry) entry.cloneCount = Number(row.cloneCount) || 0;
    }

    for (const row of feedbackRows) {
      const entry = result.get(row.roadmapId);
      if (!entry) continue;
      entry.feedbackCount = Number(row.feedbackCount) || 0;
      entry.avgHoursSpent =
        typeof row.avgHoursSpent === 'number' && Number.isFinite(row.avgHoursSpent)
          ? row.avgHoursSpent
          : null;
      entry.topDifficulty = (row.topDifficulty as Difficulty | null) ?? null;
    }

    return result;
  }

  const [reactions, cloneCounts, feedbacks] = await Promise.all([
    prisma.roadmapReaction.findMany({
      where: { roadmapId: { in: roadmapIds } },
      select: { roadmapId: true, userId: true, liked: true, bookmarked: true },
    }),
    prisma.roadmap.groupBy({
      by: ['clonedFromId'],
      where: { clonedFromId: { in: roadmapIds } },
      _count: { _all: true },
    }),
    prisma.roadmapFeedback.findMany({
      where: { roadmapId: { in: roadmapIds } },
      select: { roadmapId: true, hoursSpent: true, perceivedDifficulty: true },
    }),
  ]);

  for (const row of reactions) {
    const entry = result.get(row.roadmapId);
    if (!entry) continue;
    if (row.liked) entry.likeCount += 1;
    if (row.bookmarked) entry.bookmarkCount += 1;
    if (viewerUserId && row.userId === viewerUserId) {
      entry.userLiked = row.liked;
      entry.userBookmarked = row.bookmarked;
    }
  }

  for (const group of cloneCounts) {
    if (!group.clonedFromId) continue;
    const entry = result.get(group.clonedFromId);
    if (entry) entry.cloneCount = group._count._all;
  }

  const feedbackByRoadmap = new Map<
    string,
    { hours: number[]; diffs: Array<Difficulty | null>; count: number }
  >();
  for (const fb of feedbacks) {
    const bucket = feedbackByRoadmap.get(fb.roadmapId) ?? { hours: [], diffs: [], count: 0 };
    bucket.count += 1;
    if (typeof fb.hoursSpent === 'number' && fb.hoursSpent > 0) {
      bucket.hours.push(fb.hoursSpent);
    }
    if (fb.perceivedDifficulty) {
      bucket.diffs.push(fb.perceivedDifficulty as Difficulty);
    }
    feedbackByRoadmap.set(fb.roadmapId, bucket);
  }

  for (const [id, bucket] of feedbackByRoadmap.entries()) {
    const entry = result.get(id);
    if (!entry) continue;
    entry.feedbackCount = bucket.count;
    entry.avgHoursSpent =
      bucket.hours.length > 0
        ? Math.round((bucket.hours.reduce((a, b) => a + b, 0) / bucket.hours.length) * 10) / 10
        : null;
    entry.topDifficulty = computeTopDifficulty(bucket.diffs);
  }

  return result;
}

export async function toggleRoadmapLike(roadmapId: string, userId: string) {
  await assertPublicOrOwnedRoadmap(roadmapId, userId);

  const existing = await prisma.roadmapReaction.findUnique({
    where: { roadmapId_userId: { roadmapId, userId } },
    select: { id: true, liked: true, bookmarked: true },
  });

  const nextLiked = !(existing?.liked ?? false);
  await prisma.roadmapReaction.upsert({
    where: { roadmapId_userId: { roadmapId, userId } },
    create: { roadmapId, userId, liked: nextLiked, bookmarked: false },
    update: { liked: nextLiked },
  });

  const summaryMap = await getRoadmapCommunitySummaries([roadmapId], userId);
  return summaryMap.get(roadmapId) ?? emptyCommunitySummary();
}

export async function toggleRoadmapBookmark(roadmapId: string, userId: string) {
  await assertPublicOrOwnedRoadmap(roadmapId, userId);

  const existing = await prisma.roadmapReaction.findUnique({
    where: { roadmapId_userId: { roadmapId, userId } },
    select: { id: true, liked: true, bookmarked: true },
  });

  const nextBookmarked = !(existing?.bookmarked ?? false);
  await prisma.roadmapReaction.upsert({
    where: { roadmapId_userId: { roadmapId, userId } },
    create: { roadmapId, userId, liked: false, bookmarked: nextBookmarked },
    update: { bookmarked: nextBookmarked },
  });

  const summaryMap = await getRoadmapCommunitySummaries([roadmapId], userId);
  return summaryMap.get(roadmapId) ?? emptyCommunitySummary();
}

export async function listRoadmapFeedback(
  roadmapId: string,
  viewerUserId: string,
): Promise<{
  summary: RoadmapCommunitySummary;
  entries: RoadmapFeedbackEntry[];
  myFeedback: RoadmapFeedbackEntry | null;
}> {
  await assertPublicOrOwnedRoadmap(roadmapId, viewerUserId);

  const [summaryMap, rows] = await Promise.all([
    getRoadmapCommunitySummaries([roadmapId], viewerUserId),
    prisma.roadmapFeedback.findMany({
      where: { roadmapId },
      orderBy: { updatedAt: 'desc' },
      take: 50,
      include: {
        user: { select: { username: true } },
      },
    }),
  ]);

  const entries: RoadmapFeedbackEntry[] = rows.map((row) => ({
    id: row.id,
    userId: row.userId,
    username: row.user.username,
    perceivedDifficulty: (row.perceivedDifficulty as Difficulty | null) ?? null,
    hoursSpent: row.hoursSpent,
    comment: row.comment,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  }));

  return {
    summary: summaryMap.get(roadmapId) ?? emptyCommunitySummary(),
    entries,
    myFeedback: viewerUserId ? (entries.find((e) => e.userId === viewerUserId) ?? null) : null,
  };
}

export async function upsertRoadmapFeedback(
  roadmapId: string,
  userId: string,
  input: RoadmapFeedbackInput,
) {
  await assertPublicOrOwnedRoadmap(roadmapId, userId);

  const hasContent =
    Boolean(input.perceivedDifficulty) ||
    Boolean(input.hoursSpent) ||
    Boolean(input.comment && input.comment.trim().length > 0);
  if (!hasContent) {
    throw new AppError(
      'Please provide a difficulty rating, hours spent, or a comment.',
      400,
      'EMPTY_FEEDBACK',
    );
  }

  await prisma.roadmapFeedback.upsert({
    where: { roadmapId_userId: { roadmapId, userId } },
    create: {
      roadmapId,
      userId,
      perceivedDifficulty: input.perceivedDifficulty ?? null,
      hoursSpent: input.hoursSpent ?? null,
      comment: input.comment?.trim() || '',
    },
    update: {
      perceivedDifficulty: input.perceivedDifficulty ?? null,
      hoursSpent: input.hoursSpent ?? null,
      comment: input.comment?.trim() || '',
    },
  });

  return listRoadmapFeedback(roadmapId, userId);
}

function normalizeTitle(title: string): string {
  return title.trim().toLowerCase().replace(/\s+/g, ' ');
}

export async function getUpstreamUpdateInfo(roadmap: {
  id: string;
  userId: string;
  clonedFromId: string | null;
  upstreamSyncedAt: Date | null;
  createdAt: Date;
  sections: Array<{
    title: string;
    topics: Array<{ title: string }>;
  }>;
}): Promise<RoadmapUpstreamUpdateInfo | null> {
  if (!roadmap.clonedFromId) return null;

  const source = await prisma.roadmap.findUnique({
    where: { id: roadmap.clonedFromId },
    select: {
      id: true,
      title: true,
      visibility: true,
      status: true,
      moderationStatus: true,
      updatedAt: true,
      sections: {
        orderBy: { orderIndex: 'asc' },
        select: {
          title: true,
          topics: {
            orderBy: { orderIndex: 'asc' },
            select: { title: true },
          },
        },
      },
    },
  });

  if (
    !source ||
    source.visibility !== 'PUBLIC' ||
    source.status === 'ARCHIVED' ||
    ['REJECTED', 'REPORTED', 'PENDING_REVIEW'].includes(source.moderationStatus)
  ) {
    return null;
  }

  const baseline = roadmap.upstreamSyncedAt ?? roadmap.createdAt;
  const existingTopicKeys = new Set<string>();
  const existingSectionTitles = new Set<string>();

  for (const sec of roadmap.sections) {
    const secKey = normalizeTitle(sec.title);
    existingSectionTitles.add(secKey);
    for (const topic of sec.topics) {
      existingTopicKeys.add(`${secKey}::${normalizeTitle(topic.title)}`);
    }
  }

  let newTopicsCount = 0;
  const addedSectionTitles: string[] = [];

  for (const sec of source.sections) {
    const secKey = normalizeTitle(sec.title);
    let secHasNew = false;
    if (!existingSectionTitles.has(secKey) && sec.topics.length === 0) {
      addedSectionTitles.push(sec.title);
      continue;
    }
    for (const topic of sec.topics) {
      const topicKey = `${secKey}::${normalizeTitle(topic.title)}`;
      if (!existingTopicKeys.has(topicKey)) {
        newTopicsCount += 1;
        secHasNew = true;
      }
    }
    if (secHasNew && !existingSectionTitles.has(secKey)) {
      addedSectionTitles.push(sec.title);
    }
  }

  const available = newTopicsCount > 0 || (source.updatedAt > baseline && addedSectionTitles.length > 0);
  if (!available) return null;

  return {
    available: true,
    sourceId: source.id,
    sourceTitle: source.title,
    sourceUpdatedAt: source.updatedAt.toISOString(),
    newTopicsCount,
    addedSectionTitles,
  };
}

export async function syncRoadmapFromUpstream(roadmapId: string, userId: string) {
  const local = await prisma.roadmap.findUnique({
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

  if (!local) throw new NotFoundError('Roadmap not found');
  if (local.userId !== userId) throw new ForbiddenError('Only the roadmap owner can sync updates');
  if (!local.clonedFromId) {
    throw new AppError('This roadmap was not cloned from a public roadmap.', 400, 'NOT_A_CLONE');
  }

  const source = await prisma.roadmap.findUnique({
    where: { id: local.clonedFromId },
    include: {
      sections: {
        orderBy: { orderIndex: 'asc' },
        include: {
          topics: { orderBy: { orderIndex: 'asc' } },
        },
      },
    },
  });

  if (
    !source ||
    source.visibility !== 'PUBLIC' ||
    source.status === 'ARCHIVED' ||
    ['REJECTED', 'REPORTED', 'PENDING_REVIEW'].includes(source.moderationStatus)
  ) {
    throw new AppError(
      'The upstream public roadmap is no longer available to sync from.',
      404,
      'UPSTREAM_UNAVAILABLE',
    );
  }

  const syncResult = await prisma.$transaction(async (tx) => {
    const localSectionByKey = new Map<string, { id: string; maxOrder: number; topicKeys: Set<string> }>();
    let nextSectionOrder = local.sections.length;

    for (const sec of local.sections) {
      const key = normalizeTitle(sec.title);
      localSectionByKey.set(key, {
        id: sec.id,
        maxOrder: sec.topics.length,
        topicKeys: new Set(sec.topics.map((t) => normalizeTitle(t.title))),
      });
    }

    let addedSections = 0;
    let addedTopics = 0;

    for (const srcSec of source.sections) {
      const secKey = normalizeTitle(srcSec.title);
      let target = localSectionByKey.get(secKey);

      if (!target) {
        const createdSec = await tx.section.create({
          data: {
            roadmapId: local.id,
            title: srcSec.title,
            description: srcSec.description,
            phaseLabel: srcSec.phaseLabel,
            orderIndex: nextSectionOrder,
          },
          select: { id: true },
        });
        nextSectionOrder += 1;
        addedSections += 1;
        target = { id: createdSec.id, maxOrder: 0, topicKeys: new Set() };
        localSectionByKey.set(secKey, target);
      }

      for (const srcTopic of srcSec.topics) {
        const topicKey = normalizeTitle(srcTopic.title);
        if (target.topicKeys.has(topicKey)) continue;

        await tx.topic.create({
          data: {
            sectionId: target.id,
            roadmapId: local.id,
            userId,
            title: srcTopic.title,
            description: srcTopic.description,
            notes: '',
            learningObjectives: srcTopic.learningObjectives ?? [],
            subtopics: Array.isArray(srcTopic.subtopics)
              ? (srcTopic.subtopics as Array<{ id: string; title: string }>).map((st) => ({
                  id: st.id,
                  title: st.title,
                  completed: false,
                }))
              : [],
            prerequisites: srcTopic.prerequisites ?? [],
            difficulty: srcTopic.difficulty,
            priority: srcTopic.priority,
            estimatedMinutes: srcTopic.estimatedMinutes,
            actualMinutes: 0,
            status: 'NOT_STARTED',
            orderIndex: target.maxOrder,
          },
        });
        target.maxOrder += 1;
        target.topicKeys.add(topicKey);
        addedTopics += 1;
      }
    }

    const needsRenewedModeration =
      (addedSections > 0 || addedTopics > 0) &&
      local.visibility === 'PUBLIC' &&
      local.moderationStatus === 'APPROVED' &&
      (await getPlatformSettings()).settings.requireModerationForPublicRoadmaps;

    await tx.roadmap.update({
      where: { id: local.id },
      data: {
        upstreamSyncedAt: new Date(),
        lastActivityAt: new Date(),
        ...(needsRenewedModeration
          ? {
              moderationStatus: 'PENDING_REVIEW' as const,
              moderationReason: '',
              moderatedAt: null,
              moderatedById: null,
            }
          : {}),
      },
    });

    return { addedSections, addedTopics };
  });

  return syncResult;
}
