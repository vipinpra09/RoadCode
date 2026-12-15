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

describe('Roadmaps, Topics, Progress Calculation & User Isolation', () => {
  it('creates roadmaps, sections, topics, and dynamically calculates completion percentage', async () => {
    const userA = await registerUser('UserAlpha');

    const rmRes = await request(app)
      .post('/api/v1/roadmaps')
      .set('Cookie', userA.cookies)
      .set('X-CSRF-Token', userA.csrf)
      .send({
        title: 'Rust Systems Programming',
        category: 'Systems',
        difficulty: 'INTERMEDIATE',
        visibility: 'PRIVATE',
      });
    expect(rmRes.status).toBe(201);
    const roadmapId = rmRes.body.data.id;

    const secRes = await request(app)
      .post(`/api/v1/roadmaps/${roadmapId}/sections`)
      .set('Cookie', userA.cookies)
      .set('X-CSRF-Token', userA.csrf)
      .send({ title: 'Ownership & Borrowing', phaseLabel: 'Phase 1' });
    expect(secRes.status).toBe(201);
    const sectionId = secRes.body.data.id;

    const t1 = await request(app)
      .post(`/api/v1/sections/${sectionId}/topics`)
      .set('Cookie', userA.cookies)
      .set('X-CSRF-Token', userA.csrf)
      .send({ title: 'Stack vs Heap', estimatedMinutes: 45 });
    const t2 = await request(app)
      .post(`/api/v1/sections/${sectionId}/topics`)
      .set('Cookie', userA.cookies)
      .set('X-CSRF-Token', userA.csrf)
      .send({ title: 'Lifetimes', estimatedMinutes: 60 });
    const t3 = await request(app)
      .post(`/api/v1/sections/${sectionId}/topics`)
      .set('Cookie', userA.cookies)
      .set('X-CSRF-Token', userA.csrf)
      .send({ title: 'Smart Pointers', estimatedMinutes: 75 });

    expect(t1.status).toBe(201);
    expect(t2.status).toBe(201);
    expect(t3.status).toBe(201);

    // Mark 1 of 3 topics COMPLETED -> 33%
    const statusRes = await request(app)
      .patch(`/api/v1/topics/${t1.body.data.id}/status`)
      .set('Cookie', userA.cookies)
      .set('X-CSRF-Token', userA.csrf)
      .send({ status: 'COMPLETED' });
    expect(statusRes.status).toBe(200);
    expect(statusRes.body.data.completedAt).toBeTruthy();

    const detail = await request(app)
      .get(`/api/v1/roadmaps/${roadmapId}`)
      .set('Cookie', userA.cookies);
    expect(detail.status).toBe(200);
    expect(detail.body.data.progress.totalTopics).toBe(3);
    expect(detail.body.data.progress.completedTopics).toBe(1);
    expect(detail.body.data.progress.percentage).toBe(33);

    // Reorder topics
    const reorderRes = await request(app)
      .patch('/api/v1/topics/reorder')
      .set('Cookie', userA.cookies)
      .set('X-CSRF-Token', userA.csrf)
      .send({
        roadmapId,
        items: [
          { id: t3.body.data.id, sectionId, orderIndex: 0 },
          { id: t1.body.data.id, sectionId, orderIndex: 1 },
          { id: t2.body.data.id, sectionId, orderIndex: 2 },
        ],
      });
    expect(reorderRes.status).toBe(200);
  });

  it('enforces strict user data isolation across private roadmaps and topics', async () => {
    const userA = await registerUser('OwnerUser');
    const userB = await registerUser('OtherUser');

    const rmRes = await request(app)
      .post('/api/v1/roadmaps')
      .set('Cookie', userA.cookies)
      .set('X-CSRF-Token', userA.csrf)
      .send({
        title: 'Private Interview Prep',
        category: 'Algorithms',
        visibility: 'PRIVATE',
      });
    const roadmapId = rmRes.body.data.id;

    const secRes = await request(app)
      .post(`/api/v1/roadmaps/${roadmapId}/sections`)
      .set('Cookie', userA.cookies)
      .set('X-CSRF-Token', userA.csrf)
      .send({ title: 'Graphs' });
    const topicRes = await request(app)
      .post(`/api/v1/sections/${secRes.body.data.id}/topics`)
      .set('Cookie', userA.cookies)
      .set('X-CSRF-Token', userA.csrf)
      .send({ title: 'Dijkstra' });

    // User B cannot view, update, delete, or add topics to User A's private roadmap
    const readB = await request(app)
      .get(`/api/v1/roadmaps/${roadmapId}`)
      .set('Cookie', userB.cookies);
    expect(readB.status).toBe(403);

    const patchTopicB = await request(app)
      .patch(`/api/v1/topics/${topicRes.body.data.id}/status`)
      .set('Cookie', userB.cookies)
      .set('X-CSRF-Token', userB.csrf)
      .send({ status: 'COMPLETED' });
    expect(patchTopicB.status).toBe(403);

    const deleteRmB = await request(app)
      .delete(`/api/v1/roadmaps/${roadmapId}`)
      .set('Cookie', userB.cookies)
      .set('X-CSRF-Token', userB.csrf);
    expect(deleteRmB.status).toBe(403);
  });

  it('exposes only PUBLIC roadmaps on /roadmaps/public with section previews', async () => {
    const user = await registerUser('CatalogOwner');

    await request(app)
      .post('/api/v1/roadmaps')
      .set('Cookie', user.cookies)
      .set('X-CSRF-Token', user.csrf)
      .send({
        title: 'Secret Private Roadmap',
        category: 'Core CS',
        visibility: 'PRIVATE',
      });

    const pubRm = await request(app)
      .post('/api/v1/roadmaps')
      .set('Cookie', user.cookies)
      .set('X-CSRF-Token', user.csrf)
      .send({
        title: 'Public Operating Systems',
        category: 'Systems Engineering',
        visibility: 'PUBLIC',
      });

    const sec = await request(app)
      .post(`/api/v1/roadmaps/${pubRm.body.data.id}/sections`)
      .set('Cookie', user.cookies)
      .set('X-CSRF-Token', user.csrf)
      .send({ title: 'Processes & Threads', phaseLabel: 'Phase 1' });

    await request(app)
      .post(`/api/v1/sections/${sec.body.data.id}/topics`)
      .set('Cookie', user.cookies)
      .set('X-CSRF-Token', user.csrf)
      .send({ title: 'Context Switching' });

    const pubRes = await request(app).get('/api/v1/roadmaps/public');
    expect(pubRes.status).toBe(200);
    expect(pubRes.body.data.items).toHaveLength(1);
    expect(pubRes.body.data.items[0].title).toBe('Public Operating Systems');
    expect(pubRes.body.data.items[0].sectionPreviews[0].topics[0].title).toBe(
      'Context Switching',
    );
  });
});
