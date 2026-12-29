import { env } from '../config/env.js';
import { prisma } from '../db/prisma.js';

const LEADERBOARD_CACHE_TTL_MS = 30_000;
const leaderboardCache = new Map<
  string,
  {
    topUsers: Omit<LeaderboardEntry, 'isCurrentUser'>[];
    totalRankedUsers: number;
    expiresAt: number;
  }
>();
const userRankCache = new Map<
  string,
  {
    entry: Omit<LeaderboardEntry, 'isCurrentUser'> | null;
    expiresAt: number;
  }
>();

export const XP_PER_COMPLETED_TOPIC = 200;
export const XP_PER_STUDY_MINUTE = 2;
export const XP_PER_QUIZ_CORRECT = 25;
export const XP_PER_LEVEL = 1000;

export interface LeaderboardEntry {
  rank: number;
  userId: string;
  username: string;
  name: string;
  xp: number;
  level: number;
  completedTopics: number;
  studyMinutes: number;
  quizCorrectAnswers: number;
  isCurrentUser: boolean;
}

export interface LeaderboardResponse {
  topUsers: LeaderboardEntry[];
  currentUser: LeaderboardEntry | null;
  totalRankedUsers: number;
  xpRules: {
    perCompletedTopic: number;
    perStudyMinute: number;
    perQuizCorrect: number;
    perLevel: number;
  };
}

