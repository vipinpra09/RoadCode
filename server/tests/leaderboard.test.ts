import request from 'supertest';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { createMockPrisma } from './helpers/mockPrisma.js';

const mockPrisma = createMockPrisma();
vi.mock('../src/db/prisma.js', () => ({ prisma: mockPrisma }));

let app: ReturnType<(typeof import('../src/app.js'))['createApp']>;

beforeAll(async () => {
  process.env.NODE_ENV = 'test';
  const mod = await import('../src/app.js');
  app = mod.createApp();
});

beforeEach(() => {
  mockPrisma.reset();
});

async function registerUser(username: string, name?: string) {
  const res = await request(app).post('/api/v1/auth/register').send({
    name: name ?? username,
    username,
    password: 'StrongPass123!',
    confirmPassword: 'StrongPass123!',
    consentAccepted: true,
    isAdultConfirmed: true,
  });
  return {
    userId: res.body.data.user.id as string,
    cookies: res.headers['set-cookie'] as unknown as string[],
    csrf: res.body.data.csrfToken as string,
  };
}

describe('XP Leaderboard API', () => {
  it('requires authentication and returns top 10 active users sorted by XP', async () => {
    const unauthRes = await request(app).get('/api/v1/leaderboard');
    expect(unauthRes.status).toBe(401);

    // Create 12 active users with varying XP + 1 suspended user with huge XP
    const users = [];
    for (let i = 1; i <= 12; i++) {
      const u = await registerUser(`learner_${i}`, `Learner ${i}`);
      users.push(u);

      const rm = await mockPrisma.roadmap.create({
        data: { userId: u.userId, title: `RM ${i}`, category: 'CS' },
      });
      const sec = await mockPrisma.section.create({
        data: { roadmapId: rm.id, title: 'S1', orderIndex: 0 },
      });

      // Give user i exactly i completed topics (i * 200 XP)
      for (let t = 0; t < i; t++) {
        await mockPrisma.topic.create({
          data: {
            userId: u.userId,
            roadmapId: rm.id,
            sectionId: sec.id,
            title: `T${t}`,
            status: 'COMPLETED',
            orderIndex: t,
          },
        });
      }

      // Add study session minutes (i * 10 mins => i * 20 XP)
      await mockPrisma.studySession.create({
        data: {
          userId: u.userId,
          roadmapId: rm.id,
          startedAt: new Date(Date.now() - 60_000),
          endedAt: new Date(),
          durationMinutes: i * 10,
          creditedMinutes: i * 10,
          source: 'TIMER',
          completed: true,
        },
      });
    }

    // Add quiz correct answers to learner_12 (+4 * 25 = +100 XP)
    const quiz = await mockPrisma.quiz.create({
      data: { userId: users[11].userId, title: 'Q1' },
    });
    await mockPrisma.quizAttempt.create({
      data: {
        quizId: quiz.id,
        userId: users[11].userId,
        score: 4,
        completedAt: new Date(),
        totalQuestions: 5,
        percentage: 80,
      },
    });

    await mockPrisma.quizAttempt.create({
      data: { quizId: quiz.id, userId: users[11].userId, score: 5, completedAt: new Date(Date.now() + 1000) },
    });
    await mockPrisma.studySession.create({
      data: { userId: users[11].userId, durationMinutes: 1440, creditedMinutes: 0, source: 'MANUAL', completed: true },
    });

    // Suspended user should NOT appear on the leaderboard
    const suspended = await registerUser('suspended_top');
    await mockPrisma.user.update({
      where: { id: suspended.userId },
      data: { status: 'SUSPENDED' },
    });
    const suspRm = await mockPrisma.roadmap.create({
      data: { userId: suspended.userId, title: 'Susp RM', category: 'CS' },
    });
    const suspSec = await mockPrisma.section.create({
      data: { roadmapId: suspRm.id, title: 'S1', orderIndex: 0 },
    });
    for (let t = 0; t < 20; t++) {
      await mockPrisma.topic.create({
        data: {
          userId: suspended.userId,
          roadmapId: suspRm.id,
          sectionId: suspSec.id,
          title: `ST${t}`,
          status: 'COMPLETED',
          orderIndex: t,
        },
      });
    }

    // Query as learner_1 (who is rank 12, outside Top 10)
    const res = await request(app).get('/api/v1/leaderboard').set('Cookie', users[0].cookies);
    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);

    const { topUsers, currentUser, totalRankedUsers } = res.body.data;
    expect(topUsers).toHaveLength(10);
    expect(totalRankedUsers).toBe(12);
    expect(topUsers.some((u: { username: string }) => u.username === 'suspended_top')).toBe(false);

    // #1 should be learner_12: 12*200 + 120*2 + 4*25 = 2400 + 240 + 100 = 2740 XP
    expect(topUsers[0].username).toBe('learner_12');
    expect(topUsers[0].rank).toBe(1);
    expect(topUsers[0].xp).toBe(2740);
    expect(topUsers[0].level).toBe(3);
    expect(topUsers[0].passwordHash).toBeUndefined();

    // #10 should be learner_3: 3*200 + 30*2 = 660 XP
    expect(topUsers[9].username).toBe('learner_3');
    expect(topUsers[9].rank).toBe(10);
    expect(topUsers[9].xp).toBe(660);

    // currentUser (learner_1) should be rank 12 with 220 XP
    expect(currentUser.username).toBe('learner_1');
    expect(currentUser.rank).toBe(12);
    expect(currentUser.xp).toBe(220);
    expect(currentUser.isCurrentUser).toBe(true);
  }, 30_000);
});
