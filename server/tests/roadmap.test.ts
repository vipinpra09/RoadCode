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

  it('creates and updates visual arrow-graph roadmaps, computes prerequisites, and enforces isolation', async () => {
    const userA = await registerUser('GraphCreator');
    const userB = await registerUser('GraphIntruder');

    const createRes = await request(app)
      .post('/api/v1/roadmaps/from-graph')
      .set('Cookie', userA.cookies)
      .set('X-CSRF-Token', userA.csrf)
      .send({
        title: 'Distributed Systems Graph',
        description: 'Built by connecting nodes with arrows',
        category: 'Systems',
        difficulty: 'INTERMEDIATE',
        visibility: 'PRIVATE',
        nodes: [
          {
            id: 'p1',
            kind: 'PHASE',
            title: 'Phase 1: Fundamentals',
            description: 'Core concepts',
            difficulty: 'BEGINNER',
            priority: 'HIGH',
            estimatedMinutes: 45,
            x: 80,
            y: 120,
          },
          {
            id: 't1',
            kind: 'TOPIC',
            title: 'Clocks & Ordering',
            description: 'Lamport & vector clocks',
            difficulty: 'INTERMEDIATE',
            priority: 'CRITICAL',
            estimatedMinutes: 90,
            x: 380,
            y: 80,
          },
          {
            id: 't2',
            kind: 'TOPIC',
            title: 'Raft Consensus',
            description: 'Leader election and log replication',
            difficulty: 'ADVANCED',
            priority: 'HIGH',
            estimatedMinutes: 120,
            x: 700,
            y: 160,
          },
        ],
        edges: [
          { id: 'e1', source: 'p1', target: 't1', label: 'starts' },
          { id: 'e2', source: 't1', target: 't2', label: 'unlocks' },
        ],
      });

    expect(createRes.status).toBe(201);
    const roadmap = createRes.body.data;
    expect(roadmap.sections).toHaveLength(1);
    expect(roadmap.sections[0].topics).toHaveLength(2);
    expect(roadmap.sections[0].topics[0].title).toBe('Clocks & Ordering');
    expect(roadmap.sections[0].topics[1].title).toBe('Raft Consensus');
    expect(roadmap.sections[0].topics[1].prerequisites).toContain('Clocks & Ordering');
    expect(roadmap.graphData?.nodes).toHaveLength(3);
    expect(roadmap.graphData?.edges).toHaveLength(2);

    // Mark first topic COMPLETED + add notes, then update graph adding another topic
    const firstTopicId = roadmap.sections[0].topics[0].id;
    const statusRes = await request(app)
      .patch(`/api/v1/topics/${firstTopicId}/status`)
      .set('Cookie', userA.cookies)
      .set('X-CSRF-Token', userA.csrf)
      .send({ status: 'COMPLETED' });
    expect(statusRes.status).toBe(200);
    expect(statusRes.body.data.status).toBe('COMPLETED');

    const notesRes = await request(app)
      .put(`/api/v1/topics/${firstTopicId}`)
      .set('Cookie', userA.cookies)
      .set('X-CSRF-Token', userA.csrf)
      .send({ notes: 'Mastered vector clocks!' });
    expect(notesRes.status).toBe(200);
    expect(notesRes.body.data.notes).toBe('Mastered vector clocks!');

    // Non-owner cannot overwrite graph
    const intruderRes = await request(app)
      .put(`/api/v1/roadmaps/${roadmap.id}/graph`)
      .set('Cookie', userB.cookies)
      .set('X-CSRF-Token', userB.csrf)
      .send({
        nodes: roadmap.graphData.nodes,
        edges: roadmap.graphData.edges,
      });
    expect(intruderRes.status).toBe(403);

    // Owner updates graph adding a 3rd topic
    const updateRes = await request(app)
      .put(`/api/v1/roadmaps/${roadmap.id}/graph`)
      .set('Cookie', userA.cookies)
      .set('X-CSRF-Token', userA.csrf)
      .send({
        nodes: [
          ...roadmap.graphData.nodes,
          {
            id: 't3',
            kind: 'TOPIC',
            title: 'Two-Phase Commit',
            description: 'Distributed transactions',
            difficulty: 'ADVANCED',
            priority: 'MEDIUM',
            estimatedMinutes: 75,
            x: 1020,
            y: 160,
          },
        ],
        edges: [
          ...roadmap.graphData.edges,
          { id: 'e3', source: 't2', target: 't3', label: '' },
        ],
      });

    expect(updateRes.status).toBe(200);
    const updatedTopics = updateRes.body.data.sections[0].topics;
    expect(updatedTopics).toHaveLength(3);
    expect(updatedTopics[0].status).toBe('COMPLETED');
    expect(updatedTopics[0].notes).toBe('Mastered vector clocks!');
    expect(updatedTopics[2].prerequisites).toContain('Raft Consensus');
    expect(updateRes.body.data.progress.completedTopics).toBe(1);
    expect(updateRes.body.data.progress.totalTopics).toBe(3);
  });

  it('preserves mapped topic progress when an earlier new node has the same title', async () => {
    const user = await registerUser('GraphDuplicateTitle');
    const original = { id: 'original', kind: 'TOPIC', title: 'Practice', x: 100, y: 100 };
    const created = await request(app)
      .post('/api/v1/roadmaps/from-graph')
      .set('Cookie', user.cookies)
      .set('X-CSRF-Token', user.csrf)
      .send({ title: 'Duplicate titles', category: 'General', nodes: [original], edges: [] });
    expect(created.status).toBe(201);
    const roadmap = created.body.data;
    const originalId = roadmap.sections[0].topics[0].id;
    const marked = await request(app)
      .patch(`/api/v1/topics/${originalId}/status`)
      .set('Cookie', user.cookies)
      .set('X-CSRF-Token', user.csrf)
      .send({ status: 'COMPLETED' });
    expect(marked.status).toBe(200);

    const updated = await request(app)
      .put(`/api/v1/roadmaps/${roadmap.id}/graph`)
      .set('Cookie', user.cookies)
      .set('X-CSRF-Token', user.csrf)
      .send({ nodes: [{ ...original, id: 'new', x: 0 }, original], edges: [] });
    expect(updated.status).toBe(200);
    const topics = updated.body.data.sections[0].topics;
    expect(topics).toHaveLength(2);
    expect(topics.find((topic: { id: string }) => topic.id === originalId)?.status).toBe('COMPLETED');
    expect(updated.body.data.graphData.topicNodeMap.original).toBe(originalId);
    expect(updated.body.data.graphData.topicNodeMap.new).not.toBe(originalId);
  });

  it('enforces a maximum of 5 roadmaps per user across creation and cloning', async () => {
    const owner = await registerUser('LimitOwner');
    const publicAuthor = await registerUser('PublicAuthor');

    const pubRes = await request(app)
      .post('/api/v1/roadmaps')
      .set('Cookie', publicAuthor.cookies)
      .set('X-CSRF-Token', publicAuthor.csrf)
      .send({
        title: 'Public Template',
        category: 'General',
        visibility: 'PUBLIC',
      });
    expect(pubRes.status).toBe(201);

    const createdIds: string[] = [];
    for (let i = 1; i <= 5; i++) {
      const res = await request(app)
        .post('/api/v1/roadmaps')
        .set('Cookie', owner.cookies)
        .set('X-CSRF-Token', owner.csrf)
        .send({ title: `Roadmap ${i}`, category: 'Backend' });
      expect(res.status).toBe(201);
      createdIds.push(res.body.data.id);
    }

    const sixthCreate = await request(app)
      .post('/api/v1/roadmaps')
      .set('Cookie', owner.cookies)
      .set('X-CSRF-Token', owner.csrf)
      .send({ title: 'Roadmap 6', category: 'Backend' });
    expect(sixthCreate.status).toBe(400);
    expect(sixthCreate.body.error.code).toBe('ROADMAP_LIMIT_REACHED');

    const sixthClone = await request(app)
      .post(`/api/v1/roadmaps/${pubRes.body.data.id}/clone`)
      .set('Cookie', owner.cookies)
      .set('X-CSRF-Token', owner.csrf);
    expect(sixthClone.status).toBe(400);
    expect(sixthClone.body.error.code).toBe('ROADMAP_LIMIT_REACHED');

    // Deleting one frees a slot
    const delRes = await request(app)
      .delete(`/api/v1/roadmaps/${createdIds[0]}`)
      .set('Cookie', owner.cookies)
      .set('X-CSRF-Token', owner.csrf);
    expect(delRes.status).toBe(200);

    const replacementRes = await request(app)
      .post('/api/v1/roadmaps')
      .set('Cookie', owner.cookies)
      .set('X-CSRF-Token', owner.csrf)
      .send({ title: 'Replacement Roadmap', category: 'Backend' });
    expect(replacementRes.status).toBe(201);
  });

  it('enforces a maximum of 5 resources per user', async () => {
    const user = await registerUser('ResourceLimitUser');

    const createdIds: string[] = [];
    for (let i = 1; i <= 5; i++) {
      const res = await request(app)
        .post('/api/v1/resources')
        .set('Cookie', user.cookies)
        .set('X-CSRF-Token', user.csrf)
        .send({
          title: `Resource ${i}`,
          type: 'DOCUMENTATION',
          url: `https://example.com/doc-${i}`,
        });
      expect(res.status).toBe(201);
      createdIds.push(res.body.data.id);
    }

    const sixthRes = await request(app)
      .post('/api/v1/resources')
      .set('Cookie', user.cookies)
      .set('X-CSRF-Token', user.csrf)
      .send({
        title: 'Resource 6',
        type: 'DOCUMENTATION',
        url: 'https://example.com/doc-6',
      });
    expect(sixthRes.status).toBe(400);
    expect(sixthRes.body.error.code).toBe('RESOURCE_LIMIT_REACHED');

    // Deleting one frees a slot
    const delRes = await request(app)
      .delete(`/api/v1/resources/${createdIds[0]}`)
      .set('Cookie', user.cookies)
      .set('X-CSRF-Token', user.csrf);
    expect(delRes.status).toBe(200);

    const replacementRes = await request(app)
      .post('/api/v1/resources')
      .set('Cookie', user.cookies)
      .set('X-CSRF-Token', user.csrf)
      .send({
        title: 'Replacement Resource',
        type: 'ARTICLE',
      });
    expect(replacementRes.status).toBe(201);
  });

  it('allows copies of public resources while submissions are disabled and omits private copies from roadmap clones', async () => {
    const author = await registerUser('PolicyAuthor');
    const reader = await registerUser('PolicyReader');
    const me = await request(app).get('/api/v1/auth/me').set('Cookie', author.cookies);
    const actorId = me.body.data.user.id;
    const roadmap = await request(app).post('/api/v1/roadmaps').set('Cookie', author.cookies).set('X-CSRF-Token', author.csrf).send({ title: 'Policy roadmap', category: 'CS', visibility: 'PUBLIC' });
    const roadmapId = roadmap.body.data.id;
    await mockPrisma.roadmap.update({ where: { id: roadmapId }, data: { moderationStatus: 'APPROVED' } });
    const create = (title: string, visibility: string) => request(app).post('/api/v1/resources').set('Cookie', author.cookies).set('X-CSRF-Token', author.csrf).send({ title, type: 'ARTICLE', visibility, roadmapId });
    const publicResource = await create('Public lesson', 'PUBLIC');
    const privateResource = await create('Private lesson', 'PRIVATE');
    const pendingResource = await create('Pending lesson', 'PUBLIC');
    expect(pendingResource.status).toBe(201);
    await mockPrisma.resource.update({ where: { id: pendingResource.body.data.id }, data: { moderationStatus: 'PENDING_REVIEW' } });
    expect(publicResource.status).toBe(201);
    expect(privateResource.status).toBe(201);
    await mockPrisma.resource.update({ where: { id: publicResource.body.data.id }, data: { moderationStatus: 'APPROVED' } });
    const { updatePlatformSettings } = await import('../src/services/admin/settings.service.js');
    await updatePlatformSettings({ allowResourceSubmissions: false }, actorId);
    try {
      const clonePublic = await request(app).post(`/api/v1/resources/${publicResource.body.data.id}/clone`).set('Cookie', reader.cookies).set('X-CSRF-Token', reader.csrf);
      expect(clonePublic.status).toBe(201);
      const clonePrivate = await request(app).post(`/api/v1/resources/${privateResource.body.data.id}/clone`).set('Cookie', author.cookies).set('X-CSRF-Token', author.csrf);
      expect(clonePrivate.status).toBe(403);
      const clonePending = await request(app).post(`/api/v1/resources/${pendingResource.body.data.id}/clone`).set('Cookie', author.cookies).set('X-CSRF-Token', author.csrf);
      expect(clonePending.status).toBe(403);
      const copy = await request(app).post(`/api/v1/roadmaps/${roadmapId}/clone`).set('Cookie', reader.cookies).set('X-CSRF-Token', reader.csrf);
      expect(copy.status).toBe(201);
      const resources = await mockPrisma.resource.findMany({ where: { roadmapId: copy.body.data.id } });
      expect(resources.map((r: { title: string }) => r.title)).toEqual(['Public lesson']);
    } finally {
      await updatePlatformSettings({ allowResourceSubmissions: true }, actorId);
    }
  });

  it('supports public resource sharing, visibility isolation, and cloning', async () => {
    const alice = await registerUser('PublicResAlice');
    const bob = await registerUser('PublicResBob');

    const pubCreate = await request(app)
      .post('/api/v1/resources')
      .set('Cookie', alice.cookies)
      .set('X-CSRF-Token', alice.csrf)
      .send({
        title: 'React Official Docs',
        type: 'DOCUMENTATION',
        url: 'https://react.dev',
        description: 'Official React documentation',
        notes: 'Alice private study note',
        visibility: 'PUBLIC',
        verified: true,
      });
    expect(pubCreate.status).toBe(201);
    expect(pubCreate.body.data.visibility).toBe('PUBLIC');
    expect(pubCreate.body.data.verified).toBe(false);
    const publicId = pubCreate.body.data.id;

    const forgeVerification = await request(app)
      .put(`/api/v1/resources/${publicId}`)
      .set('Cookie', alice.cookies)
      .set('X-CSRF-Token', alice.csrf)
      .send({ verified: true });
    expect(forgeVerification.status).toBe(200);
    expect(forgeVerification.body.data.verified).toBe(false);
    expect(forgeVerification.body.data.visibility).toBe('PUBLIC');

    const privCreate = await request(app)
      .post('/api/v1/resources')
      .set('Cookie', alice.cookies)
      .set('X-CSRF-Token', alice.csrf)
      .send({
        title: 'Alice Secret Notes',
        type: 'OTHER',
        visibility: 'PRIVATE',
      });
    expect(privCreate.status).toBe(201);
    const privateId = privCreate.body.data.id;

    // Unauthenticated public endpoint exposes only PUBLIC resources without private notes
    const guestPublic = await request(app).get('/api/v1/resources/public');
    expect(guestPublic.status).toBe(200);
    const guestTitles = guestPublic.body.data.map((r: { title: string }) => r.title);
    expect(guestTitles).toContain('React Official Docs');
    expect(guestTitles).not.toContain('Alice Secret Notes');
    const guestPubItem = guestPublic.body.data.find((r: { id: string }) => r.id === publicId);
    expect(guestPubItem.ownerUsername).toBe('PublicResAlice');
    expect(guestPubItem).not.toHaveProperty('notes');
    expect(guestPubItem).not.toHaveProperty('moderatedById');
    expect(guestPubItem).not.toHaveProperty('roadmap');

    // Authenticated scope=public for Bob
    const bobPublic = await request(app)
      .get('/api/v1/resources?scope=public')
      .set('Cookie', bob.cookies);
    expect(bobPublic.status).toBe(200);
    expect(bobPublic.body.data.some((r: { id: string }) => r.id === publicId)).toBe(true);
    expect(bobPublic.body.data.some((r: { id: string }) => r.id === privateId)).toBe(false);

    // Bob cannot clone Alice's private resource
    const badClone = await request(app)
      .post(`/api/v1/resources/${privateId}/clone`)
      .set('Cookie', bob.cookies)
      .set('X-CSRF-Token', bob.csrf);
    expect(badClone.status).toBe(403);

    // Bob can clone Alice's public resource into his private library
    const goodClone = await request(app)
      .post(`/api/v1/resources/${publicId}/clone`)
      .set('Cookie', bob.cookies)
      .set('X-CSRF-Token', bob.csrf);
    expect(goodClone.status).toBe(201);
    expect(goodClone.body.data.title).toBe('React Official Docs');
    expect(goodClone.body.data.visibility).toBe('PRIVATE');
    expect(goodClone.body.data.id).not.toBe(publicId);

    // Curated DSA .xlsx & .md docs are exposed on /resources/public and can be cloned
    const curatedItem = guestPublic.body.data.find(
      (r: { title: string }) => r.title === 'Striver A2Z DSA Sheet (.xlsx)',
    );
    expect(curatedItem).toBeTruthy();
    expect(curatedItem.url).toBe('/resources/dsa/striver-a2z-dsa-sheet.xlsx');

    const cloneCurated = await request(app)
      .post(`/api/v1/resources/${curatedItem.id}/clone`)
      .set('Cookie', bob.cookies)
      .set('X-CSRF-Token', bob.csrf);
    expect(cloneCurated.status).toBe(201);
    expect(cloneCurated.body.data.url).toBe('/resources/dsa/striver-a2z-dsa-sheet.xlsx');
    expect(cloneCurated.body.data.visibility).toBe('PRIVATE');
  });

  it('hides owner/admin topic completion and progress from other users viewing public roadmaps', async () => {
    const author = await registerUser('PubAuthorProg');
    const viewer = await registerUser('PubViewerProg');

    // Author creates a PUBLIC roadmap with one section and one topic
    const createRm = await request(app)
      .post('/api/v1/roadmaps')
      .set('Cookie', author.cookies)
      .set('X-CSRF-Token', author.csrf)
      .send({
        title: 'Public Systems Track',
        category: 'Systems',
        visibility: 'PUBLIC',
      });
    expect(createRm.status).toBe(201);
    const roadmapId = createRm.body.data.id as string;

    const createSec = await request(app)
      .post(`/api/v1/roadmaps/${roadmapId}/sections`)
      .set('Cookie', author.cookies)
      .set('X-CSRF-Token', author.csrf)
      .send({ title: 'Phase 1', phaseLabel: 'Phase 1' });
    expect(createSec.status).toBe(201);
    const sectionId = createSec.body.data.id as string;

    const createTop = await request(app)
      .post(`/api/v1/sections/${sectionId}/topics`)
      .set('Cookie', author.cookies)
      .set('X-CSRF-Token', author.csrf)
      .send({
        title: 'Memory Management',
        estimatedMinutes: 60,
        subtopics: [{ id: 'st-1', title: 'Paging', completed: false }],
      });
    expect(createTop.status).toBe(201);
    const topicId = createTop.body.data.id as string;

    // Author completes the topic, checks subtopic, and adds personal notes
    const patchTopic = await request(app)
      .put(`/api/v1/topics/${topicId}`)
      .set('Cookie', author.cookies)
      .set('X-CSRF-Token', author.csrf)
      .send({
        notes: 'Author private note',
        subtopics: [{ id: 'st-1', title: 'Paging', completed: true }],
      });
    expect(patchTopic.status).toBe(200);

    const completeTopic = await request(app)
      .patch(`/api/v1/topics/${topicId}/status`)
      .set('Cookie', author.cookies)
      .set('X-CSRF-Token', author.csrf)
      .send({ status: 'COMPLETED' });
    expect(completeTopic.status).toBe(200);

    // Owner still sees their own completion
    const ownerView = await request(app)
      .get(`/api/v1/roadmaps/${roadmapId}`)
      .set('Cookie', author.cookies);
    expect(ownerView.status).toBe(200);
    expect(ownerView.body.data.progress.percentage).toBe(100);
    expect(ownerView.body.data.sections[0].topics[0].status).toBe('COMPLETED');
    expect(ownerView.body.data.sections[0].topics[0].notes).toBe('Author private note');

    // Another user viewing the public roadmap sees 0% progress and NOT_STARTED topics
    const viewerDetail = await request(app)
      .get(`/api/v1/roadmaps/${roadmapId}`)
      .set('Cookie', viewer.cookies);
    expect(viewerDetail.status).toBe(200);
    expect(viewerDetail.body.data.isOwner).toBe(false);
    expect(viewerDetail.body.data.status).toBe('ACTIVE');
    expect(viewerDetail.body.data.progress.percentage).toBe(0);
    expect(viewerDetail.body.data.progress.completedTopics).toBe(0);
    expect(viewerDetail.body.data.sections[0].topics[0].status).toBe('NOT_STARTED');
    expect(viewerDetail.body.data.sections[0].topics[0].notes).toBe('');
    expect(viewerDetail.body.data.sections[0].topics[0].subtopics[0].completed).toBe(false);

    // Unauthenticated public detail and public catalog also hide owner progress
    const guestDetail = await request(app).get(`/api/v1/roadmaps/public/${roadmapId}`);
    expect(guestDetail.status).toBe(200);
    expect(guestDetail.body.data.progress.percentage).toBe(0);
    expect(guestDetail.body.data.sections[0].topics[0].status).toBe('NOT_STARTED');

    const guestCatalog = await request(app).get('/api/v1/roadmaps/public?search=Public%20Systems%20Track');
    expect(guestCatalog.status).toBe(200);
    const listed = guestCatalog.body.data.items.find((r: { id: string }) => r.id === roadmapId);
    expect(listed).toBeTruthy();
    expect(listed.status).toBe('ACTIVE');
    expect(listed.progress.percentage).toBe(0);
    expect(listed.sectionPreviews[0].topics[0].status).toBe('NOT_STARTED');
  });

  it('queues uploaded attachment fileKeys for storage deletion when deleting a roadmap', async () => {
    const owner = await registerUser('DeleteRmOwner');
    const rmRes = await request(app)
      .post('/api/v1/roadmaps')
      .set('Cookie', owner.cookies)
      .set('X-CSRF-Token', owner.csrf)
      .send({ title: 'Roadmap With Files', category: 'CS', visibility: 'PRIVATE' });
    expect(rmRes.status).toBe(201);
    const roadmapId = rmRes.body.data.id as string;
    const ownerId = rmRes.body.data.userId as string;

    await mockPrisma.roadmapAttachment.create({
      data: {
        roadmapId,
        userId: ownerId,
        fileName: 'sheet1.xlsx',
        fileType: 'xlsx',
        mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        sizeBytes: 100,
        fileKey: 'rm-att-key-1',
        fileUrl: 'https://utfs.io/f/rm-att-key-1',
      },
    });
    await mockPrisma.roadmapAttachment.create({
      data: {
        roadmapId,
        userId: ownerId,
        fileName: 'sheet2.xlsx',
        fileType: 'xlsx',
        mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        sizeBytes: 100,
        fileKey: 'rm-att-key-2',
        fileUrl: 'https://utfs.io/f/rm-att-key-2',
      },
    });
    await mockPrisma.roadmapAttachment.create({
      data: {
        roadmapId,
        userId: ownerId,
        fileName: 'legacy.pdf',
        fileType: 'pdf',
        mimeType: 'application/pdf',
        sizeBytes: 50,
        fileKey: null,
        data: Buffer.from('%PDF-1.4\n'),
      },
    });

    const delRes = await request(app)
      .delete(`/api/v1/roadmaps/${roadmapId}`)
      .set('Cookie', owner.cookies)
      .set('X-CSRF-Token', owner.csrf);
    expect(delRes.status).toBe(200);

    const queued = await mockPrisma.storageCleanupJob.findMany({ where: { action: 'DELETE' } });
    expect(queued.map((j: { fileKey: string }) => j.fileKey).sort()).toEqual([
      'rm-att-key-1',
      'rm-att-key-2',
    ]);
    const remainingAttachments = await mockPrisma.roadmapAttachment.findMany({
      where: { roadmapId },
    });
    expect(remainingAttachments).toHaveLength(0);
  });

  it('requires renewed moderation for material edits to approved public roadmaps when moderation is enabled', async () => {
    await mockPrisma.platformSetting.upsert({
      where: { key: 'global_platform_settings' },
      create: {
        key: 'global_platform_settings',
        value: {
          maintenanceMode: false,
          allowPublicRoadmapSubmissions: true,
          allowResourceSubmissions: true,
          requireModerationForPublicRoadmaps: true,
          aiAssistantEnabled: true,
          platformAnnouncement: '',
        },
      },
      update: {
        value: {
          maintenanceMode: false,
          allowPublicRoadmapSubmissions: true,
          allowResourceSubmissions: true,
          requireModerationForPublicRoadmaps: true,
          aiAssistantEnabled: true,
          platformAnnouncement: '',
        },
      },
    });

    const author = await registerUser('ModAuthor');
    const rmRes = await request(app)
      .post('/api/v1/roadmaps')
      .set('Cookie', author.cookies)
      .set('X-CSRF-Token', author.csrf)
      .send({ title: 'Approved Public RM', category: 'Backend', visibility: 'PUBLIC' });
    expect(rmRes.status).toBe(201);
    const roadmapId = rmRes.body.data.id as string;

    const secRes = await request(app)
      .post(`/api/v1/roadmaps/${roadmapId}/sections`)
      .set('Cookie', author.cookies)
      .set('X-CSRF-Token', author.csrf)
      .send({ title: 'Phase 1' });
    const sec2Res = await request(app)
      .post(`/api/v1/roadmaps/${roadmapId}/sections`)
      .set('Cookie', author.cookies)
      .set('X-CSRF-Token', author.csrf)
      .send({ title: 'Phase 2' });
    const topicRes = await request(app)
      .post(`/api/v1/sections/${secRes.body.data.id}/topics`)
      .set('Cookie', author.cookies)
      .set('X-CSRF-Token', author.csrf)
      .send({
        title: 'HTTP Basics',
        subtopics: [{ id: 'st-1', title: 'Status codes', completed: false }],
      });

    const approve = async () =>
      mockPrisma.roadmap.update({
        where: { id: roadmapId },
        data: {
          moderationStatus: 'APPROVED',
          moderationReason: 'Looks good',
          moderatedAt: new Date('2026-12-01T00:00:00.000Z'),
          moderatedById: 'admin-1',
        },
      });
    const getStatus = async () => {
      const rm = await mockPrisma.roadmap.findUnique({ where: { id: roadmapId } });
      return {
        moderationStatus: rm?.moderationStatus,
        moderationReason: rm?.moderationReason,
        moderatedAt: rm?.moderatedAt,
        moderatedById: rm?.moderatedById,
      };
    };

    // Personal progress updates must NOT trigger renewed moderation
    await approve();
    await request(app)
      .put(`/api/v1/topics/${topicRes.body.data.id}`)
      .set('Cookie', author.cookies)
      .set('X-CSRF-Token', author.csrf)
      .send({
        notes: 'Personal study note',
        status: 'COMPLETED',
        subtopics: [{ id: 'st-1', title: 'Status codes', completed: true }],
      });
    expect((await getStatus()).moderationStatus).toBe('APPROVED');

    // Editing roadmap title triggers PENDING_REVIEW
    const updTitle = await request(app)
      .put(`/api/v1/roadmaps/${roadmapId}`)
      .set('Cookie', author.cookies)
      .set('X-CSRF-Token', author.csrf)
      .send({ title: 'Changed Title' });
    expect(updTitle.status).toBe(200);
    expect(await getStatus()).toEqual({
      moderationStatus: 'PENDING_REVIEW',
      moderationReason: '',
      moderatedAt: null,
      moderatedById: null,
    });

    // Editing section title triggers PENDING_REVIEW
    await approve();
    await request(app)
      .put(`/api/v1/sections/${secRes.body.data.id}`)
      .set('Cookie', author.cookies)
      .set('X-CSRF-Token', author.csrf)
      .send({ title: 'Edited Phase 1' });
    expect((await getStatus()).moderationStatus).toBe('PENDING_REVIEW');

    // Editing topic title triggers PENDING_REVIEW
    await approve();
    await request(app)
      .put(`/api/v1/topics/${topicRes.body.data.id}`)
      .set('Cookie', author.cookies)
      .set('X-CSRF-Token', author.csrf)
      .send({ title: 'Edited Topic' });
    expect((await getStatus()).moderationStatus).toBe('PENDING_REVIEW');

    // Deleting a section triggers PENDING_REVIEW
    await approve();
    await request(app)
      .delete(`/api/v1/sections/${sec2Res.body.data.id}`)
      .set('Cookie', author.cookies)
      .set('X-CSRF-Token', author.csrf);
    expect((await getStatus()).moderationStatus).toBe('PENDING_REVIEW');

    // Deleting a topic triggers PENDING_REVIEW
    await approve();
    await request(app)
      .delete(`/api/v1/topics/${topicRes.body.data.id}`)
      .set('Cookie', author.cookies)
      .set('X-CSRF-Token', author.csrf);
    expect((await getStatus()).moderationStatus).toBe('PENDING_REVIEW');

    // When moderation is disabled, material edits stay APPROVED
    await mockPrisma.platformSetting.update({
      where: { key: 'global_platform_settings' },
      data: {
        value: {
          maintenanceMode: false,
          allowPublicRoadmapSubmissions: true,
          allowResourceSubmissions: true,
          requireModerationForPublicRoadmaps: false,
          aiAssistantEnabled: true,
          platformAnnouncement: '',
        },
      },
    });
    await approve();
    await request(app)
      .put(`/api/v1/roadmaps/${roadmapId}`)
      .set('Cookie', author.cookies)
      .set('X-CSRF-Token', author.csrf)
      .send({ description: 'Updated when moderation disabled' });
    expect((await getStatus()).moderationStatus).toBe('APPROVED');

    // Re-enable moderation and verify graph node URL or edge label edits trigger PENDING_REVIEW
    await mockPrisma.platformSetting.update({
      where: { key: 'global_platform_settings' },
      data: {
        value: {
          maintenanceMode: false,
          allowPublicRoadmapSubmissions: true,
          allowResourceSubmissions: true,
          requireModerationForPublicRoadmaps: true,
          aiAssistantEnabled: true,
          platformAnnouncement: '',
        },
      },
    });
    const baseNodes = [
      {
        id: 'phase-1',
        kind: 'PHASE',
        title: 'Phase 1',
        description: '',
        difficulty: 'BEGINNER',
        priority: 'MEDIUM',
        estimatedMinutes: 60,
        x: 100,
        y: 100,
      },
      {
        id: 'topic-1',
        kind: 'TOPIC',
        title: 'HTTP',
        description: 'Basics',
        url: 'https://developer.mozilla.org/en-US/docs/Web/HTTP',
        difficulty: 'BEGINNER',
        priority: 'MEDIUM',
        estimatedMinutes: 60,
        x: 100,
        y: 240,
      },
    ];
    const baseEdges = [{ id: 'edge-1', source: 'phase-1', target: 'topic-1', label: 'next' }];
    await request(app)
      .put(`/api/v1/roadmaps/${roadmapId}/graph`)
      .set('Cookie', author.cookies)
      .set('X-CSRF-Token', author.csrf)
      .send({ nodes: baseNodes, edges: baseEdges });

    // Pure coordinate move on approved graph must stay APPROVED
    await approve();
    const moveRes = await request(app)
      .put(`/api/v1/roadmaps/${roadmapId}/graph`)
      .set('Cookie', author.cookies)
      .set('X-CSRF-Token', author.csrf)
      .send({
        nodes: baseNodes.map((n) => ({ ...n, x: n.x + 20, y: n.y + 10 })),
        edges: baseEdges,
      });
    expect(moveRes.status).toBe(200);
    expect((await getStatus()).moderationStatus).toBe('APPROVED');

    // Changing only a graph node URL must trigger PENDING_REVIEW
    const urlRes = await request(app)
      .put(`/api/v1/roadmaps/${roadmapId}/graph`)
      .set('Cookie', author.cookies)
      .set('X-CSRF-Token', author.csrf)
      .send({
        nodes: baseNodes.map((n) =>
          n.id === 'topic-1' ? { ...n, url: 'https://example.org/changed-link' } : n,
        ),
        edges: baseEdges,
      });
    expect(urlRes.status).toBe(200);
    expect((await getStatus()).moderationStatus).toBe('PENDING_REVIEW');

    // Changing only an edge label must trigger PENDING_REVIEW
    await approve();
    const labelRes = await request(app)
      .put(`/api/v1/roadmaps/${roadmapId}/graph`)
      .set('Cookie', author.cookies)
      .set('X-CSRF-Token', author.csrf)
      .send({
        nodes: baseNodes.map((n) =>
          n.id === 'topic-1' ? { ...n, url: 'https://example.org/changed-link' } : n,
        ),
        edges: [{ ...baseEdges[0], label: 'requires' }],
      });
    expect(labelRes.status).toBe(200);
    expect((await getStatus()).moderationStatus).toBe('PENDING_REVIEW');
  });

  it('preserves custom graphData, remaps topicNodeMap and sectionNodeMap, drops foreign IDs, and keeps cloned progress independent', async () => {
    const author = await registerUser('GraphCloneAuthor');
    const cloner = await registerUser('GraphCloneUser');

    const createRes = await request(app)
      .post('/api/v1/roadmaps/from-graph')
      .set('Cookie', author.cookies)
      .set('X-CSRF-Token', author.csrf)
      .send({
        title: 'Custom Flowchart Path',
        description: 'With positions and edge labels',
        category: 'Architecture',
        difficulty: 'INTERMEDIATE',
        visibility: 'PUBLIC',
        nodes: [
          {
            id: 'p1',
            kind: 'PHASE',
            title: 'Core Phase',
            description: 'Phase description',
            difficulty: 'BEGINNER',
            priority: 'HIGH',
            estimatedMinutes: 60,
            x: 111,
            y: 222,
          },
          {
            id: 't1',
            kind: 'TOPIC',
            title: 'Queues',
            description: 'Message brokers',
            url: 'https://example.org/queues',
            difficulty: 'INTERMEDIATE',
            priority: 'CRITICAL',
            estimatedMinutes: 90,
            x: 444,
            y: 333,
          },
          {
            id: 't2',
            kind: 'TOPIC',
            title: 'Streams',
            description: 'Event logs',
            difficulty: 'ADVANCED',
            priority: 'HIGH',
            estimatedMinutes: 120,
            x: 777,
            y: 444,
          },
        ],
        edges: [
          { id: 'e1', source: 'p1', target: 't1', label: 'begins' },
          { id: 'e2', source: 't1', target: 't2', label: 'leads-to' },
        ],
      });
    expect(createRes.status).toBe(201);
    const sourceRm = createRes.body.data;
    const sourceSecId = sourceRm.sections[0].id as string;
    const sourceT1Id = sourceRm.sections[0].topics[0].id as string;
    const sourceT2Id = sourceRm.sections[0].topics[1].id as string;

    // Inject extra graph metadata and a stale/foreign topic ID to ensure it is never retained
    await mockPrisma.roadmap.update({
      where: { id: sourceRm.id },
      data: {
        graphData: {
          ...sourceRm.graphData,
          viewport: { x: 25, y: 40, zoom: 1.2 },
          topicNodeMap: {
            ...sourceRm.graphData.topicNodeMap,
            staleNode: '00000000-0000-4000-8000-000000000099',
          },
        },
      },
    });

    // Author completes topic 1 and adds notes/bookmark
    await request(app)
      .put(`/api/v1/topics/${sourceT1Id}`)
      .set('Cookie', author.cookies)
      .set('X-CSRF-Token', author.csrf)
      .send({ status: 'COMPLETED', notes: 'Author private progress', actualMinutes: 80 });
    await request(app)
      .patch(`/api/v1/topics/${sourceT1Id}/bookmark`)
      .set('Cookie', author.cookies)
      .set('X-CSRF-Token', author.csrf);

    const cloneRes = await request(app)
      .post(`/api/v1/roadmaps/${sourceRm.id}/clone`)
      .set('Cookie', cloner.cookies)
      .set('X-CSRF-Token', cloner.csrf);
    expect(cloneRes.status).toBe(201);
    const cloned = cloneRes.body.data;

    expect(cloned.graphData.nodes).toEqual(sourceRm.graphData.nodes);
    expect(cloned.graphData.edges).toEqual(sourceRm.graphData.edges);
    expect(cloned.graphData.viewport).toEqual({ x: 25, y: 40, zoom: 1.2 });

    const clonedSecId = cloned.sections[0].id as string;
    const clonedT1 = cloned.sections[0].topics.find((t: { title: string }) => t.title === 'Queues');
    const clonedT2 = cloned.sections[0].topics.find((t: { title: string }) => t.title === 'Streams');

    expect(clonedSecId).not.toBe(sourceSecId);
    expect(clonedT1.id).not.toBe(sourceT1Id);
    expect(clonedT2.id).not.toBe(sourceT2Id);
    expect(cloned.graphData.topicNodeMap).toEqual({
      t1: clonedT1.id,
      t2: clonedT2.id,
    });
    expect(cloned.graphData.topicNodeMap).not.toHaveProperty('staleNode');
    expect(cloned.graphData.sectionNodeMap).toEqual({ p1: clonedSecId });

    // Cloned progress starts clean and updating it does not affect the original
    expect(clonedT1.status).toBe('NOT_STARTED');
    expect(clonedT1.actualMinutes).toBe(0);
    expect(clonedT1.notes ?? '').toBe('');
    expect(Boolean(clonedT1.isBookmarked)).toBe(false);

    await request(app)
      .patch(`/api/v1/topics/${clonedT2.id}/status`)
      .set('Cookie', cloner.cookies)
      .set('X-CSRF-Token', cloner.csrf)
      .send({ status: 'IN_PROGRESS' });

    const authorAfter = await request(app)
      .get(`/api/v1/roadmaps/${sourceRm.id}`)
      .set('Cookie', author.cookies);
    expect(
      authorAfter.body.data.sections[0].topics.find((t: { id: string }) => t.id === sourceT1Id)
        .status,
    ).toBe('COMPLETED');
    expect(
      authorAfter.body.data.sections[0].topics.find((t: { id: string }) => t.id === sourceT2Id)
        .status,
    ).toBe('NOT_STARTED');
  });

  it('preserves section-linked resources, topics, progress, and bookmarks when editing graphs', async () => {
    const user = await registerUser('GraphSecResUser');

    const createRes = await request(app)
      .post('/api/v1/roadmaps/from-graph')
      .set('Cookie', user.cookies)
      .set('X-CSRF-Token', user.csrf)
      .send({
        title: 'Section Resource Graph',
        category: 'Backend',
        nodes: [
          { id: 'p1', kind: 'PHASE', title: 'Practice', x: 80, y: 100 },
          { id: 'p2', kind: 'PHASE', title: 'Advanced', x: 80, y: 340 },
          { id: 't1', kind: 'TOPIC', title: 'Indexing', x: 380, y: 100 },
          { id: 't2', kind: 'TOPIC', title: 'Replication', x: 380, y: 340 },
        ],
        edges: [
          { id: 'e1', source: 'p1', target: 't1', label: '' },
          { id: 'e2', source: 'p2', target: 't2', label: '' },
        ],
      });
    expect(createRes.status).toBe(201);
    const roadmap = createRes.body.data;
    const origP1SecId = roadmap.sections[0].id as string;
    const origP2SecId = roadmap.sections[1].id as string;
    const origT1Id = roadmap.sections[0].topics[0].id as string;

    // Attach section-level resources directly to both sections and mark topic progress + bookmark
    const secRes1 = await mockPrisma.resource.create({
      data: {
        userId: roadmap.userId,
        roadmapId: roadmap.id,
        sectionId: origP1SecId,
        topicId: null,
        title: 'Phase 1 Playlist',
        url: 'https://youtube.com/playlist?list=p1',
        type: 'YOUTUBE',
        visibility: 'PRIVATE',
        notes: '',
      },
    });
    const secRes2 = await mockPrisma.resource.create({
      data: {
        userId: roadmap.userId,
        roadmapId: roadmap.id,
        sectionId: origP2SecId,
        topicId: null,
        title: 'Phase 2 Playlist',
        url: 'https://youtube.com/playlist?list=p2',
        type: 'YOUTUBE',
        visibility: 'PRIVATE',
        notes: '',
      },
    });
    await request(app)
      .patch(`/api/v1/topics/${origT1Id}/status`)
      .set('Cookie', user.cookies)
      .set('X-CSRF-Token', user.csrf)
      .send({ status: 'COMPLETED' });
    await request(app)
      .patch(`/api/v1/topics/${origT1Id}/bookmark`)
      .set('Cookie', user.cookies)
      .set('X-CSRF-Token', user.csrf);

    // Insert an earlier duplicate-titled phase, rename p1, reorder p2 above p1, and replace p2 with p2-new
    const updRes = await request(app)
      .put(`/api/v1/roadmaps/${roadmap.id}/graph`)
      .set('Cookie', user.cookies)
      .set('X-CSRF-Token', user.csrf)
      .send({
        nodes: [
          { id: 'p-new', kind: 'PHASE', title: 'Practice', x: 80, y: 20 },
          { id: 'p2-new', kind: 'PHASE', title: 'Replaced Advanced', x: 80, y: 180 },
          { id: 'p1', kind: 'PHASE', title: 'Practice Renamed', x: 80, y: 400 },
          { id: 't1', kind: 'TOPIC', title: 'Indexing', x: 380, y: 400 },
          { id: 't2', kind: 'TOPIC', title: 'Replication', x: 380, y: 180 },
        ],
        edges: [
          { id: 'e1', source: 'p1', target: 't1', label: '' },
          { id: 'e2', source: 'p2-new', target: 't2', label: '' },
        ],
      });
    expect(updRes.status).toBe(200);
    const updated = updRes.body.data;
    expect(updated.sections).toHaveLength(3);
    expect(updated.graphData.sectionNodeMap.p1).toBe(origP1SecId);
    expect(updated.graphData.sectionNodeMap['p2-new']).toBe(origP2SecId);
    expect(updated.graphData.sectionNodeMap['p-new']).not.toBe(origP1SecId);

    const savedRes1 = await mockPrisma.resource.findUnique({ where: { id: secRes1.id } });
    const savedRes2 = await mockPrisma.resource.findUnique({ where: { id: secRes2.id } });
    expect(savedRes1?.sectionId).toBe(origP1SecId);
    expect(savedRes2?.sectionId).toBe(origP2SecId);

    const keptT1 = updated.sections
      .flatMap((s: { topics: Array<{ id: string; status: string; isBookmarked: boolean }> }) => s.topics)
      .find((t: { id: string }) => t.id === origT1Id);
    expect(keptT1.status).toBe('COMPLETED');
    expect(keptT1.isBookmarked).toBe(true);
  });

  it('enforces destination resource quota atomically when cloning and allows admins to bypass', async () => {
    const { env: envObj } = await import('../src/config/env.js');
    const prevLimit = envObj.maxResourcesPerUser;
    envObj.maxResourcesPerUser = 5;

    try {
      const author = await registerUser('ResQuotaAuthor');
      const user = await registerUser('ResQuotaDest');
      const admin = await registerUser('ResQuotaAdmin');
      const adminMe = await request(app).get('/api/v1/auth/me').set('Cookie', admin.cookies);
      await mockPrisma.user.update({
        where: { id: adminMe.body.data.user.id },
        data: { role: 'ADMIN' },
      });

      const pubRes = await request(app)
        .post('/api/v1/roadmaps')
        .set('Cookie', author.cookies)
        .set('X-CSRF-Token', author.csrf)
        .send({ title: 'Resource Heavy Path', category: 'CS', visibility: 'PUBLIC' });
      const pubRmId = pubRes.body.data.id as string;
      for (let i = 1; i <= 3; i++) {
        await request(app)
          .post('/api/v1/resources')
          .set('Cookie', author.cookies)
          .set('X-CSRF-Token', author.csrf)
          .send({ title: `Src Res ${i}`, roadmapId: pubRmId, type: 'ARTICLE' });
      }

      // Destination user fills 3 of 5 resource slots -> cloning 3 more (total 6 > 5) must fail cleanly
      for (let i = 1; i <= 3; i++) {
        await request(app)
          .post('/api/v1/resources')
          .set('Cookie', user.cookies)
          .set('X-CSRF-Token', user.csrf)
          .send({ title: `Existing Res ${i}`, type: 'ARTICLE' });
      }

      const failClone = await request(app)
        .post(`/api/v1/roadmaps/${pubRmId}/clone`)
        .set('Cookie', user.cookies)
        .set('X-CSRF-Token', user.csrf);
      expect(failClone.status).toBe(400);
      expect(failClone.body.error.code).toBe('RESOURCE_LIMIT_REACHED');
      expect(failClone.body.error.message).toMatch(/requires 3 resource slots.*2 of 5 remaining/i);

      // Verify zero partial roadmap or resources were created
      const userRoadmaps = await request(app).get('/api/v1/roadmaps').set('Cookie', user.cookies);
      expect(userRoadmaps.body.data.items).toHaveLength(0);
      const userResources = await request(app).get('/api/v1/resources').set('Cookie', user.cookies);
      expect(userResources.body.data).toHaveLength(3);

      // Deleting 1 resource leaves 3 slots available -> clone succeeds with exact fit (2 + 3 = 5)
      await request(app)
        .delete(`/api/v1/resources/${userResources.body.data[0].id}`)
        .set('Cookie', user.cookies)
        .set('X-CSRF-Token', user.csrf);
      const okClone = await request(app)
        .post(`/api/v1/roadmaps/${pubRmId}/clone`)
        .set('Cookie', user.cookies)
        .set('X-CSRF-Token', user.csrf);
      expect(okClone.status).toBe(201);
      const afterResources = await request(app).get('/api/v1/resources').set('Cookie', user.cookies);
      expect(afterResources.body.data).toHaveLength(5);

      // Cloning a 0-resource roadmap still succeeds when user is already at 5/5 resources
      const emptyRm = await request(app)
        .post('/api/v1/roadmaps')
        .set('Cookie', author.cookies)
        .set('X-CSRF-Token', author.csrf)
        .send({ title: 'Zero Resource Path', category: 'CS', visibility: 'PUBLIC' });
      const zeroResClone = await request(app)
        .post(`/api/v1/roadmaps/${emptyRm.body.data.id}/clone`)
        .set('Cookie', user.cookies)
        .set('X-CSRF-Token', user.csrf);
      expect(zeroResClone.status).toBe(201);

      // Admin bypasses resource quota limits
      for (let i = 1; i <= 5; i++) {
        await request(app)
          .post('/api/v1/resources')
          .set('Cookie', admin.cookies)
          .set('X-CSRF-Token', admin.csrf)
          .send({ title: `Admin Res ${i}`, type: 'ARTICLE' });
      }
      const adminClone = await request(app)
        .post(`/api/v1/roadmaps/${pubRmId}/clone`)
        .set('Cookie', admin.cookies)
        .set('X-CSRF-Token', admin.csrf);
      expect(adminClone.status).toBe(201);
    } finally {
      envObj.maxResourcesPerUser = prevLimit;
    }
  });

  it('rejects duplicate node IDs, duplicate edge IDs, invalid endpoints, and self-links in graph API and service', async () => {
    const user = await registerUser('GraphValidateUser');
    const validBase = {
      title: 'Valid Graph Base',
      category: 'CS',
      nodes: [
        { id: 'n1', kind: 'TOPIC', title: 'One', x: 50, y: 50 },
        { id: 'n2', kind: 'TOPIC', title: 'Two', x: 250, y: 50 },
      ],
      edges: [{ id: 'e1', source: 'n1', target: 'n2', label: '' }],
    };

    const badCases = [
      {
        name: 'duplicate node ID',
        nodes: [validBase.nodes[0], { ...validBase.nodes[1], id: 'n1' }],
        edges: [],
        pattern: /Duplicate node ID "n1"/i,
      },
      {
        name: 'duplicate edge ID',
        nodes: validBase.nodes,
        edges: [
          { id: 'e1', source: 'n1', target: 'n2', label: '' },
          { id: 'e1', source: 'n2', target: 'n1', label: '' },
        ],
        pattern: /Duplicate edge ID "e1"/i,
      },
      {
        name: 'missing edge source',
        nodes: validBase.nodes,
        edges: [{ id: 'e-bad', source: 'ghost', target: 'n2', label: '' }],
        pattern: /missing source node "ghost"/i,
      },
      {
        name: 'missing edge target',
        nodes: validBase.nodes,
        edges: [{ id: 'e-bad', source: 'n1', target: 'missing', label: '' }],
        pattern: /missing target node "missing"/i,
      },
      {
        name: 'self-link',
        nodes: validBase.nodes,
        edges: [{ id: 'e-self', source: 'n1', target: 'n1', label: '' }],
        pattern: /cannot connect node "n1" to itself/i,
      },
    ];

    for (const tc of badCases) {
      const res = await request(app)
        .post('/api/v1/roadmaps/from-graph')
        .set('Cookie', user.cookies)
        .set('X-CSRF-Token', user.csrf)
        .send({ title: 'Bad Graph', category: 'CS', nodes: tc.nodes, edges: tc.edges });
      expect(res.status, tc.name).toBe(400);
      expect(res.body.error.code, tc.name).toBe('VALIDATION_ERROR');
      expect(res.body.error.message, tc.name).toMatch(tc.pattern);
    }

    const created = await request(app)
      .post('/api/v1/roadmaps/from-graph')
      .set('Cookie', user.cookies)
      .set('X-CSRF-Token', user.csrf)
      .send(validBase);
    expect(created.status).toBe(201);

    for (const tc of badCases) {
      const res = await request(app)
        .put(`/api/v1/roadmaps/${created.body.data.id}/graph`)
        .set('Cookie', user.cookies)
        .set('X-CSRF-Token', user.csrf)
        .send({ nodes: tc.nodes, edges: tc.edges });
      expect(res.status, `update ${tc.name}`).toBe(400);
      expect(res.body.error.code, `update ${tc.name}`).toBe('VALIDATION_ERROR');
      expect(res.body.error.message, `update ${tc.name}`).toMatch(tc.pattern);
    }

    // Direct service validation defense-in-depth
    const { assertValidGraphData } = await import('../src/services/roadmap.service.js');
    expect(() =>
      assertValidGraphData(
        [{ id: 'n1', kind: 'TOPIC', title: 'One', description: '', difficulty: 'BEGINNER', priority: 'MEDIUM', estimatedMinutes: 60, x: 0, y: 0 }],
        [{ id: 'e-self', source: 'n1', target: 'n1', label: '' }],
      ),
    ).toThrowError(/cannot connect node "n1" to itself/i);
  });

  it('rejects reserved object keys (__proto__, constructor, prototype) as graph node or edge IDs', async () => {
    const user = await registerUser('ReservedKeyGraphUser');
    const reservedKeys = ['__proto__', 'constructor', 'prototype'];

    for (const key of reservedKeys) {
      const nodeRes = await request(app)
        .post('/api/v1/roadmaps/from-graph')
        .set('Cookie', user.cookies)
        .set('X-CSRF-Token', user.csrf)
        .send({
          title: 'Reserved Node Test',
          category: 'CS',
          nodes: [{ id: key, kind: 'TOPIC', title: 'Bad', x: 10, y: 10 }],
          edges: [],
        });
      expect(nodeRes.status, `node id ${key}`).toBe(400);
      expect(nodeRes.body.error.code, `node id ${key}`).toBe('VALIDATION_ERROR');

      const edgeRes = await request(app)
        .post('/api/v1/roadmaps/from-graph')
        .set('Cookie', user.cookies)
        .set('X-CSRF-Token', user.csrf)
        .send({
          title: 'Reserved Edge Test',
          category: 'CS',
          nodes: [
            { id: 'n1', kind: 'TOPIC', title: 'One', x: 10, y: 10 },
            { id: 'n2', kind: 'TOPIC', title: 'Two', x: 200, y: 10 },
          ],
          edges: [{ id: key, source: 'n1', target: 'n2', label: '' }],
        });
      expect(edgeRes.status, `edge id ${key}`).toBe(400);
      expect(edgeRes.body.error.code, `edge id ${key}`).toBe('VALIDATION_ERROR');
    }

    const { assertValidGraphData } = await import('../src/services/roadmap.service.js');
    for (const key of reservedKeys) {
      expect(() =>
        assertValidGraphData(
          [{ id: key, kind: 'TOPIC', title: 'Bad', description: '', difficulty: 'BEGINNER', priority: 'MEDIUM', estimatedMinutes: 60, x: 0, y: 0 }],
          [],
        ),
      ).toThrowError(/reserved/i);
    }

    // Valid graph with non-reserved IDs continues working cleanly
    const okRes = await request(app)
      .post('/api/v1/roadmaps/from-graph')
      .set('Cookie', user.cookies)
      .set('X-CSRF-Token', user.csrf)
      .send({
        title: 'Safe Graph Roadmap',
        category: 'CS',
        nodes: [
          { id: 'phase-safe-1', kind: 'PHASE', title: 'Core', x: 10, y: 10 },
          { id: 'topic-safe-1', kind: 'TOPIC', title: 'Basics', x: 300, y: 10 },
        ],
        edges: [{ id: 'edge-safe-1', source: 'phase-safe-1', target: 'topic-safe-1', label: '' }],
      });
    expect(okRes.status).toBe(201);
    expect(okRes.body.data.graphData.topicNodeMap['topic-safe-1']).toBeTruthy();
    expect(okRes.body.data.graphData.sectionNodeMap['phase-safe-1']).toBeTruthy();
  });

  it('enforces resource quota and submission settings when creating a roadmap with a URL, preserving admin exemption', async () => {
    const { env: envObj } = await import('../src/config/env.js');
    const prevLimit = envObj.maxResourcesPerUser;
    envObj.maxResourcesPerUser = 1;
    try {
      const user = await registerUser('RoadmapUrlQuotaUser');

      // Exhaust resource quota first
      const firstRes = await request(app)
        .post('/api/v1/resources')
        .set('Cookie', user.cookies)
        .set('X-CSRF-Token', user.csrf)
        .send({ title: 'Existing Res', url: 'https://example.com/1', type: 'ARTICLE' });
      expect(firstRes.status).toBe(201);

      // Creating a roadmap with URL must fail without creating a partial roadmap
      const blocked = await request(app)
        .post('/api/v1/roadmaps')
        .set('Cookie', user.cookies)
        .set('X-CSRF-Token', user.csrf)
        .send({ title: 'Quota Blocked Roadmap', category: 'CS', url: 'https://example.com/2' });
      expect(blocked.status).toBe(400);
      expect(blocked.body.error.code).toBe('RESOURCE_LIMIT_REACHED');

      const userList = await request(app).get('/api/v1/roadmaps').set('Cookie', user.cookies);
      expect(userList.body.data.items).toHaveLength(0);

      // Creating a roadmap WITHOUT a URL still succeeds
      const noUrlOk = await request(app)
        .post('/api/v1/roadmaps')
        .set('Cookie', user.cookies)
        .set('X-CSRF-Token', user.csrf)
        .send({ title: 'No URL Roadmap', category: 'CS' });
      expect(noUrlOk.status).toBe(201);

      // Admin user stays exempt from resource quota when creating a roadmap with URL
      const adminReg = await request(app).post('/api/v1/auth/register').send({
        username: 'RoadmapUrlAdmin',
        password: 'StrongPass123!',
        confirmPassword: 'StrongPass123!',
        consentAccepted: true,
        isAdultConfirmed: true,
      });
      const adminId = adminReg.body.data.user.id as string;
      const adminCookies = adminReg.headers['set-cookie'] as unknown as string[];
      const adminCsrf = adminReg.body.data.csrfToken as string;
      await mockPrisma.user.update({ where: { id: adminId }, data: { role: 'ADMIN' } });

      const adminRes1 = await request(app)
        .post('/api/v1/resources')
        .set('Cookie', adminCookies)
        .set('X-CSRF-Token', adminCsrf)
        .send({ title: 'Admin Existing', url: 'https://example.com/a1', type: 'ARTICLE' });
      expect(adminRes1.status).toBe(201);

      const adminRm = await request(app)
        .post('/api/v1/roadmaps')
        .set('Cookie', adminCookies)
        .set('X-CSRF-Token', adminCsrf)
        .send({ title: 'Admin URL Roadmap', category: 'CS', url: 'https://example.com/a2' });
      expect(adminRm.status).toBe(201);

      // When resource submissions are disabled, creating a roadmap with URL is rejected
      const freshUser = await registerUser('UrlDisabledUser');
      const { updatePlatformSettings } = await import('../src/services/admin/settings.service.js');
      await updatePlatformSettings({ allowResourceSubmissions: false }, adminId);

      const disabledRes = await request(app)
        .post('/api/v1/roadmaps')
        .set('Cookie', freshUser.cookies)
        .set('X-CSRF-Token', freshUser.csrf)
        .send({ title: 'Disabled Res Roadmap', category: 'CS', url: 'https://example.com/disabled' });
      expect(disabledRes.status).toBe(403);
      expect(disabledRes.body.error.code).toBe('RESOURCE_SUBMISSIONS_DISABLED');

      const disabledList = await request(app).get('/api/v1/roadmaps').set('Cookie', freshUser.cookies);
      expect(disabledList.body.data.items).toHaveLength(0);

      // Re-enable for cleanliness
      await updatePlatformSettings({ allowResourceSubmissions: true }, adminId);
    } finally {
      envObj.maxResourcesPerUser = prevLimit;
    }
  });

  it('increments topic revisionCount atomically under concurrent requests', async () => {
    const user = await registerUser('RevisionRaceUser');
    const rm = await request(app)
      .post('/api/v1/roadmaps')
      .set('Cookie', user.cookies)
      .set('X-CSRF-Token', user.csrf)
      .send({ title: 'Revision Roadmap', category: 'CS' });
    const sec = await request(app)
      .post(`/api/v1/roadmaps/${rm.body.data.id}/sections`)
      .set('Cookie', user.cookies)
      .set('X-CSRF-Token', user.csrf)
      .send({ title: 'Phase 1' });
    const topic = await request(app)
      .post(`/api/v1/sections/${sec.body.data.id}/topics`)
      .set('Cookie', user.cookies)
      .set('X-CSRF-Token', user.csrf)
      .send({ title: 'Concurrency' });

    const topicId = topic.body.data.id as string;
    const calls = await Promise.all(
      Array.from({ length: 5 }, () =>
        request(app)
          .post(`/api/v1/topics/${topicId}/revision`)
          .set('Cookie', user.cookies)
          .set('X-CSRF-Token', user.csrf),
      ),
    );
    expect(calls.every((r) => r.status === 200)).toBe(true);

    const detail = await request(app)
      .get(`/api/v1/roadmaps/${rm.body.data.id}`)
      .set('Cookie', user.cookies);
    const reloadedTopic = detail.body.data.sections[0].topics[0];
    expect(reloadedTopic.revisionCount).toBe(5);
    expect(reloadedTopic.lastReviewedAt).toBeTruthy();
  });
});
