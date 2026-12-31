import type { AnalyticsRange } from '@roadcode/shared';
import { prisma } from '../db/prisma.js';
import { AppError } from '../utils/errors.js';
import { calculateRoadmapProgress } from '../utils/progress.js';

export function resolveTimeZone(tz?: string): string {
  if (!tz || !tz.trim()) return 'UTC';
  const candidate = tz.trim();
  try {
    new Intl.DateTimeFormat('en-CA', { timeZone: candidate });
    return candidate;
  } catch {
    throw new AppError(`Invalid IANA timezone: "${candidate}"`, 400, 'INVALID_TIMEZONE');
  }
}

export function toDateKey(date: Date, timeZone = 'UTC'): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(date);
}

function addDaysToDateKey(dateKey: string, deltaDays: number): string {
  const dt = new Date(`${dateKey}T12:00:00.000Z`);
  dt.setUTCDate(dt.getUTCDate() + deltaDays);
  return dt.toISOString().slice(0, 10);
}

function getRangeWindow(
  range: AnalyticsRange,
  timeZone = 'UTC',
): { startDateKey: string | null; queryStartDate: Date | null; todayKey: string } {
  const todayKey = toDateKey(new Date(), timeZone);
  if (range === 'all') {
    return { startDateKey: null, queryStartDate: null, todayKey };
  }
  const days = range === '7d' ? 7 : range === '90d' ? 90 : 30;
  const startDateKey = addDaysToDateKey(todayKey, -(days - 1));
  // Pad query start by 1 day earlier in UTC so timezone offsets never miss boundary records
  const queryStartDate = new Date(`${addDaysToDateKey(startDateKey, -1)}T00:00:00.000Z`);
  return { startDateKey, queryStartDate, todayKey };
}

export function computeStreaks(
  activeDayKeys: Set<string>,
  timeZone = 'UTC',
): {
  currentStreakDays: number;
  longestStreakDays: number;
} {
  if (activeDayKeys.size === 0) {
    return { currentStreakDays: 0, longestStreakDays: 0 };
  }

  const todayKey = toDateKey(new Date(), timeZone);
  const yesterdayKey = addDaysToDateKey(todayKey, -1);

  // Current streak is active if user studied today or yesterday in their timezone
  let currentStreakDays = 0;
  if (activeDayKeys.has(todayKey) || activeDayKeys.has(yesterdayKey)) {
    let cursorKey = activeDayKeys.has(todayKey) ? todayKey : yesterdayKey;
    while (activeDayKeys.has(cursorKey)) {
      currentStreakDays += 1;
      cursorKey = addDaysToDateKey(cursorKey, -1);
    }
  }

  // Longest streak across all active days
  const sortedDates = Array.from(activeDayKeys).sort();
  let longestStreakDays = 0;
  let run = 0;
  let prevTime: number | null = null;

  for (const key of sortedDates) {
    const time = Date.parse(`${key}T00:00:00.000Z`);
    if (prevTime !== null && time - prevTime === 86400000) {
      run += 1;
    } else {
      run = 1;
    }
    if (run > longestStreakDays) longestStreakDays = run;
    prevTime = time;
  }

  return { currentStreakDays, longestStreakDays };
}

