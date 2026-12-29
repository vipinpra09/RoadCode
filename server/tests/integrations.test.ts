import request from 'supertest';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { createMockPrisma } from './helpers/mockPrisma.js';

const mockPrisma = createMockPrisma();
vi.mock('../src/db/prisma.js', () => ({ prisma: mockPrisma }));

let app: ReturnType<(typeof import('../src/app.js'))['createApp']>;
const originalFetch = globalThis.fetch;

beforeAll(async () => {
  process.env.NODE_ENV = 'test';
  const mod = await import('../src/app.js');
  app = mod.createApp();
});

beforeEach(() => {
  mockPrisma.reset();
});

afterEach(() => {
  globalThis.fetch = originalFetch;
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

async function grantExternalIntegrationConsent(user: Awaited<ReturnType<typeof registerUser>>) {
  const res = await request(app)
    .put('/api/v1/privacy/consent')
    .set('Cookie', user.cookies)
    .set('X-CSRF-Token', user.csrf)
    .send({ purpose: 'EXTERNAL_INTEGRATIONS', granted: true });
  expect(res.status).toBe(200);
}

describe('GitHub & LeetCode Activity Heatmap Tracker', () => {
  it('does not count omitted calendar days as part of a GitHub streak', async () => {
    const user = await registerUser('SparseGithub');
    await grantExternalIntegrationConsent(user);
    globalThis.fetch = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      text: async () => `
        <td data-date="2024-01-01" data-level="1"></td>
        <td data-date="2024-01-03" data-level="1"></td>
        <td data-date="2024-01-04" data-level="1"></td>
      `,
    }) as unknown as typeof fetch;

    const res = await request(app)
      .post('/api/v1/integrations/activity/connect')
      .set('Cookie', user.cookies)
      .set('X-CSRF-Token', user.csrf)
      .send({ url: 'https://github.com/example-user' });

    expect(res.status).toBe(201);
    expect(res.body.data.longestStreak).toBe(2);
  });

  it('auto-detects GitHub URLs, parses contribution calendar HTML, and saves heatmap', async () => {
    const user = await registerUser('GhTracker');
    await grantExternalIntegrationConsent(user);

    const today = new Date().toISOString().slice(0, 10);
    const yesterday = new Date(Date.now() - 86400000).toISOString().slice(0, 10);

    const mockHtml = `
      <h2>7 contributions in the last year</h2>
      <table>
        <td data-date="${yesterday}" id="contribution-day-component-0-0" data-level="2"></td>
        <td data-date="${today}" id="contribution-day-component-0-1" data-level="3"></td>
      </table>
      <tool-tip for="contribution-day-component-0-0">3 contributions on yesterday</tool-tip>
      <tool-tip for="contribution-day-component-0-1">4 contributions on today</tool-tip>
    `;

    globalThis.fetch = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      text: async () => mockHtml,
    }) as unknown as typeof fetch;

    const res = await request(app)
      .post('/api/v1/integrations/activity/connect')
      .set('Cookie', user.cookies)
      .set('X-CSRF-Token', user.csrf)
      .send({ url: 'https://github.com/vipinpra09?tab=overview' });

    expect(res.status).toBe(201);
    expect(res.body.data.platform).toBe('GITHUB');
    expect(res.body.data.username).toBe('vipinpra09');
    expect(res.body.data.totalContributions).toBe(7);
    expect(res.body.data.activeDays).toBe(2);
    expect(res.body.data.currentStreak).toBe(2);
    expect(res.body.data.heatmap).toHaveLength(2);
    expect(res.body.data.heatmap[1].count).toBe(4);
  });

  it('auto-detects LeetCode URLs, parses GraphQL calendar & solved stats, and enforces isolation', async () => {
    const userA = await registerUser('LcUserA');
    const userB = await registerUser('LcUserB');
    await grantExternalIntegrationConsent(userA);

    const todayEpoch = Math.floor(
      Date.UTC(new Date().getUTCFullYear(), new Date().getUTCMonth(), new Date().getUTCDate()) /
        1000,
    );

    globalThis.fetch = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({
        data: {
          matchedUser: {
            username: 'neal_wu',
            submitStats: {
              acSubmissionNum: [
                { difficulty: 'All', count: 253 },
                { difficulty: 'Easy', count: 60 },
                { difficulty: 'Medium', count: 141 },
                { difficulty: 'Hard', count: 52 },
              ],
            },
            userCalendar: {
              activeYears: [2026],
              streak: 5,
              totalActiveDays: 42,
              submissionCalendar: JSON.stringify({ [String(todayEpoch)]: 6 }),
            },
          },
        },
      }),
    }) as unknown as typeof fetch;

    const res = await request(app)
      .post('/api/v1/integrations/activity/connect')
      .set('Cookie', userA.cookies)
      .set('X-CSRF-Token', userA.csrf)
      .send({ url: 'https://leetcode.com/u/neal_wu/' });

    expect(res.status).toBe(201);
    expect(res.body.data.platform).toBe('LEETCODE');
    expect(res.body.data.username).toBe('neal_wu');
    expect(res.body.data.stats.totalSolved).toBe(253);
    expect(res.body.data.currentStreak).toBe(5);
    expect(res.body.data.heatmap.length).toBeGreaterThanOrEqual(365);

    const profileId = res.body.data.id;

    // User B cannot sync or delete User A's connected profile
    const syncB = await request(app)
      .post(`/api/v1/integrations/activity/${profileId}/sync`)
      .set('Cookie', userB.cookies)
      .set('X-CSRF-Token', userB.csrf);
    expect(syncB.status).toBe(403);

    const delB = await request(app)
      .delete(`/api/v1/integrations/activity/${profileId}`)
      .set('Cookie', userB.cookies)
      .set('X-CSRF-Token', userB.csrf);
    expect(delB.status).toBe(403);
  });

  it('rejects unsupported or invalid profile URLs', async () => {
    const user = await registerUser('BadUrlUser');

    const res = await request(app)
      .post('/api/v1/integrations/activity/connect')
      .set('Cookie', user.cookies)
      .set('X-CSRF-Token', user.csrf)
      .send({ url: 'https://example.com/someone' });

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('INVALID_PROFILE_URL');
  });

  it('requires explicit consent before fetching third-party profile data', async () => {
    const user = await registerUser('NoIntegrationConsent');
    const fetchMock = vi.fn();
    globalThis.fetch = fetchMock as unknown as typeof fetch;

    const res = await request(app)
      .post('/api/v1/integrations/activity/connect')
      .set('Cookie', user.cookies)
      .set('X-CSRF-Token', user.csrf)
      .send({ url: 'https://github.com/example-user' });

    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('EXTERNAL_INTEGRATIONS_CONSENT_REQUIRED');
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
