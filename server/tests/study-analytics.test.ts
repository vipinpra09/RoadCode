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
    consentAccepted: true,
    isAdultConfirmed: true,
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

    // 2. Start a live session (started 30 minutes ago) and complete it (30 mins + mark topic completed)
    const thirtyMinsAgo = new Date(Date.now() - 30 * 60 * 1000).toISOString();
    const liveStart = await request(app)
      .post('/api/v1/study-sessions')
      .set('Cookie', user.cookies)
      .set('X-CSRF-Token', user.csrf)
      .send({
        roadmapId: rm.body.data.id,
        topicId,
        startedAt: thirtyMinsAgo,
        completed: false,
      });
    expect(liveStart.status).toBe(201);
    expect(new Date(liveStart.body.data.startedAt).getTime()).toBeGreaterThan(new Date(thirtyMinsAgo).getTime());
    await mockPrisma.studySession.update({
      where: { id: liveStart.body.data.id },
      data: { startedAt: new Date(thirtyMinsAgo) },
    });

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

    const updatedStart = new Date(now);
    updatedStart.setDate(updatedStart.getDate() - 1);
    const updatedEnd = new Date(nextWeek);
    updatedEnd.setDate(updatedEnd.getDate() + 1);
    const updateDates = await request(app)
      .put(`/api/v1/study-plans/${planId}`)
      .set('Cookie', user.cookies)
      .set('X-CSRF-Token', user.csrf)
      .send({
        startDate: updatedStart.toISOString(),
        endDate: updatedEnd.toISOString(),
      });
    expect(updateDates.status).toBe(200);
    expect(new Date(updateDates.body.data.startDate).toISOString()).toBe(
      updatedStart.toISOString(),
    );
    expect(new Date(updateDates.body.data.endDate).toISOString()).toBe(updatedEnd.toISOString());

    const invalidDates = await request(app)
      .put(`/api/v1/study-plans/${planId}`)
      .set('Cookie', user.cookies)
      .set('X-CSRF-Token', user.csrf)
      .send({ startDate: new Date(updatedEnd.getTime() + 86400000).toISOString() });
    expect(invalidDates.status).toBe(400);
  });

  it('edits only the requested item while retaining newer completion and scheduling changes', async () => {
    const user = await registerUser('EditPlannerUser');
    const start = '2026-01-01T09:00:00.000Z';
    const end = '2026-01-03T09:00:00.000Z';
    const created = await request(app).post('/api/v1/study-plans').set('Cookie', user.cookies).set('X-CSRF-Token', user.csrf).send({ title: 'Plan', startDate: start, endDate: end, items: [{ title: 'Original', scheduledDate: start, plannedMinutes: 30 }] });
    const planId = created.body.data.id;
    const itemId = created.body.data.items[0].id;
    const update = (body: object) => request(app).put(`/api/v1/study-plans/${planId}`).set('Cookie', user.cookies).set('X-CSRF-Token', user.csrf).send(body);
    expect((await update({ toggleItemId: itemId, toggleCompleted: true })).status).toBe(200);
    expect((await update({ rescheduleItemId: itemId, newScheduledDate: end })).status).toBe(200);
    const edit = await update({ editItemId: itemId, itemTitle: 'Renamed' });
    expect(edit.status).toBe(200);
    expect(edit.body.data.items[0]).toMatchObject({ title: 'Renamed', completed: true, scheduledDate: end });
    expect((await update({ editItemId: '00000000-0000-4000-8000-000000000000', itemTitle: 'Other' })).status).toBe(404);
    const other = await registerUser('OtherPlannerUser');
    expect((await request(app).put(`/api/v1/study-plans/${planId}`).set('Cookie', other.cookies).set('X-CSRF-Token', other.csrf).send({ editItemId: itemId, itemTitle: 'Other' })).status).toBe(404);
  });

  it('rejects invalid plan items and conflicting updates', async () => {
    const user = await registerUser('InvalidPlannerUser');
    const start = '2026-01-01T09:00:00.000Z';
    const end = '2026-01-02T09:00:00.000Z';
    const item = { title: 'Practice', scheduledDate: start, plannedMinutes: 30 };
    const create = (items: object[]) => request(app).post('/api/v1/study-plans').set('Cookie', user.cookies).set('X-CSRF-Token', user.csrf).send({ title: 'Test plan', startDate: start, endDate: end, items });
    expect((await create([{ ...item, completed: true, missed: true }])).status).toBe(400);
    expect((await create([{ ...item, scheduledDate: '2026-01-03T09:00:00.000Z' }])).status).toBe(400);
    const plan = await create([item]);
    expect(plan.status).toBe(201);
    const itemId = plan.body.data.items[0].id;
    const update = (data: object) => request(app).put(`/api/v1/study-plans/${plan.body.data.id}`).set('Cookie', user.cookies).set('X-CSRF-Token', user.csrf).send(data);
    expect((await update({ rescheduleItemId: itemId, newScheduledDate: '2026-01-03T09:00:00.000Z' })).status).toBe(400);
    expect((await update({ toggleItemId: itemId, markMissedItemId: itemId })).status).toBe(400);
    expect((await update({ items: Array.from({ length: 101 }, () => item) })).status).toBe(400);
  });

  it('persists active timer, prevents duplicate active sessions, supports pause/resume, and handles timezone-aware analytics', async () => {
    const user = await registerUser('TimerUser');

    // Start active session (started 25 minutes ago)
    const twentyFiveMinsAgo = new Date(Date.now() - 25 * 60 * 1000).toISOString();
    const startRes = await request(app)
      .post('/api/v1/study-sessions')
      .set('Cookie', user.cookies)
      .set('X-CSRF-Token', user.csrf)
      .send({ completed: false, startedAt: twentyFiveMinsAgo, notes: 'Deep work' });
    expect(startRes.status).toBe(201);
    const sessionId = startRes.body.data.id;
    await mockPrisma.studySession.update({
      where: { id: sessionId },
      data: { startedAt: new Date(twentyFiveMinsAgo) },
    });

    // Duplicate active session must be rejected with 409
    const dupRes = await request(app)
      .post('/api/v1/study-sessions')
      .set('Cookie', user.cookies)
      .set('X-CSRF-Token', user.csrf)
      .send({ completed: false });
    expect(dupRes.status).toBe(409);

    // Active session is restored via /active
    const activeRes = await request(app)
      .get('/api/v1/study-sessions/active')
      .set('Cookie', user.cookies);
    expect(activeRes.status).toBe(200);
    expect(activeRes.body.data.id).toBe(sessionId);
    expect(activeRes.body.data.isPaused).toBe(false);

    // Pause & resume persist
    const pauseRes = await request(app)
      .patch(`/api/v1/study-sessions/${sessionId}/pause`)
      .set('Cookie', user.cookies)
      .set('X-CSRF-Token', user.csrf);
    expect(pauseRes.status).toBe(200);
    expect(pauseRes.body.data.isPaused).toBe(true);

    const resumeRes = await request(app)
      .patch(`/api/v1/study-sessions/${sessionId}/resume`)
      .set('Cookie', user.cookies)
      .set('X-CSRF-Token', user.csrf);
    expect(resumeRes.status).toBe(200);
    expect(resumeRes.body.data.isPaused).toBe(false);

    // Complete session
    const finishRes = await request(app)
      .patch(`/api/v1/study-sessions/${sessionId}/complete`)
      .set('Cookie', user.cookies)
      .set('X-CSRF-Token', user.csrf)
      .send({ durationMinutes: 25 });
    expect(finishRes.status).toBe(200);

    // Completed session cannot be modified or deleted
    const modifyCompleted = await request(app)
      .patch(`/api/v1/study-sessions/${sessionId}/pause`)
      .set('Cookie', user.cookies)
      .set('X-CSRF-Token', user.csrf);
    expect(modifyCompleted.status).toBe(400);

    // Timezone-aware analytics
    const tzOverview = await request(app)
      .get('/api/v1/analytics/overview?tz=Asia/Kolkata')
      .set('Cookie', user.cookies);
    expect(tzOverview.status).toBe(200);
    expect(tzOverview.body.data.timeZone).toBe('Asia/Kolkata');

    const badTz = await request(app)
      .get('/api/v1/analytics/overview?tz=Mars/Olympus')
      .set('Cookie', user.cookies);
    expect(badTz.status).toBe(400);
  });

  it('rejects manipulated timer durations, future end times, and duplicate completions', async () => {
    const user = await registerUser('IntegrityUser');

    // Start a live timer just now
    const startRes = await request(app)
      .post('/api/v1/study-sessions')
      .set('Cookie', user.cookies)
      .set('X-CSRF-Token', user.csrf)
      .send({ completed: false, notes: 'Integrity check' });
    expect(startRes.status).toBe(201);
    const sessionId = startRes.body.data.id as string;

    // Inflated durationMinutes (120 min on a freshly started session) must be rejected
    const inflated = await request(app)
      .patch(`/api/v1/study-sessions/${sessionId}/complete`)
      .set('Cookie', user.cookies)
      .set('X-CSRF-Token', user.csrf)
      .send({ durationMinutes: 120 });
    expect(inflated.status).toBe(400);
    expect(inflated.body.error.code).toBe('INVALID_DURATION');

    // Future endedAt must be rejected
    const futureEnd = await request(app)
      .patch(`/api/v1/study-sessions/${sessionId}/complete`)
      .set('Cookie', user.cookies)
      .set('X-CSRF-Token', user.csrf)
      .send({ endedAt: new Date(Date.now() + 60 * 60 * 1000).toISOString() });
    expect(futureEnd.status).toBe(400);
    expect(futureEnd.body.error.code).toBe('INVALID_DURATION');

    // Valid completion derived by server succeeds
    const validComplete = await request(app)
      .patch(`/api/v1/study-sessions/${sessionId}/complete`)
      .set('Cookie', user.cookies)
      .set('X-CSRF-Token', user.csrf)
      .send({});
    expect(validComplete.status).toBe(200);
    expect(validComplete.body.data.durationMinutes).toBe(1);

    // Duplicate completion is rejected with 409
    const duplicate = await request(app)
      .patch(`/api/v1/study-sessions/${sessionId}/complete`)
      .set('Cookie', user.cookies)
      .set('X-CSRF-Token', user.csrf)
      .send({});
    expect(duplicate.status).toBe(409);

    // Abandoned session started 5 days ago is capped at 1440 minutes (24h)
    const fiveDaysAgo = new Date(Date.now() - 5 * 24 * 60 * 60 * 1000).toISOString();
    const abandoned = await request(app)
      .post('/api/v1/study-sessions')
      .set('Cookie', user.cookies)
      .set('X-CSRF-Token', user.csrf)
      .send({ completed: false, startedAt: fiveDaysAgo });
    expect(abandoned.status).toBe(201);
    await mockPrisma.studySession.update({
      where: { id: abandoned.body.data.id },
      data: { startedAt: new Date(fiveDaysAgo) },
    });

    const completedAbandoned = await request(app)
      .patch(`/api/v1/study-sessions/${abandoned.body.data.id}/complete`)
      .set('Cookie', user.cookies)
      .set('X-CSRF-Token', user.csrf)
      .send({});
    expect(completedAbandoned.status).toBe(200);
    expect(completedAbandoned.body.data.durationMinutes).toBe(1440);
  });
});