export async function getAnalyticsOverview(userId: string, timeZone = 'UTC') {
  const tz = resolveTimeZone(timeZone);
  const todayKey = toDateKey(new Date(), tz);
  const sevenDaysAgoKey = addDaysToDateKey(todayKey, -6);

  if (typeof prisma.$queryRaw === 'function') {
    type OverviewAggRow = {
      totalRoadmaps: number;
      activeRoadmaps: number;
      completedRoadmaps: number;
      totalTopics: number;
      completedTopics: number;
      inProgressTopics: number;
      notStartedTopics: number;
      onHoldTopics: number;
      remainingEstimatedMinutes: number;
      totalSessions: number;
      totalLearningMinutes: number;
      last7DaysMinutes: number;
      quizAveragePercentage: number | null;
    };
    type DayRow = { day: string };

    const [aggRows, activeDayRows, recentCompletedRaw] = await Promise.all([
      prisma.$queryRaw<OverviewAggRow[]>`
        SELECT
          (SELECT COUNT(*)::int FROM "Roadmap" WHERE "userId" = ${userId}::uuid) AS "totalRoadmaps",
          (SELECT COUNT(*)::int FROM "Roadmap" WHERE "userId" = ${userId}::uuid AND "status" = 'ACTIVE') AS "activeRoadmaps",
          (SELECT COUNT(*)::int FROM "Roadmap" WHERE "userId" = ${userId}::uuid AND "status" = 'COMPLETED') AS "completedRoadmaps",
          COALESCE(tp."totalTopics", 0)::int AS "totalTopics",
          COALESCE(tp."completedTopics", 0)::int AS "completedTopics",
          COALESCE(tp."inProgressTopics", 0)::int AS "inProgressTopics",
          COALESCE(tp."notStartedTopics", 0)::int AS "notStartedTopics",
          COALESCE(tp."onHoldTopics", 0)::int AS "onHoldTopics",
          COALESCE(tp."remainingEstimatedMinutes", 0)::int AS "remainingEstimatedMinutes",
          COALESCE(ss."totalSessions", 0)::int AS "totalSessions",
          COALESCE(ss."totalLearningMinutes", 0)::float8 AS "totalLearningMinutes",
          COALESCE(ss."last7DaysMinutes", 0)::float8 AS "last7DaysMinutes",
          qz."quizAveragePercentage"
        FROM (
          SELECT
            COUNT(*)::int AS "totalTopics",
            COUNT(*) FILTER (WHERE "status" = 'COMPLETED')::int AS "completedTopics",
            COUNT(*) FILTER (WHERE "status" = 'IN_PROGRESS')::int AS "inProgressTopics",
            COUNT(*) FILTER (WHERE "status" = 'NOT_STARTED')::int AS "notStartedTopics",
            COUNT(*) FILTER (WHERE "status" = 'ON_HOLD')::int AS "onHoldTopics",
            COALESCE(SUM(GREATEST(0, COALESCE("estimatedMinutes", 0) - COALESCE("actualMinutes", 0))) FILTER (WHERE "status" <> 'COMPLETED'), 0)::int AS "remainingEstimatedMinutes"
          FROM "Topic"
          WHERE "userId" = ${userId}::uuid
        ) tp
        CROSS JOIN (
          SELECT
            COUNT(*)::int AS "totalSessions",
            COALESCE(SUM(GREATEST(0, COALESCE("durationSeconds", "durationMinutes" * 60, 0))::float8 / 60), 0)::float8 AS "totalLearningMinutes",
            COALESCE(SUM(GREATEST(0, COALESCE("durationSeconds", "durationMinutes" * 60, 0))::float8 / 60) FILTER (
              WHERE to_char(("startedAt" AT TIME ZONE 'UTC') AT TIME ZONE ${tz}, 'YYYY-MM-DD') >= ${sevenDaysAgoKey}
            ), 0)::float8 AS "last7DaysMinutes"
          FROM "StudySession"
          WHERE "userId" = ${userId}::uuid AND "completed" = true
        ) ss
        CROSS JOIN (
          SELECT CASE WHEN COUNT(*) > 0 THEN ROUND(AVG("percentage"))::int ELSE NULL END AS "quizAveragePercentage"
          FROM "QuizAttempt"
          WHERE "userId" = ${userId}::uuid
        ) qz
      `,
      prisma.$queryRaw<DayRow[]>`
        SELECT DISTINCT to_char(("startedAt" AT TIME ZONE 'UTC') AT TIME ZONE ${tz}, 'YYYY-MM-DD') AS "day"
        FROM "StudySession"
        WHERE "userId" = ${userId}::uuid AND "completed" = true
        UNION
        SELECT DISTINCT to_char(("completedAt" AT TIME ZONE 'UTC') AT TIME ZONE ${tz}, 'YYYY-MM-DD') AS "day"
        FROM "Topic"
        WHERE "userId" = ${userId}::uuid AND "completedAt" IS NOT NULL
      `,
      prisma.topic.findMany({
        where: { userId, status: 'COMPLETED', completedAt: { not: null } },
        select: {
          id: true,
          title: true,
          completedAt: true,
          roadmap: { select: { id: true, title: true } },
        },
        orderBy: { completedAt: 'desc' },
        take: 6,
      }),
    ]);

    const agg = aggRows[0];
    const totalTopics = Number(agg?.totalTopics) || 0;
    const completedTopics = Number(agg?.completedTopics) || 0;
    const totalLearningMinutes = Number(agg?.totalLearningMinutes) || 0;
    const totalSessions = Number(agg?.totalSessions) || 0;
    const last7DaysMinutes = Number(agg?.last7DaysMinutes) || 0;
    const remainingEstimatedMinutes = Number(agg?.remainingEstimatedMinutes) || 0;

    const activeDayKeys = new Set<string>(activeDayRows.map((r) => r.day).filter(Boolean));
    const { currentStreakDays, longestStreakDays } = computeStreaks(activeDayKeys, tz);
    const avgDailyMinutesLast7d = Math.round(last7DaysMinutes / 7);
    const avgSessionMinutes =
      totalSessions > 0 ? Math.round(totalLearningMinutes / totalSessions) : 0;
    const estimatedDaysToGoal =
      remainingEstimatedMinutes === 0
        ? 0
        : avgDailyMinutesLast7d > 0
          ? Math.ceil(remainingEstimatedMinutes / avgDailyMinutesLast7d)
          : null;

    return {
      totalRoadmaps: Number(agg?.totalRoadmaps) || 0,
      activeRoadmaps: Number(agg?.activeRoadmaps) || 0,
      completedRoadmaps: Number(agg?.completedRoadmaps) || 0,
      totalTopics,
      completedTopics,
      inProgressTopics: Number(agg?.inProgressTopics) || 0,
      notStartedTopics: Number(agg?.notStartedTopics) || 0,
      onHoldTopics: Number(agg?.onHoldTopics) || 0,
      overallPercentage: totalTopics === 0 ? 0 : Math.round((completedTopics / totalTopics) * 100),
      totalLearningMinutes,
      totalLearningHours: Number((totalLearningMinutes / 60).toFixed(1)),
      totalSessions,
      currentStreakDays,
      longestStreakDays,
      quizAveragePercentage:
        agg?.quizAveragePercentage !== null && agg?.quizAveragePercentage !== undefined
          ? Number(agg.quizAveragePercentage)
          : null,
      recentCompletedTopics: recentCompletedRaw.map((t) => ({
        id: t.id,
        title: t.title,
        completedAt: t.completedAt,
        roadmapId: t.roadmap.id,
        roadmapTitle: t.roadmap.title,
      })),
      timeZone: tz,
      productivity: {
        avgSessionMinutes,
        avgDailyMinutesLast7d,
        last7DaysMinutes,
      },
      goalPrediction: {
        remainingEstimatedMinutes,
        estimatedDaysToGoal,
      },
    };
  }

  const [roadmaps, topics, recentCompletedRaw, sessions, quizStats] = await Promise.all([
    prisma.roadmap.findMany({
      where: { userId },
      select: { status: true },
    }),
    prisma.topic.findMany({
      where: { userId },
      select: {
        status: true,
        estimatedMinutes: true,
        actualMinutes: true,
        completedAt: true,
      },
    }),
    prisma.topic.findMany({
      where: { userId, status: 'COMPLETED', completedAt: { not: null } },
      select: {
        id: true,
        title: true,
        completedAt: true,
        roadmap: { select: { id: true, title: true } },
      },
      orderBy: { completedAt: 'desc' },
      take: 6,
    }),
    prisma.studySession.findMany({
      where: { userId, completed: true },
      select: { startedAt: true, durationMinutes: true, durationSeconds: true },
    }),
    typeof prisma.quizAttempt.aggregate === 'function'
      ? prisma.quizAttempt
          .aggregate({
            where: { userId },
            _avg: { percentage: true },
            _count: { _all: true },
          })
          .then((agg) => ({
            count: agg._count._all,
            average: agg._avg.percentage !== null ? Math.round(agg._avg.percentage) : null,
          }))
      : prisma.quizAttempt
          .findMany({
            where: { userId },
            select: { percentage: true },
          })
          .then((attempts) => ({
            count: attempts.length,
            average:
              attempts.length > 0
                ? Math.round(
                    attempts.reduce((acc, a) => acc + a.percentage, 0) / attempts.length,
                  )
                : null,
          })),
  ]);

  const progress = calculateRoadmapProgress(topics);

  const totalLearningMinutes = sessions.reduce(
    (sum, s) => sum + Math.max(0, s.durationSeconds != null ? s.durationSeconds / 60 : s.durationMinutes || 0),
    0,
  );
  const totalLearningHours = Number((totalLearningMinutes / 60).toFixed(1));

  const activeDayKeys = new Set<string>();
  for (const s of sessions) {
    activeDayKeys.add(toDateKey(s.startedAt, tz));
  }
  for (const t of topics) {
    if (t.completedAt) {
      activeDayKeys.add(toDateKey(t.completedAt, tz));
    }
  }

  const { currentStreakDays, longestStreakDays } = computeStreaks(activeDayKeys, tz);

  // Productivity & Goal Completion Prediction
  const last7DaysMinutes = sessions
    .filter((s) => toDateKey(s.startedAt, tz) >= sevenDaysAgoKey)
    .reduce((sum, s) => sum + Math.max(0, s.durationSeconds != null ? s.durationSeconds / 60 : s.durationMinutes || 0), 0);
  const avgDailyMinutesLast7d = Math.round(last7DaysMinutes / 7);
  const avgSessionMinutes =
    sessions.length > 0 ? Math.round(totalLearningMinutes / sessions.length) : 0;
  const remainingEstimatedMinutes = topics
    .filter((t) => t.status !== 'COMPLETED')
    .reduce((sum, t) => sum + Math.max(0, (t.estimatedMinutes || 0) - (t.actualMinutes || 0)), 0);
  const estimatedDaysToGoal =
    remainingEstimatedMinutes === 0
      ? 0
      : avgDailyMinutesLast7d > 0
        ? Math.ceil(remainingEstimatedMinutes / avgDailyMinutesLast7d)
        : null;

  const recentCompletedTopics = recentCompletedRaw.map((t) => ({
    id: t.id,
    title: t.title,
    completedAt: t.completedAt,
    roadmapId: t.roadmap.id,
    roadmapTitle: t.roadmap.title,
  }));

  const quizAveragePercentage = quizStats.average;

  return {
    totalRoadmaps: roadmaps.length,
    activeRoadmaps: roadmaps.filter((r) => r.status === 'ACTIVE').length,
    completedRoadmaps: roadmaps.filter((r) => r.status === 'COMPLETED').length,
    totalTopics: progress.totalTopics,
    completedTopics: progress.completedTopics,
    inProgressTopics: progress.inProgressTopics,
    notStartedTopics: progress.notStartedTopics,
    onHoldTopics: progress.onHoldTopics,
    overallPercentage: progress.percentage,
    totalLearningMinutes,
    totalLearningHours,
    totalSessions: sessions.length,
    currentStreakDays,
    longestStreakDays,
    quizAveragePercentage,
    recentCompletedTopics,
    timeZone: tz,
    productivity: {
      avgSessionMinutes,
      avgDailyMinutesLast7d,
      last7DaysMinutes,
    },
    goalPrediction: {
      remainingEstimatedMinutes,
      estimatedDaysToGoal,
    },
  };
}

