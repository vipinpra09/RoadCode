import type { AdminDateRange } from '@roadcode/shared';
import { prisma } from '../../db/prisma.js';
import { resolveRangeStart } from './dashboard.service.js';

export async function getAdminPlatformAnalytics(range: AdminDateRange) {
  const start = resolveRangeStart(range);
  const createdFilter = start ? { gte: start } : undefined;
  const activeSince = start ?? new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);

  const [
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

  // Popular categories & most-cloned public roadmaps
  const allRoadmapsForStats = await prisma.roadmap.findMany({
    select: {
      id: true,
      category: true,
      clonedFromId: true,
      topics: { select: { status: true } },
    },
    take: 2000,
  });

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

  const topPublicRoadmaps = publicRoadmaps
    .map((rm) => ({
      id: rm.id,
      title: rm.title,
      category: rm.category,
      topicCount: rm._count.topics,
      cloneCount: cloneCounts.get(rm.id) ?? 0,
    }))
    .sort((a, b) => b.cloneCount - a.cloneCount)
    .slice(0, 10);

  const popularCategories = Array.from(categoryCounts.entries())
    .map(([category, count]) => ({ category, count }))
    .sort((a, b) => b.count - a.count)
    .slice(0, 10);

  const aiLogs = await prisma.aIUsageLog.findMany({
    where: createdFilter ? { createdAt: createdFilter } : undefined,
    select: { feature: true, success: true },
    take: 5000,
  });

  const aiFeatureMap = new Map<string, number>();
  for (const l of aiLogs) {
    aiFeatureMap.set(l.feature, (aiFeatureMap.get(l.feature) ?? 0) + 1);
  }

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
