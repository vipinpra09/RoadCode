import { afterEach, describe, expect, it, vi } from 'vitest';

const findMany = vi.hoisted(() => vi.fn());
vi.mock('../src/db/prisma.js', () => ({
  prisma: { studySession: { findMany } },
}));

import { getAnalyticsStudyTime, toDateKey } from '../src/services/analytics.service.js';

afterEach(() => {
  vi.useRealTimers();
  findMany.mockReset();
});

describe('Study-time analytics regression', () => {
  it('reads only required fields even when new timer columns have not been migrated', async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-12-28T06:00:00.000Z'));

    // The production failure was P2022 for StudySession.source. A full-record read
    // via Prisma include selects source and creditedMinutes, neither used here.
    findMany.mockImplementation(async (args) => {
      if (args.include || !args.select) {
        throw Object.assign(new Error('column StudySession.source does not exist'), {
          code: 'P2022',
        });
      }
      return [
        {
          startedAt: new Date('2026-12-27T18:20:00.000Z'),
          durationMinutes: 30,
          roadmap: null,
          topic: null,
        },
        {
          startedAt: new Date('2026-12-27T18:45:00.000Z'),
          durationMinutes: 60,
          roadmap: { category: 'Engineering' },
          topic: { id: 'topic-1', title: 'Raft Algorithm' },
        },
      ];
    });

    const result = await getAnalyticsStudyTime('user-1', '7d', 'Asia/Kolkata');

    expect(findMany).toHaveBeenCalledWith({
      where: {
        userId: 'user-1',
        completed: true,
        startedAt: { gte: new Date('2026-12-21T00:00:00.000Z') },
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
    expect(result.totalMinutes).toBe(90);
    // India crosses from Sunday to Monday at 18:30 UTC; the two sessions
    // must remain in separate ISO weeks.
    expect(result.weekly).toEqual([
      { week: '2026-12-21', minutes: 30, hours: 0.5 },
      { week: '2026-12-28', minutes: 60, hours: 1 },
    ]);
    expect(result.monthly).toEqual([{ month: '2026-12', minutes: 90, hours: 1.5 }]);
    expect(result.byCategory).toEqual([
      { category: 'Engineering', minutes: 60, hours: 1 },
      { category: 'General Study', minutes: 30, hours: 0.5 },
    ]);
    expect(result.byTopic).toEqual([
      { topicId: 'topic-1', title: 'Raft Algorithm', minutes: 60, hours: 1 },
      { topicId: null, title: 'General / Unassigned', minutes: 30, hours: 0.5 },
    ]);
  });

  it('produces ISO date keys at UTC and India calendar boundaries', () => {
    const before = new Date('2026-12-31T18:29:59.000Z');
    const after = new Date('2026-12-31T18:30:00.000Z');
    expect(toDateKey(before, 'Asia/Kolkata')).toBe('2026-12-31');
    expect(toDateKey(after, 'Asia/Kolkata')).toBe('2027-01-01');
    expect(toDateKey(after, 'UTC')).toBe('2026-12-31');
  });
});