export async function getAnalyticsActivity(
  userId: string,
  range: AnalyticsRange,
  timeZone = 'UTC',
) {
  const tz = resolveTimeZone(timeZone);
  const { startDateKey, queryStartDate, todayKey } = getRangeWindow(range, tz);

  const bucket = new Map<
    string,
    { date: string; studyMinutes: number; topicsCompleted: number; sessionsCount: number }
  >();

  // Populate contiguous calendar days for fixed windows in the user's timezone
  if (startDateKey) {
    let cursorKey = startDateKey;
    while (cursorKey <= todayKey) {
      bucket.set(cursorKey, {
        date: cursorKey,
        studyMinutes: 0,
        topicsCompleted: 0,
        sessionsCount: 0,
      });
      cursorKey = addDaysToDateKey(cursorKey, 1);
    }
  }

  if (typeof prisma.$queryRaw === 'function') {
    type SessionDayRow = { day: string; studyMinutes: number; sessionsCount: number };
    type TopicDayRow = { day: string; topicsCompleted: number };

    const [sessionRows, topicRows] = await Promise.all([
      queryStartDate
        ? prisma.$queryRaw<SessionDayRow[]>`
            SELECT
              to_char(("startedAt" AT TIME ZONE 'UTC') AT TIME ZONE ${tz}, 'YYYY-MM-DD') AS "day",
              COALESCE(SUM(GREATEST(0, COALESCE("durationSeconds", "durationMinutes" * 60, 0))::float8 / 60), 0)::float8 AS "studyMinutes",
              COUNT(*)::int AS "sessionsCount"
            FROM "StudySession"
            WHERE "userId" = ${userId}::uuid
              AND "completed" = true
              AND "startedAt" >= ${queryStartDate}
            GROUP BY 1
          `
        : prisma.$queryRaw<SessionDayRow[]>`
            SELECT
              to_char(("startedAt" AT TIME ZONE 'UTC') AT TIME ZONE ${tz}, 'YYYY-MM-DD') AS "day",
              COALESCE(SUM(GREATEST(0, COALESCE("durationSeconds", "durationMinutes" * 60, 0))::float8 / 60), 0)::float8 AS "studyMinutes",
              COUNT(*)::int AS "sessionsCount"
            FROM "StudySession"
            WHERE "userId" = ${userId}::uuid
              AND "completed" = true
            GROUP BY 1
          `,
      queryStartDate
        ? prisma.$queryRaw<TopicDayRow[]>`
            SELECT
              to_char(("completedAt" AT TIME ZONE 'UTC') AT TIME ZONE ${tz}, 'YYYY-MM-DD') AS "day",
              COUNT(*)::int AS "topicsCompleted"
            FROM "Topic"
            WHERE "userId" = ${userId}::uuid
              AND "status" = 'COMPLETED'
              AND "completedAt" >= ${queryStartDate}
            GROUP BY 1
          `
        : prisma.$queryRaw<TopicDayRow[]>`
            SELECT
              to_char(("completedAt" AT TIME ZONE 'UTC') AT TIME ZONE ${tz}, 'YYYY-MM-DD') AS "day",
              COUNT(*)::int AS "topicsCompleted"
            FROM "Topic"
            WHERE "userId" = ${userId}::uuid
              AND "status" = 'COMPLETED'
              AND "completedAt" IS NOT NULL
            GROUP BY 1
          `,
    ]);

    for (const r of sessionRows) {
      if (startDateKey && r.day < startDateKey) continue;
      const entry = bucket.get(r.day) ?? {
        date: r.day,
        studyMinutes: 0,
        topicsCompleted: 0,
        sessionsCount: 0,
      };
      entry.studyMinutes += Number(r.studyMinutes) || 0;
      entry.sessionsCount += Number(r.sessionsCount) || 0;
      bucket.set(r.day, entry);
    }

    for (const r of topicRows) {
      if (startDateKey && r.day < startDateKey) continue;
      const entry = bucket.get(r.day) ?? {
        date: r.day,
        studyMinutes: 0,
        topicsCompleted: 0,
        sessionsCount: 0,
      };
      entry.topicsCompleted += Number(r.topicsCompleted) || 0;
      bucket.set(r.day, entry);
    }
  } else {
    const [sessions, completedTopics] = await Promise.all([
      prisma.studySession.findMany({
        where: {
          userId,
          completed: true,
          ...(queryStartDate ? { startedAt: { gte: queryStartDate } } : {}),
        },
        select: { startedAt: true, durationMinutes: true, durationSeconds: true },
        orderBy: { startedAt: 'asc' },
      }),
      prisma.topic.findMany({
        where: {
          userId,
          status: 'COMPLETED',
          completedAt: queryStartDate ? { gte: queryStartDate } : { not: null },
        },
        select: { id: true, completedAt: true },
        orderBy: { completedAt: 'asc' },
      }),
    ]);

    for (const s of sessions) {
      const key = toDateKey(s.startedAt, tz);
      if (startDateKey && key < startDateKey) continue;
      const entry = bucket.get(key) ?? {
        date: key,
        studyMinutes: 0,
        topicsCompleted: 0,
        sessionsCount: 0,
      };
      entry.studyMinutes += Math.max(0, s.durationSeconds != null ? s.durationSeconds / 60 : s.durationMinutes || 0);
      entry.sessionsCount += 1;
      bucket.set(key, entry);
    }

    const seenTopicIds = new Set<string>();
    for (const t of completedTopics) {
      if (!t.completedAt || seenTopicIds.has(t.id)) continue;
      seenTopicIds.add(t.id);
      const key = toDateKey(t.completedAt, tz);
      if (startDateKey && key < startDateKey) continue;
      const entry = bucket.get(key) ?? {
        date: key,
        studyMinutes: 0,
        topicsCompleted: 0,
        sessionsCount: 0,
      };
      entry.topicsCompleted += 1;
      bucket.set(key, entry);
    }
  }

  const daily = Array.from(bucket.values()).sort((a, b) => a.date.localeCompare(b.date));

  const activeDays = daily.filter(
    (d) => d.studyMinutes > 0 || d.topicsCompleted > 0,
  ).length;
  const consistencyPercentage =
    daily.length > 0 ? Math.round((activeDays / daily.length) * 100) : 0;

  const heatmap = daily.map((d) => {
    const score = d.studyMinutes + d.topicsCompleted * 30;
    const level =
      score === 0 ? 0 : score < 30 ? 1 : score < 60 ? 2 : score < 120 ? 3 : 4;
    return { ...d, level };
  });

  return {
    range,
    timeZone: tz,
    activeDays,
    totalDays: daily.length,
    consistencyPercentage,
    daily,
    heatmap,
  };
}

