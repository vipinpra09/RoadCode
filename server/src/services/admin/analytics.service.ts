import type { AdminDateRange } from '@roadcode/shared';
import { prisma } from '../../db/prisma.js';
import { resolveRangeStart } from './dashboard.service.js';

export async function getAdminPlatformAnalytics(range: AdminDateRange) {
  const start = resolveRangeStart(range);
  const createdFilter = start ? { gte: start } : undefined;
  const activeSince = start ?? new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);

  let totalUsers = 0;
  let newUsers = 0;
  let activeUsers = 0;
  let totalRoadmaps = 0;
  let roadmapsInRange = 0;
  let completedTopics = 0;
  let totalTopics = 0;
  let clonesInRange = 0;
  let studySessionsCount = 0;
  let aiTotal = 0;
  let aiSuccess = 0;

  const categoryCounts = new Map<string, number>();
  const cloneCounts = new Map<string, number>();
  const completionBuckets = {
    '0%': 0,
    '1-25%': 0,
    '26-50%': 0,
    '51-75%': 0,
    '76-99%': 0,
    '100%': 0,
  };
  let topPublicRoadmaps: Array<{
    id: string;
    title: string;
    category: string;
    topicCount: number;
    cloneCount: number;
  }> = [];
  const aiFeatureMap = new Map<string, number>();

  if (process.env.NODE_ENV !== 'test' && typeof prisma.$queryRaw === 'function') {
    type AdminAnalyticsKpiRow = {
      totalUsers: number;
      newUsers: number;
      activeUsers: number;
      totalRoadmaps: number;
      roadmapsInRange: number;
      completedTopics: number;
      totalTopics: number;
      clonesInRange: number;
      studySessionsCount: number;
      aiTotal: number;
      aiSuccess: number;
    };
    type CategoryRow = { category: string; count: number };
    type BucketRow = { bucket: keyof typeof completionBuckets; count: number };
    type TopPublicRow = {
      id: string;
      title: string;
      category: string;
      topicCount: number;
      cloneCount: number;
    };
    type AiFeatureRow = { feature: string; count: number };

    const startParam = start ?? null;
    const [kpiRows, categoryRows, bucketRows, topPublicRows, aiFeatureRows] = await Promise.all([
      prisma.$queryRaw<AdminAnalyticsKpiRow[]>`
        SELECT
          (SELECT COUNT(*)::int FROM "User") AS "totalUsers",
          (SELECT COUNT(*)::int FROM "User" WHERE (${startParam}::timestamp IS NULL OR "createdAt" >= ${startParam}::timestamp)) AS "newUsers",
          (SELECT COUNT(*)::int FROM "User" WHERE "lastActiveAt" >= ${activeSince} OR "updatedAt" >= ${activeSince}) AS "activeUsers",
          (SELECT COUNT(*)::int FROM "Roadmap") AS "totalRoadmaps",
          (SELECT COUNT(*)::int FROM "Roadmap" WHERE (${startParam}::timestamp IS NULL OR "createdAt" >= ${startParam}::timestamp)) AS "roadmapsInRange",
          (SELECT COUNT(*)::int FROM "Topic" WHERE "status" = 'COMPLETED' AND (${startParam}::timestamp IS NULL OR "completedAt" >= ${startParam}::timestamp)) AS "completedTopics",
          (SELECT COUNT(*)::int FROM "Topic") AS "totalTopics",
          (SELECT COUNT(*)::int FROM "Roadmap" WHERE "clonedFromId" IS NOT NULL AND (${startParam}::timestamp IS NULL OR "createdAt" >= ${startParam}::timestamp)) AS "clonesInRange",
          (SELECT COUNT(*)::int FROM "StudySession" WHERE (${startParam}::timestamp IS NULL OR "startedAt" >= ${startParam}::timestamp)) AS "studySessionsCount",
          (SELECT COUNT(*)::int FROM "AIUsageLog" WHERE (${startParam}::timestamp IS NULL OR "createdAt" >= ${startParam}::timestamp)) AS "aiTotal",
          (SELECT COUNT(*)::int FROM "AIUsageLog" WHERE "success" = true AND (${startParam}::timestamp IS NULL OR "createdAt" >= ${startParam}::timestamp)) AS "aiSuccess"
      `,
      prisma.$queryRaw<CategoryRow[]>`
        SELECT "category", COUNT(*)::int AS "count"
        FROM "Roadmap"
        GROUP BY "category"
        ORDER BY "count" DESC
        LIMIT 10
      `,
      prisma.$queryRaw<BucketRow[]>`
        WITH rm_progress AS (
          SELECT
            r."id",
            CASE
              WHEN COUNT(t."id") = 0 THEN 0
              ELSE ROUND((COUNT(t."id") FILTER (WHERE t."status" = 'COMPLETED')::numeric / COUNT(t."id")) * 100)::int
            END AS "pct"
          FROM "Roadmap" r
          LEFT JOIN "Topic" t ON t."roadmapId" = r."id"
          GROUP BY r."id"
        )
        SELECT
          CASE
            WHEN "pct" = 0 THEN '0%'
            WHEN "pct" <= 25 THEN '1-25%'
            WHEN "pct" <= 50 THEN '26-50%'
            WHEN "pct" <= 75 THEN '51-75%'
            WHEN "pct" < 100 THEN '76-99%'
            ELSE '100%'
          END AS "bucket",
          COUNT(*)::int AS "count"
        FROM rm_progress
        GROUP BY 1
      `,
      prisma.$queryRaw<TopPublicRow[]>`
        SELECT
          r."id",
          r."title",
          r."category",
          (SELECT COUNT(*)::int FROM "Topic" t WHERE t."roadmapId" = r."id") AS "topicCount",
          (SELECT COUNT(*)::int FROM "Roadmap" c WHERE c."clonedFromId" = r."id") AS "cloneCount"
        FROM "Roadmap" r
        WHERE r."visibility" = 'PUBLIC'
        ORDER BY "cloneCount" DESC, r."updatedAt" DESC
        LIMIT 10
      `,
      prisma.$queryRaw<AiFeatureRow[]>`
        SELECT "feature", COUNT(*)::int AS "count"
        FROM "AIUsageLog"
        WHERE (${startParam}::timestamp IS NULL OR "createdAt" >= ${startParam}::timestamp)
        GROUP BY "feature"
      `,
    ]);

    const kpi = kpiRows[0];
    if (kpi) {
      totalUsers = Number(kpi.totalUsers) || 0;
      newUsers = Number(kpi.newUsers) || 0;
      activeUsers = Number(kpi.activeUsers) || 0;
      totalRoadmaps = Number(kpi.totalRoadmaps) || 0;
      roadmapsInRange = Number(kpi.roadmapsInRange) || 0;
      completedTopics = Number(kpi.completedTopics) || 0;
      totalTopics = Number(kpi.totalTopics) || 0;
      clonesInRange = Number(kpi.clonesInRange) || 0;
      studySessionsCount = Number(kpi.studySessionsCount) || 0;
      aiTotal = Number(kpi.aiTotal) || 0;
      aiSuccess = Number(kpi.aiSuccess) || 0;
    }

    for (const row of categoryRows) {
      categoryCounts.set(row.category, Number(row.count) || 0);
    }
    for (const row of bucketRows) {
      if (row.bucket in completionBuckets) {
        completionBuckets[row.bucket] = Number(row.count) || 0;
      }
    }
    topPublicRoadmaps = topPublicRows.map((rm) => ({
      id: rm.id,
      title: rm.title,
      category: rm.category,
      topicCount: Number(rm.topicCount) || 0,
      cloneCount: Number(rm.cloneCount) || 0,
    }));
    for (const row of aiFeatureRows) {
      aiFeatureMap.set(row.feature, Number(row.count) || 0);
    }
  } else {
    let publicRoadmaps;
    [
      totalUsers,
      newUsers,
      activeUsers,
      totalRoadmaps,
      roadmapsInRange,
      completedTopics,
      totalTopics,
      clonesInRange,
      publicRoadmaps,
      studySessionsCount,
      aiTotal,
      aiSuccess,
    ] = await Promise.all([
      prisma.user.count(),
      prisma.user.count({ where: createdFilter ? { createdAt: createdFilter } : undefined }),
      prisma.user.count({
        where: {
          OR: [{ lastActiveAt: { gte: activeSince } }, { updatedAt: { gte: activeSince } }],
        },
      }),
      prisma.roadmap.count(),
      prisma.roadmap.count({ where: createdFilter ? { createdAt: createdFilter } : undefined }),
      prisma.topic.count({
        where: {
          status: 'COMPLETED',
          ...(start ? { completedAt: { gte: start } } : {}),
        },
      }),
      prisma.topic.count(),
      prisma.roadmap.count({
        where: {
          clonedFromId: { not: null },
          ...(createdFilter ? { createdAt: createdFilter } : {}),
        },
      }),
      prisma.roadmap.findMany({
        where: { visibility: 'PUBLIC' },
        select: {
          id: true,
          title: true,
          category: true,
          _count: { select: { topics: true } },
        },
        take: 100,
      }),
      prisma.studySession.count({
        where: start ? { startedAt: { gte: start } } : undefined,
      }),
      prisma.aIUsageLog.count({ where: createdFilter ? { createdAt: createdFilter } : undefined }),
      prisma.aIUsageLog.count({
        where: { success: true, ...(createdFilter ? { createdAt: createdFilter } : undefined) },
      }),
    ]);

    const allRoadmapsForStats = await prisma.roadmap.findMany({
      select: {
        id: true,
        category: true,
        clonedFromId: true,
        topics: { select: { status: true } },
      },
      take: 2000,
    });

    for (const rm of allRoadmapsForStats) {
      categoryCounts.set(rm.category, (categoryCounts.get(rm.category) ?? 0) + 1);
      if (rm.clonedFromId) {
        cloneCounts.set(rm.clonedFromId, (cloneCounts.get(rm.clonedFromId) ?? 0) + 1);
      }

      const total = rm.topics.length;
      if (total === 0) {
        completionBuckets['0%'] += 1;
      } else {
        const done = rm.topics.filter((t) => t.status === 'COMPLETED').length;
        const pct = Math.round((done / total) * 100);
        if (pct === 0) completionBuckets['0%'] += 1;
        else if (pct <= 25) completionBuckets['1-25%'] += 1;
        else if (pct <= 50) completionBuckets['26-50%'] += 1;
        else if (pct <= 75) completionBuckets['51-75%'] += 1;
        else if (pct < 100) completionBuckets['76-99%'] += 1;
        else completionBuckets['100%'] += 1;
      }
    }

    topPublicRoadmaps = publicRoadmaps
      .map((rm) => ({
        id: rm.id,
        title: rm.title,
        category: rm.category,
        topicCount: rm._count.topics,
        cloneCount: cloneCounts.get(rm.id) ?? 0,
      }))
      .sort((a, b) => b.cloneCount - a.cloneCount)
      .slice(0, 10);

    const aiLogs = await prisma.aIUsageLog.findMany({
      where: createdFilter ? { createdAt: createdFilter } : undefined,
      select: { feature: true, success: true },
      take: 5000,
    });

    for (const l of aiLogs) {
      aiFeatureMap.set(l.feature, (aiFeatureMap.get(l.feature) ?? 0) + 1);
    }
  }

  const popularCategories = Array.from(categoryCounts.entries())
    .map(([category, count]) => ({ category, count }))
    .sort((a, b) => b.count - a.count)
    .slice(0, 10);

  return {
    range,
    userAnalytics: {
      totalUsers,
      newRegistrations: newUsers,
      activeUsers,
      retentionStatus: 'unavailable',
      retentionNote:
        'Cohort retention requires historical daily login/session cohort snapshots beyond current schema.',
    },
    learningAnalytics: {
      totalRoadmaps,
      roadmapsCreatedInRange: roadmapsInRange,
      totalTopics,
      completedTopicsInRange: completedTopics,
      completionDistribution: Object.entries(completionBuckets).map(([bucket, count]) => ({
        bucket,
        count,
      })),
      topPublicRoadmaps,
      popularCategories,
    },
    engagementAnalytics: {
      studySessionsInRange: studySessionsCount,
      clonesInRange,
    },
    aiAnalytics: {
      totalRequests: aiTotal,
      successRatePct: aiTotal > 0 ? Number(((aiSuccess / aiTotal) * 100).toFixed(2)) : 0,
      featureDistribution: Array.from(aiFeatureMap.entries()).map(([feature, count]) => ({
        feature,
        count,
      })),
    },
  };
}
