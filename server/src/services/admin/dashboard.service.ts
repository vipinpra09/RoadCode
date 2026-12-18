import type { AdminDateRange } from '@roadcode/shared';
import { prisma } from '../../db/prisma.js';

export function resolveRangeStart(range: AdminDateRange): Date | null {
  const now = new Date();
  switch (range) {
    case '7d':
      return new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
    case '30d':
      return new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
    case '90d':
      return new Date(now.getTime() - 90 * 24 * 60 * 60 * 1000);
    case 'all':
    default:
      return null;
  }
}

function toDayKey(d: Date): string {
  return d.toISOString().slice(0, 10);
}

function buildDayBuckets(start: Date, end: Date): string[] {
  const buckets: string[] = [];
  const cursor = new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth(), start.getUTCDate()));
  const endUtc = new Date(Date.UTC(end.getUTCFullYear(), end.getUTCMonth(), end.getUTCDate()));
  let guard = 0;
  while (cursor <= endUtc && guard < 120) {
    buckets.push(toDayKey(cursor));
    cursor.setUTCDate(cursor.getUTCDate() + 1);
    guard += 1;
  }
  return buckets;
}

export async function getAdminDashboardOverview(range: AdminDateRange) {
  const start = resolveRangeStart(range);
  const createdAtFilter = start ? { gte: start } : undefined;
  const activeSince = start ?? new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);

  const [
    totalUsers,
    activeUsers,
    newRegistrations,
    totalRoadmaps,
    publicRoadmaps,
    privateRoadmaps,
    totalRoadmapClones,
    completedTopics,
    aiTotal,
    aiErrors,
    reportedRoadmaps,
    reportedResources,
    pendingGrievances,
  ] = await Promise.all([
    prisma.user.count(),
    prisma.user.count({
      where: {
        OR: [{ lastActiveAt: { gte: activeSince } }, { updatedAt: { gte: activeSince } }],
      },
    }),
    prisma.user.count({ where: createdAtFilter ? { createdAt: createdAtFilter } : undefined }),
    prisma.roadmap.count(),
    prisma.roadmap.count({ where: { visibility: 'PUBLIC' } }),
    prisma.roadmap.count({ where: { visibility: 'PRIVATE' } }),
    prisma.roadmap.count({ where: { clonedFromId: { not: null } } }),
    prisma.topic.count({
      where: {
        status: 'COMPLETED',
        ...(start ? { completedAt: { gte: start } } : {}),
      },
    }),
    prisma.aIUsageLog.count({ where: createdAtFilter ? { createdAt: createdAtFilter } : undefined }),
    prisma.aIUsageLog.count({
      where: {
        success: false,
        ...(createdAtFilter ? { createdAt: createdAtFilter } : {}),
      },
    }),
    prisma.roadmap.count({ where: { moderationStatus: 'REPORTED' } }),
    prisma.resource.count({ where: { moderationStatus: 'REPORTED' } }),
    prisma.grievanceTicket.count({
      where: { status: { in: ['ACKNOWLEDGED', 'IN_REVIEW'] } },
    }),
  ]);

  const trendStart = start ?? new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
  const trendEnd = new Date();
  const buckets = buildDayBuckets(trendStart, trendEnd);

  const [recentUsers, recentRoadmaps, recentAiLogs, recentSessions] = await Promise.all([
    prisma.user.findMany({
      where: { createdAt: { gte: trendStart } },
      select: { createdAt: true },
      take: 5000,
    }),
    prisma.roadmap.findMany({
      where: { createdAt: { gte: trendStart } },
      select: { createdAt: true, visibility: true },
      take: 5000,
    }),
    prisma.aIUsageLog.findMany({
      where: { createdAt: { gte: trendStart } },
      select: { createdAt: true, success: true },
      take: 5000,
    }),
    prisma.studySession.findMany({
      where: { startedAt: { gte: trendStart } },
      select: { startedAt: true, userId: true },
      take: 5000,
    }),
  ]);

  const regByDay = new Map<string, number>();
  const rmByDay = new Map<string, number>();
  const aiOkByDay = new Map<string, number>();
  const aiErrByDay = new Map<string, number>();
  const dauByDay = new Map<string, Set<string>>();

  for (const u of recentUsers) {
    const k = toDayKey(u.createdAt);
    regByDay.set(k, (regByDay.get(k) ?? 0) + 1);
  }
  for (const r of recentRoadmaps) {
    const k = toDayKey(r.createdAt);
    rmByDay.set(k, (rmByDay.get(k) ?? 0) + 1);
  }
  for (const a of recentAiLogs) {
    const k = toDayKey(a.createdAt);
    if (a.success) {
      aiOkByDay.set(k, (aiOkByDay.get(k) ?? 0) + 1);
    } else {
      aiErrByDay.set(k, (aiErrByDay.get(k) ?? 0) + 1);
    }
  }
  for (const s of recentSessions) {
    const k = toDayKey(s.startedAt);
    const set = dauByDay.get(k) ?? new Set<string>();
    set.add(s.userId);
    dauByDay.set(k, set);
  }

  const trends = buckets.map((date) => ({
    date,
    registrations: regByDay.get(date) ?? 0,
    roadmapsCreated: rmByDay.get(date) ?? 0,
    aiSuccess: aiOkByDay.get(date) ?? 0,
    aiFailed: aiErrByDay.get(date) ?? 0,
    activeLearners: dauByDay.get(date)?.size ?? 0,
  }));

  return {
    range,
    kpis: {
      totalUsers,
      activeUsers,
      newRegistrations,
      totalRoadmaps,
      publicRoadmaps,
      privateRoadmaps,
      totalRoadmapClones,
      completedTopics,
      aiRequests: aiTotal,
      aiErrors,
      reportedContent: reportedRoadmaps + reportedResources,
      pendingGrievances,
    },
    trends,
    notes: {
      dailyActiveUsersSource:
        'Measured from recorded StudySession activity per day; passive page views are not separately tracked.',
    },
  };
}