export async function getAnalyticsRoadmaps(userId: string) {
  if (typeof prisma.$queryRaw === 'function') {
    type AnalyticsRoadmapRow = {
      id: string;
      title: string;
      category: string;
      difficulty: string;
      status: string;
      lastActivityAt: Date;
      totalTopics: number;
      completedTopics: number;
      inProgressTopics: number;
      onHoldTopics: number;
      totalEstimatedMinutes: number;
      totalActualMinutes: number;
    };

    const rows = await prisma.$queryRaw<AnalyticsRoadmapRow[]>`
      SELECT
        r."id",
        r."title",
        r."category",
        r."difficulty"::text AS "difficulty",
        r."status"::text AS "status",
        r."lastActivityAt",
        COALESCE(tp."totalTopics", 0)::int AS "totalTopics",
        COALESCE(tp."completedTopics", 0)::int AS "completedTopics",
        COALESCE(tp."inProgressTopics", 0)::int AS "inProgressTopics",
        COALESCE(tp."onHoldTopics", 0)::int AS "onHoldTopics",
        COALESCE(tp."totalEstimatedMinutes", 0)::int AS "totalEstimatedMinutes",
        COALESCE(tp."totalActualMinutes", 0)::int AS "totalActualMinutes"
      FROM "Roadmap" r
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
      WHERE r."userId" = ${userId}::uuid
      ORDER BY r."lastActivityAt" DESC
    `;

    return rows.map((rm) => {
      const totalTopics = Number(rm.totalTopics) || 0;
      const completedTopics = Number(rm.completedTopics) || 0;
      const inProgressTopics = Number(rm.inProgressTopics) || 0;
      const onHoldTopics = Number(rm.onHoldTopics) || 0;
      const notStartedTopics = Math.max(
        0,
        totalTopics - completedTopics - inProgressTopics - onHoldTopics,
      );
      return {
        id: rm.id,
        title: rm.title,
        category: rm.category,
        difficulty: rm.difficulty,
        status: rm.status,
        lastActivityAt: rm.lastActivityAt,
        progress: {
          totalTopics,
          completedTopics,
          inProgressTopics,
          onHoldTopics,
          notStartedTopics,
          percentage:
            totalTopics === 0 ? 0 : Math.round((completedTopics / totalTopics) * 100),
          totalEstimatedMinutes: Number(rm.totalEstimatedMinutes) || 0,
          totalActualMinutes: Number(rm.totalActualMinutes) || 0,
        },
      };
    });
  }

  const roadmaps = await prisma.roadmap.findMany({
    where: { userId },
    orderBy: { lastActivityAt: 'desc' },
    select: {
      id: true,
      title: true,
      category: true,
      difficulty: true,
      status: true,
      lastActivityAt: true,
      topics: {
        select: {
          status: true,
          estimatedMinutes: true,
          actualMinutes: true,
        },
      },
    },
  });

  return roadmaps.map((rm) => ({
    id: rm.id,
    title: rm.title,
    category: rm.category,
    difficulty: rm.difficulty,
    status: rm.status,
    lastActivityAt: rm.lastActivityAt,
    progress: calculateRoadmapProgress(rm.topics),
  }));
}

