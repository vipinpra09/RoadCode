import { prisma } from '../db/prisma.js';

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
      select: { userId: true, durationMinutes: true },
    }),
    prisma.quizAttempt.findMany({
      select: { userId: true, score: true },
    }),
  ]);

  const topicCountByUser = new Map<string, number>();
  for (const t of completedTopics) {
    topicCountByUser.set(t.userId, (topicCountByUser.get(t.userId) ?? 0) + 1);
  }

  const studyMinutesByUser = new Map<string, number>();
  for (const s of completedSessions) {
    const mins = Math.max(0, s.durationMinutes ?? 0);
    studyMinutesByUser.set(s.userId, (studyMinutesByUser.get(s.userId) ?? 0) + mins);
  }

  const quizCorrectByUser = new Map<string, number>();
  for (const q of quizAttempts) {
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
    xpRules: {
      perCompletedTopic: XP_PER_COMPLETED_TOPIC,
      perStudyMinute: XP_PER_STUDY_MINUTE,
      perQuizCorrect: XP_PER_QUIZ_CORRECT,
      perLevel: XP_PER_LEVEL,
    },
  };
}