export async function getXpLeaderboard(
  currentUserId: string,
  limit = 10,
): Promise<LeaderboardResponse> {
  const safeLimit = Math.min(50, Math.max(1, Math.floor(Number(limit) || 10)));

  const xpRules = {
    perCompletedTopic: XP_PER_COMPLETED_TOPIC,
    perStudyMinute: XP_PER_STUDY_MINUTE,
    perQuizCorrect: XP_PER_QUIZ_CORRECT,
    perLevel: XP_PER_LEVEL,
  };

  if (process.env.NODE_ENV !== 'test' && typeof prisma.$queryRaw === 'function') {
    const cacheKey = `${safeLimit}`;
    if (env.nodeEnv !== 'test') {
      const cached = leaderboardCache.get(cacheKey);
      if (cached && cached.expiresAt > Date.now()) {
        const hitCurrent = cached.topUsers.find((u) => u.userId === currentUserId);
        if (hitCurrent) {
          return {
            topUsers: cached.topUsers
              .slice(0, safeLimit)
              .map((u) => ({
                ...u,
                isCurrentUser: u.userId === currentUserId,
              })),
            currentUser: { ...hitCurrent, isCurrentUser: true },
            totalRankedUsers: cached.totalRankedUsers,
            xpRules,
          };
        }

        const cachedUser = userRankCache.get(currentUserId);
        if (cachedUser && cachedUser.expiresAt > Date.now()) {
          return {
            topUsers: cached.topUsers
              .slice(0, safeLimit)
              .map((u) => ({
                ...u,
                isCurrentUser: u.userId === currentUserId,
              })),
            currentUser: cachedUser.entry
              ? { ...cachedUser.entry, isCurrentUser: true }
              : null,
            totalRankedUsers: cached.totalRankedUsers,
            xpRules,
          };
        }
      }
    }

    const cachedLimit = Math.max(safeLimit, 100);
    type RankedRow = {
      userId: string;
      username: string;
      name: string;
      completedTopics: number;
      studyMinutes: number;
      quizCorrectAnswers: number;
      xp: number;
      rank: number;
      totalRankedUsers: number;
    };

    const rows = await prisma.$queryRaw<RankedRow[]>`
      WITH user_stats AS (
        SELECT
          u."id" AS "userId",
          u."username",
          u."name",
          u."createdAt",
          COALESCE(tc."completedTopics", 0)::int AS "completedTopics",
          COALESCE(sc."studyMinutes", 0)::int AS "studyMinutes",
          COALESCE(qc."quizCorrectAnswers", 0)::int AS "quizCorrectAnswers",
          (
            COALESCE(tc."completedTopics", 0)::int * ${XP_PER_COMPLETED_TOPIC} +
            COALESCE(sc."studyMinutes", 0)::int * ${XP_PER_STUDY_MINUTE} +
            COALESCE(qc."quizCorrectAnswers", 0)::int * ${XP_PER_QUIZ_CORRECT}
          )::int AS "xp"
        FROM "User" u
        LEFT JOIN (
          SELECT "userId", COUNT(*)::int AS "completedTopics"
          FROM "Topic"
          WHERE "status" = 'COMPLETED'
          GROUP BY "userId"
        ) tc ON tc."userId" = u."id"
        LEFT JOIN (
          SELECT "userId", COALESCE(SUM(GREATEST(0, COALESCE("creditedMinutes", 0))), 0)::int AS "studyMinutes"
          FROM "StudySession"
          WHERE "completed" = true
          GROUP BY "userId"
        ) sc ON sc."userId" = u."id"
        LEFT JOIN (
          SELECT "userId", COALESCE(SUM(GREATEST(0, COALESCE("score", 0))), 0)::int AS "quizCorrectAnswers"
          FROM (
            SELECT DISTINCT ON ("userId", "quizId") "userId", "score"
            FROM "QuizAttempt"
            ORDER BY "userId", "quizId", "completedAt", "id"
          ) first_attempts
          GROUP BY "userId"
        ) qc ON qc."userId" = u."id"
        WHERE u."status" = 'ACTIVE'
      ),
      ranked AS (
        SELECT
          *,
          ROW_NUMBER() OVER (
            ORDER BY "xp" DESC, "completedTopics" DESC, "createdAt" ASC, "username" ASC
          )::int AS "rank",
          COUNT(*) OVER()::int AS "totalRankedUsers"
        FROM user_stats
      )
      SELECT
        "userId",
        "username",
        "name",
        "completedTopics",
        "studyMinutes",
        "quizCorrectAnswers",
        "xp",
        "rank",
        "totalRankedUsers"
      FROM ranked
      WHERE "rank" <= ${cachedLimit} OR "userId" = ${currentUserId}::uuid
      ORDER BY "rank" ASC
    `;

    const mapped: LeaderboardEntry[] = rows.map((row) => ({
      rank: Number(row.rank),
      userId: row.userId,
      username: row.username,
      name: row.name || '',
      xp: Number(row.xp) || 0,
      level: Math.floor((Number(row.xp) || 0) / XP_PER_LEVEL) + 1,
      completedTopics: Number(row.completedTopics) || 0,
      studyMinutes: Number(row.studyMinutes) || 0,
      quizCorrectAnswers: Number(row.quizCorrectAnswers) || 0,
      isCurrentUser: row.userId === currentUserId,
    }));

    const topUsers = mapped.filter((entry) => entry.rank <= safeLimit);
    const cachedTopUsers = mapped.filter((entry) => entry.rank <= cachedLimit);
    const totalRankedUsers = rows.length > 0 ? Number(rows[0].totalRankedUsers) : 0;

    if (env.nodeEnv !== 'test') {
      if (leaderboardCache.size > 20) leaderboardCache.clear();
      leaderboardCache.set(cacheKey, {
        topUsers: cachedTopUsers.map(({ isCurrentUser: _ignored, ...rest }) => rest),
        totalRankedUsers,
        expiresAt: Date.now() + LEADERBOARD_CACHE_TTL_MS,
      });
      const currentEntry = mapped.find((entry) => entry.isCurrentUser) ?? null;
      if (userRankCache.size > 500) userRankCache.clear();
      userRankCache.set(currentUserId, {
        entry: currentEntry ? (({ isCurrentUser: _ignored, ...rest }) => rest)(currentEntry) : null,
        expiresAt: Date.now() + LEADERBOARD_CACHE_TTL_MS,
      });
    }

    return {
      topUsers,
      currentUser: mapped.find((entry) => entry.isCurrentUser) ?? null,
      totalRankedUsers,
      xpRules,
    };
  }

  const [activeUsers, completedTopics, completedSessions, quizAttempts] = await Promise.all([
    prisma.user.findMany({
      where: { status: 'ACTIVE' },
      select: { id: true, name: true, username: true, createdAt: true },
    }),
    prisma.topic.findMany({
      where: { status: 'COMPLETED' },
      select: { userId: true },
    }),
    prisma.studySession.findMany({
      where: { completed: true },
      select: { userId: true, creditedMinutes: true },
    }),
    prisma.quizAttempt.findMany({
      select: { userId: true, quizId: true, score: true },
      orderBy: [{ completedAt: 'asc' }, { id: 'asc' }],
    }),
  ]);

  const topicCountByUser = new Map<string, number>();
  for (const t of completedTopics) {
    topicCountByUser.set(t.userId, (topicCountByUser.get(t.userId) ?? 0) + 1);
  }

  const studyMinutesByUser = new Map<string, number>();
  for (const s of completedSessions) {
    const mins = Math.max(0, s.creditedMinutes ?? 0);
    studyMinutesByUser.set(s.userId, (studyMinutesByUser.get(s.userId) ?? 0) + mins);
  }

  const quizCorrectByUser = new Map<string, number>();
  const creditedQuizzes = new Set<string>();
  for (const q of quizAttempts) {
    const key = `${q.userId}:${q.quizId}`;
    if (creditedQuizzes.has(key)) continue;
    creditedQuizzes.add(key);
    const score = Math.max(0, q.score ?? 0);
    quizCorrectByUser.set(q.userId, (quizCorrectByUser.get(q.userId) ?? 0) + score);
  }

  const ranked = activeUsers
    .map((user) => {
      const topics = topicCountByUser.get(user.id) ?? 0;
      const studyMinutes = studyMinutesByUser.get(user.id) ?? 0;
      const quizCorrectAnswers = quizCorrectByUser.get(user.id) ?? 0;
      const xp =
        topics * XP_PER_COMPLETED_TOPIC +
        studyMinutes * XP_PER_STUDY_MINUTE +
        quizCorrectAnswers * XP_PER_QUIZ_CORRECT;

      return {
        userId: user.id,
        username: user.username,
        name: user.name || '',
        xp,
        level: Math.floor(xp / XP_PER_LEVEL) + 1,
        completedTopics: topics,
        studyMinutes,
        quizCorrectAnswers,
        createdAtMs: user.createdAt.getTime(),
        isCurrentUser: user.id === currentUserId,
      };
    })
    .sort((a, b) => {
      if (b.xp !== a.xp) return b.xp - a.xp;
      if (b.completedTopics !== a.completedTopics) return b.completedTopics - a.completedTopics;
      if (a.createdAtMs !== b.createdAtMs) return a.createdAtMs - b.createdAtMs;
      return a.username.localeCompare(b.username);
    })
    .map((entry, idx): LeaderboardEntry => ({
      rank: idx + 1,
      userId: entry.userId,
      username: entry.username,
      name: entry.name,
      xp: entry.xp,
      level: entry.level,
      completedTopics: entry.completedTopics,
      studyMinutes: entry.studyMinutes,
      quizCorrectAnswers: entry.quizCorrectAnswers,
      isCurrentUser: entry.isCurrentUser,
    }));

  return {
    topUsers: ranked.slice(0, safeLimit),
    currentUser: ranked.find((entry) => entry.isCurrentUser) ?? null,
    totalRankedUsers: ranked.length,
    xpRules,
  };
}
