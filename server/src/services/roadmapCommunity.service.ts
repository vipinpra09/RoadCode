import { isPublicRoadmap } from '../utils/publicRoadmap.js';
import {
  MAX_GRAPH_EDGES,
  MAX_GRAPH_NODES,
  isReservedGraphKey,
} from '@roadcode/shared';
import type {
  Difficulty,
  RoadmapCommunitySummary,
  RoadmapFeedbackEntry,
  RoadmapFeedbackInput,
  RoadmapUpstreamUpdateInfo,
} from '@roadcode/shared';
import { Prisma } from '@prisma/client';
import { prisma } from '../db/prisma.js';
import { AppError, ConflictError, ForbiddenError, NotFoundError } from '../utils/errors.js';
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

function mapFeedbackEntry(row: {
  id: string;
  userId: string;
  perceivedDifficulty: string | null;
  hoursSpent: number | null;
  comment: string;
  createdAt: Date;
  updatedAt: Date;
  user: { username: string };
}): RoadmapFeedbackEntry {
  return {
    id: row.id,
    userId: row.userId,
    username: row.user.username,
    perceivedDifficulty: (row.perceivedDifficulty as Difficulty | null) ?? null,
    hoursSpent: row.hoursSpent,
    comment: row.comment,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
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

  const [summaryMap, rows, myRow] = await Promise.all([
    getRoadmapCommunitySummaries([roadmapId], viewerUserId),
    prisma.roadmapFeedback.findMany({
      where: { roadmapId },
      orderBy: { updatedAt: 'desc' },
      take: 50,
      include: {
        user: { select: { username: true } },
      },
    }),
    viewerUserId
      ? prisma.roadmapFeedback.findUnique({
          where: { roadmapId_userId: { roadmapId, userId: viewerUserId } },
          include: {
            user: { select: { username: true } },
          },
        })
      : Promise.resolve(null),
  ]);

  const entries: RoadmapFeedbackEntry[] = rows.map(mapFeedbackEntry);
  const myFeedback = myRow
    ? mapFeedbackEntry(myRow)
    : viewerUserId
      ? (entries.find((e) => e.userId === viewerUserId) ?? null)
      : null;

  return {
    summary: summaryMap.get(roadmapId) ?? emptyCommunitySummary(),
    entries,
    myFeedback,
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

function toSafeGraphIdMap(raw: unknown): Map<string, string> {
  const map = new Map<string, string>();
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return map;
  }
  for (const [key, value] of Object.entries(raw)) {
    if (isReservedGraphKey(key) || typeof value !== 'string') continue;
    map.set(key, value);
  }
  return map;
}

function graphIdMapToRecord(map: Map<string, string>): Record<string, string> {
  const record: Record<string, string> = Object.create(null);
  for (const [key, value] of map.entries()) {
    if (isReservedGraphKey(key)) continue;
    record[key] = value;
  }
  return record;
}

function clampCoord(value: number): number {
  if (!Number.isFinite(value)) return 40;
  return Math.min(5000, Math.max(0, Math.round(value)));
}

function makeUniqueGraphId(prefix: string, rawSuffix: string, used: Set<string>): string {
  const cleanSuffix = rawSuffix.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64) || 'item';
  let candidate = `${prefix}-${cleanSuffix}`.slice(0, 100);
  if (!used.has(candidate) && !isReservedGraphKey(candidate)) {
    used.add(candidate);
    return candidate;
  }
  let attempt = 1;
  while (true) {
    const suffix = `-${attempt}`;
    candidate = `${prefix}-${cleanSuffix}`.slice(0, Math.max(1, 100 - suffix.length)) + suffix;
    if (!used.has(candidate) && !isReservedGraphKey(candidate)) {
      used.add(candidate);
      return candidate;
    }
    attempt += 1;
  }
}

function mergeSyncedEntriesIntoGraphData(
  rawGraphData: Prisma.JsonValue | null | undefined,
  localSections: Array<{
    id: string;
    title: string;
    description?: string;
    topics?: Array<{ id: string; title: string }>;
  }>,
  addedSections: Array<{ id: string; title: string; description: string }>,
  addedTopics: Array<{
    id: string;
    sectionId: string;
    title: string;
    description: string;
    difficulty: string;
    priority: string;
    estimatedMinutes: number;
  }>,
): Prisma.InputJsonValue | undefined {
  if (addedSections.length === 0 && addedTopics.length === 0) {
    return undefined;
  }
  if (!rawGraphData || typeof rawGraphData !== 'object' || Array.isArray(rawGraphData)) {
    return undefined;
  }
  const graph = structuredClone(rawGraphData) as Record<string, unknown>;
  if (!Array.isArray(graph.nodes) || graph.nodes.length === 0) {
    return undefined;
  }

  const nodes = graph.nodes as Array<Record<string, unknown>>;
  const edges = Array.isArray(graph.edges) ? (graph.edges as Array<Record<string, unknown>>) : [];
  const topicNodeMap = toSafeGraphIdMap(graph.topicNodeMap);
  const sectionNodeMap = toSafeGraphIdMap(graph.sectionNodeMap);

  const usedNodeIds = new Set<string>();
  const usedEdgeIds = new Set<string>();
  let minX = Infinity;
  let minY = Infinity;
  let maxY = 0;

  const phaseNodeIdBySectionId = new Map<string, string>();
  const sectionIdByTitle = new Map(
    localSections.map((sec) => [normalizeTitle(sec.title), sec.id]),
  );
  const sectionById = new Map(localSections.map((sec) => [sec.id, sec]));

  const topicToSectionId = new Map<string, string>();
  const topicTitleToSectionId = new Map<string, string>();
  for (const sec of localSections) {
    for (const topic of sec.topics ?? []) {
      topicToSectionId.set(topic.id, sec.id);
      const tKey = normalizeTitle(topic.title);
      if (!topicTitleToSectionId.has(tKey)) {
        topicTitleToSectionId.set(tKey, sec.id);
      }
    }
  }

  let hasExplicitPhaseNode = false;
  for (const node of nodes) {
    const id = typeof node.id === 'string' ? node.id : '';
    if (id) usedNodeIds.add(id);
    if (typeof node.x === 'number' && Number.isFinite(node.x)) {
      minX = Math.min(minX, node.x);
    }
    if (typeof node.y === 'number' && Number.isFinite(node.y)) {
      minY = Math.min(minY, node.y);
      maxY = Math.max(maxY, node.y);
    }

    if (node.kind === 'PHASE' && id) {
      hasExplicitPhaseNode = true;
      const mappedSectionId = sectionNodeMap.get(id);
      if (mappedSectionId) {
        phaseNodeIdBySectionId.set(mappedSectionId, id);
      } else if (id.startsWith('phase-')) {
        const legacyId = id.slice('phase-'.length);
        if (sectionById.has(legacyId)) {
          phaseNodeIdBySectionId.set(legacyId, id);
          sectionNodeMap.set(id, legacyId);
        }
      } else if (typeof node.title === 'string') {
        const matchedId = sectionIdByTitle.get(normalizeTitle(node.title));
        if (matchedId && !phaseNodeIdBySectionId.has(matchedId)) {
          phaseNodeIdBySectionId.set(matchedId, id);
          sectionNodeMap.set(id, matchedId);
        }
      }
    }
  }

  for (const edge of edges) {
    if (typeof edge.id === 'string' && edge.id) {
      usedEdgeIds.add(edge.id);
    }
  }

  const baseX = clampCoord(Number.isFinite(minX) ? minX : 60);
  let cursorY = clampCoord(maxY + 220);
  let mutated = false;
  const addedSectionIdSet = new Set(addedSections.map((s) => s.id));
  const blockedSectionIds = new Set<string>();

  // If a custom graph has only TOPIC nodes (implicit __default_phase__) and we are
  // introducing explicit PHASE nodes for newly synced sections, materialize the
  // existing implicit phase(s) and connect their existing topic nodes first so a
  // subsequent graph save does not reassign original topics or delete their section.
  if (!hasExplicitPhaseNode && addedSections.length > 0) {
    const existingTopicNodesBySectionId = new Map<string, string[]>();
    const defaultSectionId = sectionNodeMap.get('__default_phase__');
    for (const node of nodes) {
      if (node.kind !== 'TOPIC' || typeof node.id !== 'string' || !node.id) continue;
      const mappedTopicId = topicNodeMap.get(node.id);
      const secId =
        (mappedTopicId ? topicToSectionId.get(mappedTopicId) : undefined) ??
        (typeof node.title === 'string'
          ? topicTitleToSectionId.get(normalizeTitle(node.title))
          : undefined) ??
        (defaultSectionId && sectionById.has(defaultSectionId) ? defaultSectionId : undefined) ??
        localSections.find((s) => !addedSectionIdSet.has(s.id))?.id;
      if (!secId) continue;
      const list = existingTopicNodesBySectionId.get(secId) ?? [];
      list.push(node.id);
      existingTopicNodesBySectionId.set(secId, list);
    }

    const implicitSectionIds = Array.from(existingTopicNodesBySectionId.keys());
    const requiredNodesForMaterialize = implicitSectionIds.length;
    const requiredEdgesForMaterialize = Array.from(existingTopicNodesBySectionId.values()).reduce(
      (sum, list) => sum + list.length,
      0,
    );

    const canMaterializeAndAdd =
      nodes.length + requiredNodesForMaterialize + 1 <= MAX_GRAPH_NODES &&
      edges.length + requiredEdgesForMaterialize <= MAX_GRAPH_EDGES;

    if (!canMaterializeAndAdd) {
      // Do not introduce explicit PHASE nodes without preserving the implicit phase(s);
      // also keep synced topics belonging to those unadded sections out of the graph
      // so they cannot be folded into the wrong section on a subsequent graph save.
      for (const sec of addedSections) {
        blockedSectionIds.add(sec.id);
      }
    } else {
      const materializeBaseY = clampCoord(Number.isFinite(minY) ? minY - 180 : 0);
      implicitSectionIds.forEach((secId, idx) => {
        const sec = sectionById.get(secId);
        const phaseNodeId = makeUniqueGraphId('sync-phase', secId, usedNodeIds);
        nodes.push({
          id: phaseNodeId,
          kind: 'PHASE',
          title: sec?.title ?? 'Core Learning Path',
          description: sec?.description ?? '',
          difficulty: 'BEGINNER',
          priority: 'MEDIUM',
          estimatedMinutes: 60,
          x: clampCoord(baseX + idx * 340),
          y: materializeBaseY,
        });
        sectionNodeMap.set(phaseNodeId, secId);
        phaseNodeIdBySectionId.set(secId, phaseNodeId);
        mutated = true;

        for (const topicNodeId of existingTopicNodesBySectionId.get(secId) ?? []) {
          const edgeId = makeUniqueGraphId(
            'sync-edge',
            `${phaseNodeId}-${topicNodeId}`,
            usedEdgeIds,
          );
          edges.push({
            id: edgeId,
            source: phaseNodeId,
            target: topicNodeId,
            label: '',
          });
        }
      });
      sectionNodeMap.delete('__default_phase__');
      hasExplicitPhaseNode = true;
    }
  }

  for (const sec of addedSections) {
    if (blockedSectionIds.has(sec.id)) continue;
    if (nodes.length >= MAX_GRAPH_NODES) {
      blockedSectionIds.add(sec.id);
      continue;
    }
    const nodeId = makeUniqueGraphId('sync-phase', sec.id, usedNodeIds);
    nodes.push({
      id: nodeId,
      kind: 'PHASE',
      title: sec.title,
      description: sec.description ?? '',
      difficulty: 'BEGINNER',
      priority: 'MEDIUM',
      estimatedMinutes: 60,
      x: baseX,
      y: cursorY,
    });
    sectionNodeMap.set(nodeId, sec.id);
    phaseNodeIdBySectionId.set(sec.id, nodeId);
    cursorY = clampCoord(cursorY + 200);
    mutated = true;
  }

  const topicsBySectionId = new Map<string, typeof addedTopics>();
  for (const topic of addedTopics) {
    if (blockedSectionIds.has(topic.sectionId)) continue;
    const group = topicsBySectionId.get(topic.sectionId) ?? [];
    group.push(topic);
    topicsBySectionId.set(topic.sectionId, group);
  }

  const nodeById = new Map(
    nodes
      .filter((n): n is Record<string, unknown> & { id: string } => typeof n.id === 'string')
      .map((n) => [n.id, n]),
  );

  for (const [sectionId, topics] of topicsBySectionId.entries()) {
    if (nodes.length >= MAX_GRAPH_NODES) break;
    const parentNodeId = phaseNodeIdBySectionId.get(sectionId);
    if (hasExplicitPhaseNode && !parentNodeId) {
      // Avoid inserting an orphan topic that would get reassigned to the wrong phase.
      continue;
    }
    const parentNode = parentNodeId ? nodeById.get(parentNodeId) : undefined;
    const isNewSec = addedSectionIdSet.has(sectionId);
    const parentY =
      parentNode && typeof parentNode.y === 'number' && Number.isFinite(parentNode.y)
        ? parentNode.y
        : cursorY;
    const parentX =
      parentNode && typeof parentNode.x === 'number' && Number.isFinite(parentNode.x)
        ? parentNode.x
        : baseX;

    const topicY = isNewSec ? parentY : cursorY;
    const topicX = clampCoord(parentX + 360);

    let placedCount = 0;
    for (let idx = 0; idx < topics.length; idx++) {
      if (nodes.length >= MAX_GRAPH_NODES) break;
      const topic = topics[idx];
      const col = idx % 3;
      const row = Math.floor(idx / 3);
      const x = clampCoord(topicX + col * 340);
      const y = clampCoord(topicY + row * 190);
      const nodeId = makeUniqueGraphId('sync-topic', topic.id, usedNodeIds);
      nodes.push({
        id: nodeId,
        kind: 'TOPIC',
        title: topic.title,
        description: topic.description ?? '',
        difficulty: topic.difficulty,
        priority: topic.priority,
        estimatedMinutes: topic.estimatedMinutes,
        x,
        y,
      });
      topicNodeMap.set(nodeId, topic.id);
      mutated = true;
      placedCount += 1;

      if (parentNodeId && edges.length < MAX_GRAPH_EDGES) {
        const edgeId = makeUniqueGraphId('sync-edge', `${parentNodeId}-${nodeId}`, usedEdgeIds);
        edges.push({
          id: edgeId,
          source: parentNodeId,
          target: nodeId,
          label: '',
        });
      }
    }

    const rowsUsed = Math.ceil(placedCount / 3);
    if (rowsUsed > 0) {
      if (!isNewSec) {
        cursorY = clampCoord(cursorY + rowsUsed * 190 + 40);
      } else if (rowsUsed > 1) {
        cursorY = clampCoord(Math.max(cursorY, parentY + rowsUsed * 190 + 40));
      }
    }
  }

  if (!mutated) {
    return undefined;
  }

  graph.nodes = nodes;
  graph.edges = edges;
  graph.topicNodeMap = graphIdMapToRecord(topicNodeMap);
  graph.sectionNodeMap = graphIdMapToRecord(sectionNodeMap);

  return graph as Prisma.InputJsonValue;
}

export async function syncRoadmapFromUpstream(roadmapId: string, userId: string) {
  const { settings } = await getPlatformSettings();

  const syncResult = await prisma.$transaction(async (tx) => {
    if (typeof tx.$queryRaw === 'function') {
      const lockedRows = await tx.$queryRaw<Array<{ id: string; userId: string }>>`
        SELECT "id", "userId"
        FROM "Roadmap"
        WHERE "id" = ${roadmapId}::uuid
        FOR UPDATE
      `;
      if (lockedRows.length === 0) {
        throw new NotFoundError('Roadmap not found');
      }
      if (lockedRows[0].userId !== userId) {
        throw new ForbiddenError('Only the roadmap owner can sync updates');
      }
    }

    const local = await tx.roadmap.findUnique({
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

    const source = await tx.roadmap.findUnique({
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

    // Legacy clones have no identities. Only infer unique, unambiguous title matches;
    // otherwise stop without altering local progress or inventing identities.
    const sectionBySource = new Map(local.sections.filter((s) => s.upstreamSectionId).map((s) => [s.upstreamSectionId!, s]));
    if (!local.upstreamIdentityInitialized) {
      const sourceUnmapped = source.sections.filter((s) => !sectionBySource.has(s.id));
      const localUnmapped = local.sections.filter((s) => !s.upstreamSectionId);
      for (const src of sourceUnmapped) {
        const matches = localUnmapped.filter((s) => normalizeTitle(s.title) === normalizeTitle(src.title));
        const sourceMatches = sourceUnmapped.filter((s) => normalizeTitle(s.title) === normalizeTitle(src.title));
        if (matches.length > 1 || (matches.length && sourceMatches.length > 1)) {
          throw new ConflictError('Cannot safely match legacy sections. Compare the source and your copy, and restore unique matching section and topic titles before retrying. If titles cannot be matched, create a new copy; your existing copy will remain unchanged.');
        }
        if (matches.length === 1) sectionBySource.set(src.id, matches[0]);
      }
      const matchedLocal = new Set(sectionBySource.values());
      if (sourceUnmapped.some((s) => !sectionBySource.has(s.id)) && localUnmapped.some((s) => !matchedLocal.has(s))) {
        throw new ConflictError('Cannot safely identify renamed legacy sections. Compare the source and your copy, and restore unique matching section and topic titles before retrying. If titles cannot be matched, create a new copy; your existing copy will remain unchanged.');
      }
      for (const [sourceId, section] of sectionBySource) {
        if (!section.upstreamSectionId) await tx.section.update({ where: { id: section.id }, data: { upstreamSectionId: sourceId } });
      }
    }
    const mappedTopicIds = new Set(local.sections.flatMap((section) =>
      section.topics.flatMap((topic) => topic.upstreamTopicId ? [topic.upstreamTopicId] : []),
    ));
    let nextSectionOrder = local.sections.reduce((max, sec) => Math.max(max, sec.orderIndex), -1) + 1;

    let addedSections = 0;
    let addedTopics = 0;
    const addedSectionRecords: Array<{ id: string; title: string; description: string }> = [];
    const addedTopicRecords: Array<{
      id: string;
      sectionId: string;
      title: string;
      description: string;
      difficulty: string;
      priority: string;
      estimatedMinutes: number;
    }> = [];

    for (const srcSec of source.sections) {
      const matchedSection = sectionBySource.get(srcSec.id);
      let target = matchedSection
        ? { id: matchedSection.id, maxOrder: matchedSection.topics.reduce((max, t) => Math.max(max, t.orderIndex), -1) + 1 }
        : null;
      const matchedTopicIds = mappedTopicIds;
      if (matchedSection && !local.upstreamIdentityInitialized) {
        const localUnmapped = matchedSection.topics.filter((t) => !t.upstreamTopicId);
        const sourceUnmapped = srcSec.topics.filter((t) => !matchedTopicIds.has(t.id));
        const matchedLocal = new Set<string>();
        for (const src of sourceUnmapped) {
          const matches = localUnmapped.filter((t) => normalizeTitle(t.title) === normalizeTitle(src.title));
          const sourceMatches = sourceUnmapped.filter((t) => normalizeTitle(t.title) === normalizeTitle(src.title));
          if (matches.length > 1 || (matches.length && sourceMatches.length > 1)) {
            throw new ConflictError('Cannot safely match legacy topics. Compare the source and your copy, and restore unique matching section and topic titles before retrying. If titles cannot be matched, create a new copy; your existing copy will remain unchanged.');
          }
          if (matches.length === 1) {
            matchedLocal.add(matches[0].id);
            matchedTopicIds.add(src.id);
            await tx.topic.update({ where: { id: matches[0].id }, data: { upstreamTopicId: src.id } });
          }
        }
        if (sourceUnmapped.some((t) => !matchedTopicIds.has(t.id)) && localUnmapped.some((t) => !matchedLocal.has(t.id))) {
          throw new ConflictError('Cannot safely identify renamed legacy topics. Compare the source and your copy, and restore unique matching section and topic titles before retrying. If titles cannot be matched, create a new copy; your existing copy will remain unchanged.');
        }
      }
      if (!target) {
        const createdSec = await tx.section.create({
          data: { roadmapId: local.id, upstreamSectionId: srcSec.id, title: srcSec.title,
            description: srcSec.description, phaseLabel: srcSec.phaseLabel, orderIndex: nextSectionOrder },
          select: { id: true },
        });
        nextSectionOrder += 1;
        addedSections += 1;
        addedSectionRecords.push({ id: createdSec.id, title: srcSec.title, description: srcSec.description ?? '' });
        target = { id: createdSec.id, maxOrder: 0 };
      }
      for (const srcTopic of srcSec.topics) {
        if (matchedTopicIds.has(srcTopic.id)) continue;

        const createdTopic = await tx.topic.create({
          data: {
            sectionId: target.id,
            roadmapId: local.id,
            upstreamTopicId: srcTopic.id,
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
          select: { id: true },
        });
        target.maxOrder += 1;
        mappedTopicIds.add(srcTopic.id);
        addedTopics += 1;
        addedTopicRecords.push({
          id: createdTopic.id,
          sectionId: target.id,
          title: srcTopic.title,
          description: srcTopic.description ?? '',
          difficulty: String(srcTopic.difficulty),
          priority: String(srcTopic.priority),
          estimatedMinutes: srcTopic.estimatedMinutes,
        });
      }
    }

    const updatedGraphData = mergeSyncedEntriesIntoGraphData(
      local.graphData,
      [
        ...local.sections.map((s) => ({
          id: s.id,
          title: s.title,
          description: s.description,
          topics: s.topics.map((t) => ({ id: t.id, title: t.title })),
        })),
        ...addedSectionRecords.map((s) => ({
          id: s.id,
          title: s.title,
          description: s.description,
          topics: [],
        })),
      ],
      addedSectionRecords,
      addedTopicRecords,
    );

    const needsRenewedModeration =
      (addedSections > 0 || addedTopics > 0) &&
      local.visibility === 'PUBLIC' &&
      local.moderationStatus === 'APPROVED' &&
      settings.requireModerationForPublicRoadmaps;

    await tx.roadmap.update({
      where: { id: local.id },
      data: {
        upstreamSyncedAt: new Date(),
        upstreamIdentityInitialized: true,
        lastActivityAt: new Date(),
        ...(updatedGraphData !== undefined ? { graphData: updatedGraphData } : {}),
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