export async function getAnalyticsStudyTime(
  userId: string,
  range: AnalyticsRange,
  timeZone = 'UTC',
) {
  const tz = resolveTimeZone(timeZone);
  const { startDateKey, queryStartDate } = getRangeWindow(range, tz);

  const sessions = await prisma.studySession.findMany({
    where: {
      userId,
      completed: true,
      ...(queryStartDate ? { startedAt: { gte: queryStartDate } } : {}),
    },
    select: {
      startedAt: true,
      durationMinutes: true,
      durationSeconds: true,
      roadmap: { select: { category: true } },
      topic: { select: { id: true, title: true } },
    },
    orderBy: { startedAt: 'asc' },
  });

  const weeklyMap = new Map<string, { week: string; minutes: number; hours: number }>();
  const monthlyMap = new Map<string, { month: string; minutes: number; hours: number }>();
  const categoryMap = new Map<string, { category: string; minutes: number; hours: number }>();
  const topicMap = new Map<
    string,
    { topicId: string | null; title: string; minutes: number; hours: number }
  >();

  let totalMinutes = 0;

  for (const s of sessions) {
    const dateKey = toDateKey(s.startedAt, tz);
    if (startDateKey && dateKey < startDateKey) continue;

    const mins = Math.max(0, s.durationSeconds != null ? s.durationSeconds / 60 : s.durationMinutes || 0);
    totalMinutes += mins;

    // ISO week start (Monday) in user's local calendar date
    const d = new Date(`${dateKey}T12:00:00.000Z`);
    const day = d.getUTCDay();
    const diffToMon = (day === 0 ? -6 : 1) - day;
    const weekKey = addDaysToDateKey(dateKey, diffToMon);

    const weekEntry = weeklyMap.get(weekKey) ?? { week: weekKey, minutes: 0, hours: 0 };
    weekEntry.minutes += mins;
    weekEntry.hours = Number((weekEntry.minutes / 60).toFixed(2));
    weeklyMap.set(weekKey, weekEntry);

    const monthKey = dateKey.slice(0, 7);
    const monthEntry = monthlyMap.get(monthKey) ?? { month: monthKey, minutes: 0, hours: 0 };
    monthEntry.minutes += mins;
    monthEntry.hours = Number((monthEntry.minutes / 60).toFixed(2));
    monthlyMap.set(monthKey, monthEntry);

    const cat = s.roadmap?.category || 'General Study';
    const catEntry = categoryMap.get(cat) ?? { category: cat, minutes: 0, hours: 0 };
    catEntry.minutes += mins;
    catEntry.hours = Number((catEntry.minutes / 60).toFixed(2));
    categoryMap.set(cat, catEntry);

    const topicKey = s.topic?.id || 'general';
    const topicTitle = s.topic?.title || 'General / Unassigned';
    const topicEntry = topicMap.get(topicKey) ?? {
      topicId: s.topic?.id ?? null,
      title: topicTitle,
      minutes: 0,
      hours: 0,
    };
    topicEntry.minutes += mins;
    topicEntry.hours = Number((topicEntry.minutes / 60).toFixed(2));
    topicMap.set(topicKey, topicEntry);
  }

  return {
    range,
    timeZone: tz,
    totalMinutes,
    weekly: Array.from(weeklyMap.values()).sort((a, b) => a.week.localeCompare(b.week)),
    monthly: Array.from(monthlyMap.values()).sort((a, b) => a.month.localeCompare(b.month)),
    byCategory: Array.from(categoryMap.values()).sort((a, b) => b.minutes - a.minutes),
    byTopic: Array.from(topicMap.values())
      .sort((a, b) => b.minutes - a.minutes)
      .slice(0, 15),
  };
}
