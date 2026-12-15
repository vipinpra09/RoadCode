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

async function registerUser(username: string) {
  const res = await request(app).post('/api/v1/auth/register').send({
    username,
    password: 'StrongPass123!',
    confirmPassword: 'StrongPass123!',
  });
  return {
    cookies: res.headers['set-cookie'] as unknown as string[],
    csrf: res.body.data.csrfToken as string,
  };
}

describe('Study Sessions, Study Plans & Analytics Calculations', () => {
  it('records study sessions, accumulates topic actualMinutes, and reflects real analytics', async () => {
    const user = await registerUser('StudyUser');

    // Create roadmap + section + topic
    const rm = await request(app)
      .post('/api/v1/roadmaps')
      .set('Cookie', user.cookies)
      .set('X-CSRF-Token', user.csrf)
      .send({ title: 'Distributed Systems', category: 'Engineering' });
    const sec = await request(app)
      .post(`/api/v1/roadmaps/${rm.body.data.id}/sections`)
      .set('Cookie', user.cookies)
      .set('X-CSRF-Token', user.csrf)
      .send({ title: 'Consensus' });
    const topic = await request(app)
      .post(`/api/v1/sections/${sec.body.data.id}/topics`)
      .set('Cookie', user.cookies)
      .set('X-CSRF-Token', user.csrf)
      .send({ title: 'Raft Algorithm', estimatedMinutes: 120 });

    const topicId = topic.body.data.id;

    // 1. Log a manual completed session (60 mins)
    const manualSession = await request(app)
      .post('/api/v1/study-sessions')
      .set('Cookie', user.cookies)
      .set('X-CSRF-Token', user.csrf)
      .send({
        roadmapId: rm.body.data.id,
        topicId,
        durationMinutes: 60,
        notes: 'Read Raft paper section 5',
        completed: true,
      });
    expect(manualSession.status).toBe(201);

    // 2. Start a live session and complete it (30 mins + mark topic completed)
    const liveStart = await request(app)
      .post('/api/v1/study-sessions')
      .set('Cookie', user.cookies)
      .set('X-CSRF-Token', user.csrf)
      .send({
        roadmapId: rm.body.data.id,
        topicId,
        completed: false,
      });
    expect(liveStart.status).toBe(201);

    const liveEnd = await request(app)
      .patch(`/api/v1/study-sessions/${liveStart.body.data.id}/complete`)
      .set('Cookie', user.cookies)
      .set('X-CSRF-Token', user.csrf)
      .send({
        durationMinutes: 30,
        notes: 'Implemented leader election simulation',
        markTopicCompleted: true,
      });
    expect(liveEnd.status).toBe(200);

    // Verify analytics overview reflects 90 mins (1.5h), 1 completed topic, 100%, 1-day streak
    const overview = await request(app)
      .get('/api/v1/analytics/overview')
      .set('Cookie', user.cookies);
    expect(overview.status).toBe(200);
    expect(overview.body.data.totalLearningMinutes).toBe(90);
    expect(overview.body.data.totalLearningHours).toBe(1.5);
    expect(overview.body.data.completedTopics).toBe(1);
    expect(overview.body.data.overallPercentage).toBe(100);
    expect(overview.body.data.currentStreakDays).toBe(1);

    // Verify analytics activity window
    const activity = await request(app)
      .get('/api/v1/analytics/activity?range=7d')
      .set('Cookie', user.cookies);
    expect(activity.status).toBe(200);
    expect(activity.body.data.totalDays).toBe(7);
    expect(activity.body.data.activeDays).toBe(1);
  });

  it('creates study plans and handles missed + rescheduled items', async () => {
    const user = await registerUser('PlannerUser');
    const now = new Date();
    const nextWeek = new Date(now);
    nextWeek.setDate(nextWeek.getDate() + 7);

    const createPlan = await request(app)
      .post('/api/v1/study-plans')
      .set('Cookie', user.cookies)
      .set('X-CSRF-Token', user.csrf)
      .send({
        title: 'Weekly Algorithm Plan',
        startDate: now.toISOString(),
        endDate: nextWeek.toISOString(),
        items: [
          {
            title: 'Dynamic Programming Practice',
            scheduledDate: now.toISOString(),
            plannedMinutes: 60,
          },
        ],
      });

    expect(createPlan.status).toBe(201);
    const planId = createPlan.body.data.id;
    const itemId = createPlan.body.data.items[0].id;

    // Mark missed
    const missedRes = await request(app)
      .put(`/api/v1/study-plans/${planId}`)
      .set('Cookie', user.cookies)
      .set('X-CSRF-Token', user.csrf)
      .send({ markMissedItemId: itemId });
    expect(missedRes.status).toBe(200);
    expect(missedRes.body.data.items[0].missed).toBe(true);

    // Reschedule
    const rescheduleRes = await request(app)
      .put(`/api/v1/study-plans/${planId}`)
      .set('Cookie', user.cookies)
      .set('X-CSRF-Token', user.csrf)
      .send({
        rescheduleItemId: itemId,
        newScheduledDate: nextWeek.toISOString(),
      });
    expect(rescheduleRes.status).toBe(200);
    expect(rescheduleRes.body.data.items[0].missed).toBe(false);
  });
});
