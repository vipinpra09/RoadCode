import type { AnalyticsRange } from '@zuno/shared';
import { prisma } from '../db/prisma.js';
import { calculateRoadmapProgress } from '../utils/progress.js';

function toDateKey(date: Date): string {
  return date.toISOString().slice(0, 10);
}

function getRangeStartDate(range: AnalyticsRange): Date | null {
  if (range === 'all') return null;
  const days = range === '7d' ? 7 : range === '90d' ? 90 : 30;
  const start = new Date();
  start.setUTCHours(0, 0, 0, 0);
  start.setUTCDate(start.getUTCDate() - (days - 1));
  return start;
}

export function computeStreaks(activeDayKeys: Set<string>): {
  currentStreakDays: number;
  longestStreakDays: number;
} {
  if (activeDayKeys.size === 0) {
    return { currentStreakDays: 0, longestStreakDays: 0 };
  }

  const today = new Date();
  today.setUTCHours(0, 0, 0, 0);
  const todayKey = toDateKey(today);

  const yesterday = new Date(today);
  yesterday.setUTCDate(yesterday.getUTCDate() - 1);
  const yesterdayKey = toDateKey(yesterday);

  // Current streak is active if user studied today or yesterday
  let currentStreakDays = 0;
  if (activeDayKeys.has(todayKey) || activeDayKeys.has(yesterdayKey)) {
    const cursor = new Date(activeDayKeys.has(todayKey) ? today : yesterday);
    while (activeDayKeys.has(toDateKey(cursor))) {
      currentStreakDays += 1;
      cursor.setUTCDate(cursor.getUTCDate() - 1);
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

export async function getAnalyticsOverview(userId: string) {
  const [roadmaps, topics, sessions, quizAttempts] = await Promise.all([
    prisma.roadmap.findMany({
      where: { userId },
      select: { id: true, title: true, status: true, lastActivityAt: true },
    }),
    prisma.topic.findMany({
      where: { userId },
      select: {
        id: true,
        title: true,
        status: true,
        estimatedMinutes: true,
        actualMinutes: true,
        completedAt: true,
        roadmap: { select: { id: true, title: true } },
      },
      orderBy: { completedAt: 'desc' },
    }),
    prisma.studySession.findMany({
      where: { userId, completed: true },
      select: { id: true, startedAt: true, durationMinutes: true },
    }),
    prisma.quizAttempt.findMany({
      where: { userId },
      select: { percentage: true },
    }),
  ]);

  const progress = calculateRoadmapProgress(topics);

  const sessionMinutes = sessions.reduce((sum, s) => sum + (s.durationMinutes || 0), 0);
  const totalLearningMinutes = sessionMinutes > 0 ? sessionMinutes : progress.totalActualMinutes;
  const totalLearningHours = Number((totalLearningMinutes / 60).toFixed(1));

  const activeDayKeys = new Set<string>();
  for (const s of sessions) {
    activeDayKeys.add(toDateKey(s.startedAt));
  }
  for (const t of topics) {
    if (t.completedAt) {
      activeDayKeys.add(toDateKey(t.completedAt));
    }
  }

  const { currentStreakDays, longestStreakDays } = computeStreaks(activeDayKeys);

  const recentCompletedTopics = topics
    .filter((t) => t.status === 'COMPLETED' && t.completedAt)
    .slice(0, 6)
    .map((t) => ({
      id: t.id,
      title: t.title,
      completedAt: t.completedAt,
      roadmapId: t.roadmap.id,
      roadmapTitle: t.roadmap.title,
    }));

  const quizAveragePercentage =
    quizAttempts.length > 0
      ? Math.round(
          quizAttempts.reduce((acc, a) => acc + a.percentage, 0) / quizAttempts.length,
        )
      : null;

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
  };
}

export async function getAnalyticsActivity(userId: string, range: AnalyticsRange) {
  const startDate = getRangeStartDate(range);

  const [sessions, completedTopics] = await Promise.all([
    prisma.studySession.findMany({
      where: {
        userId,
        completed: true,
        ...(startDate ? { startedAt: { gte: startDate } } : {}),
      },
      select: { startedAt: true, durationMinutes: true },
      orderBy: { startedAt: 'asc' },
    }),
    prisma.topic.findMany({
      where: {
        userId,
        status: 'COMPLETED',
        completedAt: startDate ? { gte: startDate } : { not: null },
      },
      select: { completedAt: true },
      orderBy: { completedAt: 'asc' },
    }),
  ]);

  const bucket = new Map<
    string,
    { date: string; studyMinutes: number; topicsCompleted: number; sessionsCount: number }
  >();

  // Populate contiguous calendar days for fixed windows so charts never show misleading gaps
  if (startDate) {
    const cursor = new Date(startDate);
    const today = new Date();
    today.setUTCHours(0, 0, 0, 0);
    while (cursor <= today) {
      const key = toDateKey(cursor);
      bucket.set(key, {
        date: key,
        studyMinutes: 0,
        topicsCompleted: 0,
        sessionsCount: 0,
      });
      cursor.setUTCDate(cursor.getUTCDate() + 1);
    }
  }

  for (const s of sessions) {
    const key = toDateKey(s.startedAt);
    const entry = bucket.get(key) ?? {
      date: key,
      studyMinutes: 0,
      topicsCompleted: 0,
      sessionsCount: 0,
    };
    entry.studyMinutes += s.durationMinutes || 0;
    entry.sessionsCount += 1;
    bucket.set(key, entry);
  }

  for (const t of completedTopics) {
    if (!t.completedAt) continue;
    const key = toDateKey(t.completedAt);
    const entry = bucket.get(key) ?? {
      date: key,
      studyMinutes: 0,
      topicsCompleted: 0,
      sessionsCount: 0,
    };
    entry.topicsCompleted += 1;
    bucket.set(key, entry);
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
    activeDays,
    totalDays: daily.length,
    consistencyPercentage,
    daily,
    heatmap,
  };
}

export async function getAnalyticsRoadmaps(userId: string) {
  const roadmaps = await prisma.roadmap.findMany({
    where: { userId },
    orderBy: { lastActivityAt: 'desc' },
    include: {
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

export async function getAnalyticsStudyTime(userId: string, range: AnalyticsRange) {
  const startDate = getRangeStartDate(range);

  const sessions = await prisma.studySession.findMany({
    where: {
      userId,
      completed: true,
      ...(startDate ? { startedAt: { gte: startDate } } : {}),
    },
    include: {
      roadmap: { select: { id: true, title: true, category: true } },
    },
    orderBy: { startedAt: 'asc' },
  });

  const weeklyMap = new Map<string, { week: string; minutes: number; hours: number }>();
  const monthlyMap = new Map<string, { month: string; minutes: number; hours: number }>();
  const categoryMap = new Map<string, { category: string; minutes: number; hours: number }>();

  for (const s of sessions) {
    const mins = s.durationMinutes || 0;
    const d = new Date(s.startedAt);

    // ISO week start (Monday)
    const day = d.getUTCDay();
    const diffToMon = (day === 0 ? -6 : 1) - day;
    const weekStart = new Date(d);
    weekStart.setUTCDate(d.getUTCDate() + diffToMon);
    const weekKey = toDateKey(weekStart);

    const weekEntry = weeklyMap.get(weekKey) ?? { week: weekKey, minutes: 0, hours: 0 };
    weekEntry.minutes += mins;
    weekEntry.hours = Number((weekEntry.minutes / 60).toFixed(2));
    weeklyMap.set(weekKey, weekEntry);

    const monthKey = s.startedAt.toISOString().slice(0, 7);
    const monthEntry = monthlyMap.get(monthKey) ?? { month: monthKey, minutes: 0, hours: 0 };
    monthEntry.minutes += mins;
    monthEntry.hours = Number((monthEntry.minutes / 60).toFixed(2));
    monthlyMap.set(monthKey, monthEntry);

    const cat = s.roadmap?.category || 'General Study';
    const catEntry = categoryMap.get(cat) ?? { category: cat, minutes: 0, hours: 0 };
    catEntry.minutes += mins;
    catEntry.hours = Number((catEntry.minutes / 60).toFixed(2));
    categoryMap.set(cat, catEntry);
  }

  return {
    range,
    totalMinutes: sessions.reduce((sum, s) => sum + (s.durationMinutes || 0), 0),
    weekly: Array.from(weeklyMap.values()).sort((a, b) => a.week.localeCompare(b.week)),
    monthly: Array.from(monthlyMap.values()).sort((a, b) => a.month.localeCompare(b.month)),
    byCategory: Array.from(categoryMap.values()).sort((a, b) => b.minutes - a.minutes),
  };
}
