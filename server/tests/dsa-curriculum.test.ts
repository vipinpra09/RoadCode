import crypto from 'node:crypto';
import request from 'supertest';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { CS_PUBLIC_ROADMAPS } from '../prisma/cs-roadmaps-data.js';
import { CURATED_ROADMAP_OVERRIDES } from '../prisma/curated-overrides.js';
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

async function seedDsaIntoMockPrisma() {
  const dsa = CS_PUBLIC_ROADMAPS.find(
    (rm) => rm.title === 'Data Structures & Algorithms — Complete Mastery Roadmap',
  )!;
  const curator = await mockPrisma.user.create({
    data: {
      username: 'roadcode_curated',
      usernameLower: 'roadcode_curated',
      passwordHash: 'hash',
    },
  });
  const roadmap = await mockPrisma.roadmap.create({
    data: {
      userId: curator.id,
      title: dsa.title,
      description: dsa.description,
      category: dsa.category,
      difficulty: dsa.difficulty,
      targetDurationDays: dsa.targetDurationDays,
      dailyStudyMinutes: dsa.dailyStudyMinutes,
      visibility: 'PUBLIC',
      status: 'ACTIVE',
    },
  });

  for (let sIdx = 0; sIdx < dsa.sections.length; sIdx++) {
    const sec = dsa.sections[sIdx];
    const secRow = await mockPrisma.section.create({
      data: {
        roadmapId: roadmap.id,
        title: sec.title,
        description: sec.description,
        phaseLabel: sec.phaseLabel,
        orderIndex: sIdx,
      },
    });
    for (let tIdx = 0; tIdx < sec.topics.length; tIdx++) {
      const top = sec.topics[tIdx];
      const topRow = await mockPrisma.topic.create({
        data: {
          sectionId: secRow.id,
          roadmapId: roadmap.id,
          userId: curator.id,
          title: top.title,
          description: top.description,
          learningObjectives: top.learningObjectives,
          subtopics: top.subtopics.map((st, idx) => ({
            id: `dsa-${sIdx}-${tIdx}-${idx}-${crypto.randomBytes(2).toString('hex')}`,
            title: st,
            completed: false,
          })),
          prerequisites: top.prerequisites,
          difficulty: top.difficulty,
          priority: top.priority,
          estimatedMinutes: top.estimatedMinutes,
          status: 'NOT_STARTED',
          orderIndex: tIdx,
        },
      });
      for (const res of top.resources ?? []) {
        await mockPrisma.resource.create({
          data: {
            userId: curator.id,
            roadmapId: roadmap.id,
            topicId: topRow.id,
            title: res.title,
            url: res.url,
            description: res.description,
            type: res.type,
            visibility: 'PUBLIC',
            verified: true,
          },
        });
      }
    }
  }

  return { roadmap, dsa };
}

