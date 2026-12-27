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

  let totalUsers = 0;
  let activeUsers = 0;
  let newRegistrations = 0;
  let totalRoadmaps = 0;
  let publicRoadmaps = 0;
  let privateRoadmaps = 0;
  let totalRoadmapClones = 0;
  let completedTopics = 0;
  let aiTotal = 0;
  let aiErrors = 0;
  let reportedRoadmaps = 0;
  let reportedResources = 0;
  let pendingGrievances = 0;

  if (process.env.NODE_ENV !== 'test' && typeof prisma.$queryRaw === 'function') {
    type AdminKpiRow = {
      totalUsers: number;
      activeUsers: number;
      newRegistrations: number;
      totalRoadmaps: number;
      publicRoadmaps: number;
      privateRoadmaps: number;
      totalRoadmapClones: number;
      completedTopics: number;
      aiTotal: number;
      aiErrors: number;
      reportedRoadmaps: number;
      reportedResources: number;
      pendingGrievances: number;
    };

    const [kpi] = await prisma.$queryRaw<AdminKpiRow[]>`
      SELECT
        (SELECT COUNT(*)::int FROM "User") AS "totalUsers",
        (SELECT COUNT(*)::int FROM "User" WHERE "lastActiveAt" >= ${activeSince} OR "updatedAt" >= ${activeSince}) AS "activeUsers",
        (SELECT COUNT(*)::int FROM "User" WHERE (${start ?? null}::timestamp IS NULL OR "createdAt" >= ${start ?? null}::timestamp)) AS "newRegistrations",
        (SELECT COUNT(*)::int FROM "Roadmap") AS "totalRoadmaps",
        (SELECT COUNT(*)::int FROM "Roadmap" WHERE "visibility" = 'PUBLIC') AS "publicRoadmaps",
        (SELECT COUNT(*)::int FROM "Roadmap" WHERE "visibility" = 'PRIVATE') AS "privateRoadmaps",
        (SELECT COUNT(*)::int FROM "Roadmap" WHERE "clonedFromId" IS NOT NULL) AS "totalRoadmapClones",
        (SELECT COUNT(*)::int FROM "Topic" WHERE "status" = 'COMPLETED' AND (${start ?? null}::timestamp IS NULL OR "completedAt" >= ${start ?? null}::timestamp)) AS "completedTopics",
        (SELECT COUNT(*)::int FROM "AIUsageLog" WHERE (${start ?? null}::timestamp IS NULL OR "createdAt" >= ${start ?? null}::timestamp)) AS "aiTotal",
        (SELECT COUNT(*)::int FROM "AIUsageLog" WHERE "success" = false AND (${start ?? null}::timestamp IS NULL OR "createdAt" >= ${start ?? null}::timestamp)) AS "aiErrors",
        (SELECT COUNT(*)::int FROM "Roadmap" WHERE "moderationStatus" = 'REPORTED') AS "reportedRoadmaps",
        (SELECT COUNT(*)::int FROM "Resource" WHERE "moderationStatus" = 'REPORTED') AS "reportedResources",
        (SELECT COUNT(*)::int FROM "GrievanceTicket" WHERE "status" IN ('ACKNOWLEDGED', 'IN_REVIEW')) AS "pendingGrievances"
    `;

    if (kpi) {
      totalUsers = Number(kpi.totalUsers) || 0;
      activeUsers = Number(kpi.activeUsers) || 0;
      newRegistrations = Number(kpi.newRegistrations) || 0;
      totalRoadmaps = Number(kpi.totalRoadmaps) || 0;
      publicRoadmaps = Number(kpi.publicRoadmaps) || 0;
      privateRoadmaps = Number(kpi.privateRoadmaps) || 0;
      totalRoadmapClones = Number(kpi.totalRoadmapClones) || 0;
      completedTopics = Number(kpi.completedTopics) || 0;
      aiTotal = Number(kpi.aiTotal) || 0;
      aiErrors = Number(kpi.aiErrors) || 0;
      reportedRoadmaps = Number(kpi.reportedRoadmaps) || 0;
      reportedResources = Number(kpi.reportedResources) || 0;
      pendingGrievances = Number(kpi.pendingGrievances) || 0;
    }
  } else {
    [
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
  }

  const trendStart = start ?? new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
  const trendEnd = new Date();
  const buckets = buildDayBuckets(trendStart, trendEnd);

  const regByDay = new Map<string, number>();
  const rmByDay = new Map<string, number>();
  const aiOkByDay = new Map<string, number>();
  const aiErrByDay = new Map<string, number>();
  const dauByDay = new Map<string, number>();

  if (process.env.NODE_ENV !== 'test' && typeof prisma.$queryRaw === 'function') {
    type DayCountRow = { day: string; count: number };
    type DayAiRow = { day: string; okCount: number; errCount: number };

    const [regRows, rmRows, aiRows, dauRows] = await Promise.all([
      prisma.$queryRaw<DayCountRow[]>`
        SELECT to_char(date_trunc('day', "createdAt"), 'YYYY-MM-DD') AS "day", COUNT(*)::int AS "count"
        FROM "User"
        WHERE "createdAt" >= ${trendStart}
        GROUP BY 1
      `,
      prisma.$queryRaw<DayCountRow[]>`
        SELECT to_char(date_trunc('day', "createdAt"), 'YYYY-MM-DD') AS "day", COUNT(*)::int AS "count"
        FROM "Roadmap"
        WHERE "createdAt" >= ${trendStart}
        GROUP BY 1
      `,
      prisma.$queryRaw<DayAiRow[]>`
        SELECT
          to_char(date_trunc('day', "createdAt"), 'YYYY-MM-DD') AS "day",
          COUNT(*) FILTER (WHERE "success" = true)::int AS "okCount",
          COUNT(*) FILTER (WHERE "success" = false)::int AS "errCount"
        FROM "AIUsageLog"
        WHERE "createdAt" >= ${trendStart}
        GROUP BY 1
      `,
      prisma.$queryRaw<DayCountRow[]>`
        SELECT to_char(date_trunc('day', "startedAt"), 'YYYY-MM-DD') AS "day", COUNT(DISTINCT "userId")::int AS "count"
        FROM "StudySession"
        WHERE "startedAt" >= ${trendStart}
        GROUP BY 1
      `,
    ]);

    for (const r of regRows) regByDay.set(r.day, Number(r.count) || 0);
    for (const r of rmRows) rmByDay.set(r.day, Number(r.count) || 0);
    for (const r of aiRows) {
      aiOkByDay.set(r.day, Number(r.okCount) || 0);
      aiErrByDay.set(r.day, Number(r.errCount) || 0);
    }
    for (const r of dauRows) dauByDay.set(r.day, Number(r.count) || 0);
  } else {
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

    const dauSets = new Map<string, Set<string>>();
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
      const set = dauSets.get(k) ?? new Set<string>();
      set.add(s.userId);
      dauSets.set(k, set);
    }
    for (const [k, set] of dauSets.entries()) dauByDay.set(k, set.size);
  }

  const trends = buckets.map((date) => ({
    date,
    registrations: regByDay.get(date) ?? 0,
    roadmapsCreated: rmByDay.get(date) ?? 0,
    aiSuccess: aiOkByDay.get(date) ?? 0,
    aiFailed: aiErrByDay.get(date) ?? 0,
    activeLearners: dauByDay.get(date) ?? 0,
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
