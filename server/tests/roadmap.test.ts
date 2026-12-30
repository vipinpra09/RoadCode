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
});