describe('DSA Complete Mastery Roadmap — Data Integrity & API', () => {
  it('reconciles overrides and defines all 12 phases with valid metadata, prerequisites, and resources', () => {
    const dsa = CS_PUBLIC_ROADMAPS.find(
      (rm) => rm.title === 'Data Structures & Algorithms — Complete Mastery Roadmap',
    );
    expect(dsa).toBeDefined();
    expect(dsa!.category).toBe('Algorithms & Theory');
    expect(dsa!.difficulty).toBe('BEGINNER');
    expect(dsa!.targetDurationDays).toBe(240);
    expect(dsa!.dailyStudyMinutes).toBe(90);
    expect(dsa!.legacyTitles).toContain('Data Structures & Algorithms Mastery');
    expect(dsa!.syncExisting).toBe(true);
    expect(dsa!.title.length).toBeLessThanOrEqual(140);

    // Ensure stale override is removed so it cannot shadow the new 12-phase curriculum
    expect(CURATED_ROADMAP_OVERRIDES['Data Structures & Algorithms Mastery']).toBeUndefined();
    expect(
      CURATED_ROADMAP_OVERRIDES['Data Structures & Algorithms — Complete Mastery Roadmap'],
    ).toBeUndefined();

    // Verify all 12 phases in exact order
    expect(dsa!.sections).toHaveLength(12);
    dsa!.sections.forEach((sec, idx) => {
      expect(sec.phaseLabel).toBe(`Phase ${idx + 1}`);
      expect(sec.phaseLabel.length).toBeLessThanOrEqual(60);
      expect(sec.title.length).toBeGreaterThan(0);
      expect(sec.title.length).toBeLessThanOrEqual(140);
      expect(sec.topics.length).toBeGreaterThan(0);
    });

    // Verify topic integrity, unique titles, valid earlier prerequisites, and valid URLs
    const seenTopicTitles = new Set<string>();
    let totalTopics = 0;
    let totalResources = 0;

    for (const sec of dsa!.sections) {
      for (const top of sec.topics) {
        totalTopics += 1;
        expect(seenTopicTitles.has(top.title)).toBe(false);
        expect(top.title.length).toBeLessThanOrEqual(180);
        expect(top.description.trim().length).toBeGreaterThan(30);
        expect(top.estimatedMinutes).toBeGreaterThan(0);
        expect(top.learningObjectives.length).toBeGreaterThan(0);
        expect(top.subtopics.length).toBeGreaterThan(0);

        // No duplicate subtopics within a topic
        const subSet = new Set(top.subtopics.map((s) => s.toLowerCase()));
        expect(subSet.size).toBe(top.subtopics.length);

        // Every prerequisite must reference an earlier topic title
        for (const pre of top.prerequisites) {
          expect(seenTopicTitles.has(pre)).toBe(true);
        }

        // Every resource must have a valid https URL
        for (const res of top.resources ?? []) {
          totalResources += 1;
          expect(res.title.length).toBeLessThanOrEqual(200);
          expect(res.url.length).toBeLessThanOrEqual(1000);
          expect(() => new URL(res.url)).not.toThrow();
          expect(res.url.startsWith('https://')).toBe(true);
        }

        seenTopicTitles.add(top.title);
      }
    }

    expect(totalTopics).toBe(58);
    expect(totalResources).toBeGreaterThan(100);
  });

  it('exposes public catalog, supports all required search keywords, previews without auth, and clones safely', async () => {
    const { roadmap } = await seedDsaIntoMockPrisma();

    // Unauthenticated public catalog search across all 5 required keywords
    for (const term of ['Data Structures', 'Algorithms', 'DSA', 'LeetCode', 'Coding Interview']) {
      const res = await request(app).get(
        `/api/v1/roadmaps/public?search=${encodeURIComponent(term)}`,
      );
      expect(res.status).toBe(200);
      const found = res.body.data.items.find((i: { id: string }) => i.id === roadmap.id);
      expect(found).toBeDefined();
      expect(found.category).toBe('Algorithms & Theory');
      expect(found.sectionCount).toBe(12);
      expect(found.progress.totalTopics).toBe(58);
    }

    // Unauthenticated public detail preview
    const detailRes = await request(app).get(`/api/v1/roadmaps/public/${roadmap.id}`);
    expect(detailRes.status).toBe(200);
    expect(detailRes.body.data.sections).toHaveLength(12);
    expect(detailRes.body.data.progress.totalTopics).toBe(58);

    // Regular USER under default MAX_RESOURCES_PER_USER=5 is rejected cleanly without partial clones
    const reg = await request(app).post('/api/v1/auth/register').send({
      username: 'DsaLearner',
      password: 'StrongPass123!',
      confirmPassword: 'StrongPass123!',
      consentAccepted: true,
      isAdultConfirmed: true,
    });
    const cookies = reg.headers['set-cookie'] as unknown as string[];
    const csrf = reg.body.data.csrfToken as string;
    const learnerId = reg.body.data.user.id as string;

    const blockedClone = await request(app)
      .post(`/api/v1/roadmaps/${roadmap.id}/clone`)
      .set('Cookie', cookies)
      .set('X-CSRF-Token', csrf);
    expect(blockedClone.status).toBe(400);
    expect(blockedClone.body.error.code).toBe('RESOURCE_LIMIT_REACHED');
    expect(await mockPrisma.roadmap.count({ where: { userId: learnerId } })).toBe(0);
    expect(await mockPrisma.resource.count({ where: { userId: learnerId } })).toBe(0);

    // Regular USER can clone when MAX_RESOURCES_PER_USER accommodates the bundled resources
    const { env: envObj } = await import('../src/config/env.js');
    const prevLimit = envObj.maxResourcesPerUser;
    const sourceResourceCount = await mockPrisma.resource.count({
      where: { roadmapId: roadmap.id },
    });
    envObj.maxResourcesPerUser = sourceResourceCount;
    try {
      const cloneRes = await request(app)
        .post(`/api/v1/roadmaps/${roadmap.id}/clone`)
        .set('Cookie', cookies)
        .set('X-CSRF-Token', csrf);

      expect(cloneRes.status).toBe(201);
      expect(cloneRes.body.data.visibility).toBe('PRIVATE');
      expect(cloneRes.body.data.sections).toHaveLength(12);
      expect(cloneRes.body.data.progress.totalTopics).toBe(58);
      expect(await mockPrisma.resource.count({ where: { userId: learnerId } })).toBe(
        sourceResourceCount,
      );
    } finally {
      envObj.maxResourcesPerUser = prevLimit;
    }

    // ADMIN bypasses MAX_RESOURCES_PER_USER when cloning the curated roadmap
    const adminReg = await request(app).post('/api/v1/auth/register').send({
      username: 'DsaAdmin',
      password: 'StrongPass123!',
      confirmPassword: 'StrongPass123!',
      consentAccepted: true,
      isAdultConfirmed: true,
    });
    const adminCookies = adminReg.headers['set-cookie'] as unknown as string[];
    const adminCsrf = adminReg.body.data.csrfToken as string;
    const adminId = adminReg.body.data.user.id as string;
    await mockPrisma.user.update({ where: { id: adminId }, data: { role: 'ADMIN' } });

    const adminCloneRes = await request(app)
      .post(`/api/v1/roadmaps/${roadmap.id}/clone`)
      .set('Cookie', adminCookies)
      .set('X-CSRF-Token', adminCsrf);
    expect(adminCloneRes.status).toBe(201);
    expect(adminCloneRes.body.data.visibility).toBe('PRIVATE');
    expect(adminCloneRes.body.data.sections).toHaveLength(12);
    expect(adminCloneRes.body.data.progress.totalTopics).toBe(58);
    expect(await mockPrisma.resource.count({ where: { userId: adminId } })).toBe(
      sourceResourceCount,
    );

    // Source roadmap remains PUBLIC and unchanged
    const sourceAfter = await request(app).get(`/api/v1/roadmaps/public/${roadmap.id}`);
    expect(sourceAfter.status).toBe(200);
    expect(sourceAfter.body.data.visibility).toBe('PUBLIC');
    expect(sourceAfter.body.data.progress.totalTopics).toBe(58);
  });
});
