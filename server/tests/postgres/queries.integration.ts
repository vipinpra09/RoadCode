import { randomUUID } from 'node:crypto';
import { neonConfig } from '@neondatabase/serverless';
import pg from 'pg';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { createApp } from '../../src/app.js';
import { createPrismaClient, prisma } from '../../src/db/prisma.js';
import { env } from '../../src/config/env.js';
import { deleteRoadmap } from '../../src/services/roadmap.service.js';
import { uploadRoadmapAttachment } from '../../src/services/roadmapAttachment.service.js';
import * as uploadthing from '../../src/services/uploadthing.service.js';
import { getAdminAiMonitor } from '../../src/services/admin/ai-monitor.service.js';
import { getAdminPlatformAnalytics } from '../../src/services/admin/analytics.service.js';
import { getAdminDashboardOverview } from '../../src/services/admin/dashboard.service.js';
import { listAdminRoadmaps } from '../../src/services/admin/roadmaps.service.js';
import {
  getAnalyticsActivity,
  getAnalyticsOverview,
  getAnalyticsRoadmaps,
} from '../../src/services/analytics.service.js';
import { getXpLeaderboard } from '../../src/services/leaderboard.service.js';
import { getRoadmapCommunitySummaries } from '../../src/services/roadmapCommunity.service.js';
import { hashSessionToken } from '../../src/utils/crypto.js';
import { createStudySession, updateStudyPlan } from '../../src/services/study.service.js';
import { syncRoadmapFromUpstream } from '../../src/services/roadmapCommunity.service.js';
import { createStudySessionSchema } from '@roadcode/shared';

const dbUrl = new URL(process.env.DATABASE_URL ?? 'invalid:');
if (
  !['127.0.0.1', '[::1]'].includes(dbUrl.hostname) ||
  !/^\/roadcode_integration_[a-f0-9]{16}$/.test(dbUrl.pathname)
) {
  throw new Error('Run these tests with npm run test:postgres');
}

const ownerId = randomUUID();
const viewerId = randomUUID();
const suspendedId = randomUUID();
const roadmapId = randomUUID();
const secondRoadmapId = randomUUID();
const draftId = randomUUID();
const rejectedId = randomUUID();
const noteId = randomUUID();
const packId = randomUUID();
const resourceId = randomUUID();
const topicId = randomUUID();
const ownerSession = 'roadcode_session=integration-owner';
const viewerSession = 'roadcode_session=integration-viewer';
const needle = 'SQL match %_';
const query = { search: needle };
const now = new Date();

const publicRoadmaps = '/api/v1/roadmaps/public';
const publicNotes = '/api/v1/notes/public';
const publicResources = '/api/v1/resources/public';
const publicPacks = '/api/v1/company-packs/public';
const app = request(createApp());

beforeAll(async () => {
  await prisma.user.createMany({
    data: [
      { id: ownerId, username: 'sql_owner', usernameLower: 'sql_owner' },
      { id: viewerId, username: 'sql_viewer', usernameLower: 'sql_viewer' },
      {
        id: suspendedId,
        username: 'sql_suspended',
        usernameLower: 'sql_suspended',
        status: 'SUSPENDED',
      },
    ],
  });
  await prisma.session.createMany({
    data: [
      {
        userId: ownerId,
        tokenHash: hashSessionToken('integration-owner'),
        csrfToken: 'csrf-owner',
        expiresAt: new Date(Date.now() + 3600000),
      },
      {
        userId: viewerId,
        tokenHash: hashSessionToken('integration-viewer'),
        csrfToken: 'csrf-viewer',
        expiresAt: new Date(Date.now() + 3600000),
      },
    ],
  });
  await prisma.roadmap.createMany({
    data: [
      {
        id: roadmapId,
        userId: ownerId,
        title: `${needle} first`,
        category: 'SQL',
        visibility: 'PUBLIC',
        isFeatured: true,
      },
      {
        id: secondRoadmapId,
        userId: viewerId,
        title: `${needle} second`,
        category: 'SQL',
        visibility: 'PUBLIC',
        clonedFromId: roadmapId,
      },
      { id: draftId, userId: ownerId, title: `${needle} private`, category: 'SQL' },
      {
        id: rejectedId,
        userId: ownerId,
        title: `${needle} rejected`,
        category: 'SQL',
        visibility: 'PUBLIC',
        moderationStatus: 'REJECTED',
      },
      {
        userId: ownerId,
        title: 'SQL match xy wildcard decoy',
        category: 'SQL',
        visibility: 'PUBLIC',
      },
    ],
  });
  const section = await prisma.section.create({ data: { roadmapId, title: 'Section 1' } });
  await prisma.topic.createMany({
    data: [
      {
        id: topicId,
        roadmapId,
        sectionId: section.id,
        userId: ownerId,
        title: 'Finished',
        notes: 'private notes',
        status: 'COMPLETED',
        completedAt: now,
        actualMinutes: 25,
      },
      {
        roadmapId,
        sectionId: section.id,
        userId: ownerId,
        title: 'In progress',
        status: 'IN_PROGRESS',
        orderIndex: 1,
      },
    ],
  });
  await prisma.roadmapReaction.create({
    data: { roadmapId, userId: viewerId, liked: true, bookmarked: true },
  });
  await prisma.roadmapFeedback.create({
    data: { roadmapId, userId: viewerId, hoursSpent: 3, perceivedDifficulty: 'ADVANCED' },
  });
  await prisma.resource.createMany({
    data: [
      {
        id: resourceId,
        userId: ownerId,
        roadmapId,
        topicId,
        title: `${needle} reference`,
        visibility: 'PUBLIC',
        notes: 'private resource notes',
        type: 'ARTICLE',
      },
      { userId: ownerId, roadmapId, title: `${needle} hidden reference`, visibility: 'PRIVATE' },
      {
        userId: ownerId,
        roadmapId,
        title: `${needle} rejected reference`,
        visibility: 'PUBLIC',
        moderationStatus: 'REJECTED',
      },
    ],
  });
  const file = {
    fileName: 'fixture.pdf',
    fileUrl: 'https://example.invalid/fixture.pdf',
    sizeBytes: 500,
    mimeType: 'application/pdf',
    userId: ownerId,
  };
  await prisma.note.createMany({
    data: [
      {
        ...file,
        id: noteId,
        title: `${needle} notes`,
        category: 'SQL fixtures',
        fileKey: 'note-public',
      },
      {
        ...file,
        title: `${needle} private notes`,
        category: 'SQL fixtures',
        visibility: 'PRIVATE',
        fileKey: 'note-private',
      },
    ],
  });
  await prisma.companyPack.createMany({
    data: [
      {
        ...file,
        id: packId,
        title: `${needle} pack`,
        company: 'SQL Corp',
        companySlug: 'sql-corp',
        fileKey: 'pack-public',
      },
      {
        ...file,
        title: `${needle} private pack`,
        company: 'SQL Corp',
        companySlug: 'sql-corp',
        visibility: 'PRIVATE',
        fileKey: 'pack-private',
      },
    ],
  });
  await prisma.studySession.createMany({
    data: [
      {
        userId: ownerId,
        roadmapId,
        topicId,
        startedAt: now,
        completed: true,
        durationMinutes: 45,
        creditedMinutes: 30,
      },
      {
        userId: ownerId,
        roadmapId,
        startedAt: now,
        completed: false,
        durationMinutes: 120,
        creditedMinutes: 120,
      },
      {
        userId: suspendedId,
        startedAt: now,
        completed: true,
        durationMinutes: 500,
        creditedMinutes: 500,
      },
    ],
  });
  const { id: quizId } = await prisma.quiz.create({ data: { userId: ownerId, title: 'SQL quiz' } });
  await prisma.quizAttempt.createMany({
    data: [
      {
        quizId,
        userId: ownerId,
        score: 2,
        totalQuestions: 4,
        percentage: 50,
        completedAt: new Date(now.getTime() - 1000),
      },
      { quizId, userId: ownerId, score: 4, totalQuestions: 4, percentage: 100, completedAt: now },
    ],
  });
  await prisma.aIUsageLog.createMany({
    data: [
      {
        feature: 'sql-test',
        model: 'fixture-model',
        success: true,
        latencyMs: 10,
        promptTokens: 50,
        completionTokens: 25,
      },
      { feature: 'sql-test', model: 'fixture-model', success: false, latencyMs: 21 },
      {
        feature: 'historical',
        model: 'fixture-model',
        success: true,
        createdAt: new Date('2020-01-01'),
      },
    ],
  });
});

afterAll(async () => {
  await prisma.$disconnect();
});

describe('Parameterized queries against migrated PostgreSQL', () => {
  it('returns healthy readiness through native Prisma and the Hyperdrive driver', async () => {
    await app.get('/health/ready').expect(200).expect('Cache-Control', 'private, no-store');
    vi.stubGlobal('WebSocketPair', class {});
    const client = createPrismaClient('http', dbUrl.href);
    vi.unstubAllGlobals();
    try {
      expect(await client.$queryRaw`SELECT 1 AS ready`).toEqual([{ ready: 1 }]);
    } finally {
      await client.$disconnect();
    }
  });

  it('runs parameterized reads through the Neon HTTP fallback when Hyperdrive is absent', async () => {
    const database = new pg.Client({ connectionString: dbUrl.href });
    await database.connect();
    const originalFetch = neonConfig.fetchFunction;
    // Model Neon's HTTP wire format locally. PostgreSQL executes the exact SQL and parameters.
    const fetchSql = vi.fn(async (_url: string, options?: RequestInit) => {
      const { query, params } = JSON.parse(String(options?.body)) as {
        query: string;
        params: unknown[];
      };
      const result = await database.query({
        text: query,
        values: params,
        rowMode: 'array',
        types: { getTypeParser: () => (value: string) => value },
      });
      return Response.json({ rows: result.rows, fields: result.fields, rowCount: result.rowCount });
    });
    neonConfig.fetchFunction = fetchSql as typeof neonConfig.fetchFunction;
    vi.stubGlobal('WebSocketPair', class {});
    const client = createPrismaClient('http');
    vi.unstubAllGlobals();
    try {
      expect(
        await client.$queryRaw`SELECT "username" FROM "User" WHERE "id" = ${ownerId}::uuid`,
      ).toEqual([{ username: 'sql_owner' }]);
      expect(fetchSql).toHaveBeenCalledTimes(1);
    } finally {
      neonConfig.fetchFunction = originalFetch;
      await client.$disconnect();
      await database.end();
    }
  });

  it('searches literal wildcard text, keeps counts on empty pages, and masks public progress', async () => {
    const first = await app
      .get(publicRoadmaps)
      .query({ ...query, limit: 1 })
      .expect(200);
    expect(first.body.data.pagination).toEqual({ page: 1, limit: 1, total: 2, totalPages: 2 });
    expect(first.body.data.items[0]).toMatchObject({
      id: roadmapId,
      progress: { totalTopics: 2, completedTopics: 0, totalActualMinutes: 0 },
      community: { likeCount: 1, cloneCount: 1, avgHoursSpent: 3, userLiked: false },
    });
    const next = await app
      .get(publicRoadmaps)
      .query({ ...query, limit: 1, page: 2 })
      .expect(200);
    expect(next.body.data.items[0].id).toBe(secondRoadmapId);
    const beyond = await app
      .get(publicRoadmaps)
      .query({ ...query, limit: 1, page: 3 })
      .expect(200);
    expect(beyond.body.data).toMatchObject({ items: [], pagination: { page: 3, total: 2 } });
    const empty = await app.get(publicRoadmaps).query({ search: 'never-matches' }).expect(200);
    expect(empty.body.data).toMatchObject({ items: [], pagination: { total: 0 } });
    await app.get(`${publicRoadmaps}/invalid-uuid`).expect(400);
    await app.get(publicResources).query({ type: 'invalid-type' }).expect(400);
  });

  it('isolates viewer state and blocks private properties and unauthorized requests', async () => {
    const privateUrl = `/api/v1/roadmaps/${draftId}`;
    await app.get(privateUrl).expect(401);
    await app
      .get(privateUrl)
      .set('Cookie', ownerSession)
      .expect(200)
      .expect('Cache-Control', 'private, no-store');
    await app.get(privateUrl).set('Cookie', viewerSession).expect(403);
    const url = `/api/v1/roadmaps/${roadmapId}`;
    const owner = await app.get(url).set('Cookie', ownerSession).expect(200);
    const viewer = await app.get(url).set('Cookie', viewerSession).expect(200);
    expect(owner.body.data.community.userLiked).toBe(false);
    expect(viewer.body.data.community.userLiked).toBe(true);
    expect(owner.text).toContain('private notes');
    expect(viewer.text).not.toContain('private notes');
    expect(viewer.text).not.toContain('private resource notes');
    expect(viewer.text).not.toContain('rejected reference');
    expect(viewer.headers['cache-control']).toBe('private, no-store');
    const summaries = await getRoadmapCommunitySummaries([roadmapId, draftId], viewerId);
    expect(summaries.get(roadmapId)).toMatchObject({
      userLiked: true,
      feedbackCount: 1,
      avgHoursSpent: 3,
    });
    await app.get('/api/v1/admin/analytics').set('Cookie', viewerSession).expect(403);
  });

  it('uses the attachment transaction and rechecks visibility on metadata and downloads', async () => {
    const xlsx = Buffer.from('PK\x03\x04[Content_Types].xml_xl/workbook.xml');
    const attachment = await app
      .post(`/api/v1/roadmaps/${roadmapId}/attachments`)
      .set('Cookie', `${ownerSession}; roadcode_csrf=csrf-owner`)
      .set('X-CSRF-Token', 'csrf-owner')
      .attach('file', xlsx, 'fixture.xlsx')
      .expect(201);
    const collection = `${publicRoadmaps}/${roadmapId}/attachments`;
    const download = `${collection}/${attachment.body.data.id}/download`;
    const listing = await app
      .get(collection)
      .expect(200)
      .expect('Cache-Control', 'private, no-store');
    expect(listing.body.data).toMatchObject([{ id: attachment.body.data.id }]);
    await app.get(download).expect(401);
    await app
      .get(download)
      .set('Cookie', viewerSession)
      .expect(200)
      .expect('Cache-Control', 'private, no-store');
    await prisma.roadmapAttachment.delete({ where: { id: attachment.body.data.id } });
    await app
      .get(download)
      .set('Cookie', viewerSession)
      .expect(404)
      .expect('Cache-Control', 'private, no-store');
  });

  it('filters notes, resources and packs and strips storage details', async () => {
    for (const [path, id, filters] of [
      [publicNotes, noteId, { category: 'sql fixtures' }],
      [publicResources, resourceId, { type: 'ARTICLE' }],
      [publicPacks, packId, { company: 'SQL Corp', role: 'sde', difficulty: 'intermediate' }],
    ] as const) {
      const result = await app
        .get(path)
        .query({ ...query, ...filters, limit: 1 })
        .expect(200);
      expect(result.body.data.map((item: { id: string }) => item.id)).toEqual([id]);
      expect(result.text).not.toContain('example.invalid');
      expect(result.text).not.toContain('private resource notes');
      expect(result.headers['cache-control']).toBe('private, no-store');
      const empty = await app
        .get(path)
        .query({ ...query, ...filters, limit: 1, page: 2 })
        .expect(200);
      expect(empty.body.data).toEqual([]);
    }
    const scoped = await app
      .get('/api/v1/resources')
      .set('Cookie', viewerSession)
      .query({ scope: 'public', roadmapId, topicId, ...query })
      .expect(200);
    expect(scoped.body.data).toMatchObject([{ id: resourceId, isOwner: false }]);
    await app
      .get('/api/v1/resources')
      .set('Cookie', viewerSession)
      .query({ scope: 'public', topicId: 'invalid' })
      .expect(400);
  });

  it('calculates engagement, recent request metrics and completion counts', async () => {
    const overview = await getAdminPlatformAnalytics('all');
    expect(overview.userAnalytics.totalUsers).toBe(3);
    expect(overview.learningAnalytics).toMatchObject({
      totalRoadmaps: 5,
      totalTopics: 2,
      completedTopicsInRange: 1,
      completionDistribution: expect.arrayContaining([{ bucket: '26-50%', count: 1 }]),
      topPublicRoadmaps: expect.arrayContaining([
        { id: roadmapId, title: `${needle} first`, category: 'SQL', topicCount: 2, cloneCount: 1 },
      ]),
    });
    expect((await getAdminPlatformAnalytics('7d')).aiAnalytics.totalRequests).toBe(2);
    expect((await getAdminDashboardOverview('7d')).range).toBe('7d');
    expect(await listAdminRoadmaps({ search: needle, page: 1, limit: 1 })).toMatchObject({
      pagination: { total: 4 },
    });
    expect(await listAdminRoadmaps({ search: needle, page: 7, limit: 1 })).toMatchObject({
      items: [],
      pagination: { total: 4 },
    });
    const monitor = await getAdminAiMonitor({
      range: '7d',
      feature: 'sql-test',
      limit: 1,
      page: 2,
    });
    expect(monitor.summary).toMatchObject({
      totalRequests: 2,
      failedRequests: 1,
      avgLatencyMs: 16,
      measuredTotalTokens: 75,
    });
    expect(monitor.byFeature).toEqual([{ feature: 'sql-test', total: 2, success: 1, failed: 1 }]);
    expect(
      (await getAdminAiMonitor({ feature: 'no matches', success: 'true' })).summary,
    ).toMatchObject({ totalRequests: 0, measuredTotalTokens: null });
  });

  it('calculates progress and timezone activity and ranks only eligible users using first quiz attempts', async () => {
    const overview = await getAnalyticsOverview(ownerId, 'Asia/Kolkata');
    expect(overview).toMatchObject({
      timeZone: 'Asia/Kolkata',
      productivity: { avgSessionMinutes: 45 },
    });
    const activeDay = { studyMinutes: 45, sessionsCount: 1, topicsCompleted: 1 };
    expect(await getAnalyticsActivity(ownerId, '7d', 'Asia/Kolkata')).toMatchObject({
      daily: expect.arrayContaining([expect.objectContaining(activeDay)]),
    });
    expect(await getAnalyticsActivity(ownerId, 'all', 'UTC')).toMatchObject({
      daily: [expect.objectContaining(activeDay)],
    });
    const roadmaps = await getAnalyticsRoadmaps(ownerId);
    expect(JSON.stringify(roadmaps)).toContain(roadmapId);
    expect(JSON.stringify(roadmaps)).not.toContain(secondRoadmapId);
    const leaderboard = await getXpLeaderboard(viewerId, 1);
    expect(leaderboard.totalRankedUsers).toBe(2);
    expect(leaderboard.topUsers).toMatchObject([
      { userId: ownerId, rank: 1, xp: 310, quizCorrectAnswers: 2, isCurrentUser: false },
    ]);
    expect(leaderboard.currentUser).toMatchObject({
      userId: viewerId,
      rank: 2,
      xp: 0,
      isCurrentUser: true,
    });
    expect((await getXpLeaderboard(suspendedId, 200)).currentUser).toBeNull();
  });

  it('immediately removes private, rejected and deleted records from repeat requests', async () => {
    const detail = `${publicRoadmaps}/${roadmapId}`;
    const publicDetail = await app
      .get(detail)
      .expect(200)
      .expect('Cache-Control', 'private, no-store');
    await prisma.roadmap.update({ where: { id: roadmapId }, data: { visibility: 'PRIVATE' } });
    await app
      .get(detail)
      .set('If-None-Match', publicDetail.headers.etag)
      .expect(403)
      .expect('Cache-Control', 'private, no-store');
    await app.head(detail).expect(403).expect('Cache-Control', 'private, no-store');
    const linkedResources = await app
      .get('/api/v1/resources')
      .set('Cookie', viewerSession)
      .query({ scope: 'public', roadmapId, topicId, ...query })
      .expect(200);
    expect(linkedResources.body.data).toEqual([]);
    expect((await app.get(publicRoadmaps).query(query)).text).not.toContain(roadmapId);

    await prisma.roadmap.update({
      where: { id: secondRoadmapId },
      data: { moderationStatus: 'REJECTED' },
    });
    expect((await app.get(publicRoadmaps).query(query)).body.data.items).toEqual([]);
    expect((await app.get(publicNotes).query(query)).text).toContain(noteId);
    await prisma.note.delete({ where: { id: noteId } });
    const notes = await app.get(publicNotes).query(query).expect(200);
    expect(notes.body.data).toEqual([]);
    expect((await app.get('/api/v1/study-material/public/categories')).text).not.toContain(
      'SQL fixtures',
    );

    expect((await app.get(publicResources).query(query)).text).toContain(resourceId);
    await prisma.resource.update({
      where: { id: resourceId },
      data: { moderationStatus: 'REJECTED' },
    });
    expect((await app.get(publicResources).query(query)).body.data).toEqual([]);
    expect((await app.get(publicPacks).query(query)).text).toContain(packId);
    await prisma.user.delete({ where: { id: ownerId } });
    expect((await app.get(publicPacks).query(query)).body.data).toEqual([]);
    expect((await app.get(`${publicPacks}/companies`)).text).not.toContain('sql-corp');
    expect(
      (await app.get('/sitemap.xml').expect('Cache-Control', 'private, no-store')).text,
    ).not.toContain(roadmapId);
    await app.get('/api/v1/auth/me').set('Cookie', ownerSession).expect(401);
  });

  it('preserves section-linked resources on real PostgreSQL ON DELETE SET NULL schemas when editing graphs', async () => {
    const userId = randomUUID();
    const token = `pg-graph-${randomUUID()}`;
    const csrf = 'csrf-pg-graph';
    const cookie = `roadcode_session=${token}; roadcode_csrf=${csrf}`;
    await prisma.user.create({
      data: { id: userId, username: 'pg_graph', usernameLower: `pg_graph_${userId.slice(0, 6)}` },
    });
    await prisma.session.create({
      data: {
        userId,
        tokenHash: hashSessionToken(token),
        csrfToken: csrf,
        expiresAt: new Date(Date.now() + 3600000),
      },
    });

    const created = await app
      .post('/api/v1/roadmaps/from-graph')
      .set('Cookie', cookie)
      .set('X-CSRF-Token', csrf)
      .send({
        title: 'PG Graph Roadmap',
        category: 'SQL',
        nodes: [
          { id: 'p1', kind: 'PHASE', title: 'Phase One', x: 50, y: 50 },
          { id: 't1', kind: 'TOPIC', title: 'MVCC', x: 300, y: 50 },
        ],
        edges: [{ id: 'e1', source: 'p1', target: 't1', label: '' }],
      })
      .expect(201);
    const rmId = created.body.data.id as string;
    const origSecId = created.body.data.sections[0].id as string;
    const origTopicId = created.body.data.sections[0].topics[0].id as string;

    const secRes = await prisma.resource.create({
      data: {
        userId,
        roadmapId: rmId,
        sectionId: origSecId,
        title: 'Section Playlist',
        url: 'https://example.com/playlist',
        type: 'YOUTUBE',
      },
    });

    await app
      .put(`/api/v1/roadmaps/${rmId}/graph`)
      .set('Cookie', cookie)
      .set('X-CSRF-Token', csrf)
      .send({
        nodes: [
          { id: 'p1', kind: 'PHASE', title: 'Phase One Renamed', x: 80, y: 80 },
          { id: 't1', kind: 'TOPIC', title: 'MVCC', x: 350, y: 80 },
          { id: 't2', kind: 'TOPIC', title: 'VACUUM', x: 600, y: 80 },
        ],
        edges: [
          { id: 'e1', source: 'p1', target: 't1', label: '' },
          { id: 'e2', source: 't1', target: 't2', label: '' },
        ],
      })
      .expect(200);

    const reloadedRes = await prisma.resource.findUniqueOrThrow({ where: { id: secRes.id } });
    expect(reloadedRes.sectionId).toBe(origSecId);
    const reloadedTopic = await prisma.topic.findUniqueOrThrow({ where: { id: origTopicId } });
    expect(reloadedTopic.sectionId).toBe(origSecId);
  });

  it('enforces destination resource quota under concurrent clones on PostgreSQL without partial clones', async () => {
    const authorId = randomUUID();
    const destId = randomUUID();
    const destToken = `pg-clone-${randomUUID()}`;
    const csrf = 'csrf-pg-clone';
    const cookie = `roadcode_session=${destToken}; roadcode_csrf=${csrf}`;
    const prevLimit = env.maxResourcesPerUser;
    env.maxResourcesPerUser = 5;

    try {
      await prisma.user.createMany({
        data: [
          { id: authorId, username: 'pg_clone_src', usernameLower: `pg_src_${authorId.slice(0, 6)}` },
          { id: destId, username: 'pg_clone_dst', usernameLower: `pg_dst_${destId.slice(0, 6)}` },
        ],
      });
      await prisma.session.create({
        data: {
          userId: destId,
          tokenHash: hashSessionToken(destToken),
          csrfToken: csrf,
          expiresAt: new Date(Date.now() + 3600000),
        },
      });
      const sourceRm = await prisma.roadmap.create({
        data: {
          userId: authorId,
          title: 'Concurrent Clone Source',
          category: 'SQL',
          visibility: 'PUBLIC',
        },
      });
      await prisma.resource.createMany({
        data: [
          { userId: authorId, roadmapId: sourceRm.id, title: 'Src 1', type: 'ARTICLE' },
          { userId: authorId, roadmapId: sourceRm.id, title: 'Src 2', type: 'ARTICLE' },
        ],
      });
      // Destination already has 2 resources; limit is 5 -> only ONE clone adding 2 resources (4/5) may succeed
      await prisma.resource.createMany({
        data: [
          { userId: destId, title: 'Dst 1', type: 'ARTICLE' },
          { userId: destId, title: 'Dst 2', type: 'ARTICLE' },
        ],
      });

      const [r1, r2] = await Promise.all([
        app
          .post(`/api/v1/roadmaps/${sourceRm.id}/clone`)
          .set('Cookie', cookie)
          .set('X-CSRF-Token', csrf),
        app
          .post(`/api/v1/roadmaps/${sourceRm.id}/clone`)
          .set('Cookie', cookie)
          .set('X-CSRF-Token', csrf),
      ]);

      const statuses = [r1.status, r2.status].sort((a, b) => a - b);
      expect(statuses[0]).toBe(201);
      expect([400, 409]).toContain(statuses[1]);
      if (statuses[1] === 400) {
        const failed = r1.status === 400 ? r1 : r2;
        expect(failed.body.error.code).toBe('RESOURCE_LIMIT_REACHED');
      }
      expect(await prisma.roadmap.count({ where: { userId: destId } })).toBe(1);
      expect(await prisma.resource.count({ where: { userId: destId } })).toBe(4);
    } finally {
      env.maxResourcesPerUser = prevLimit;
    }
  });

  it('serializes overlapping attachment upload and roadmap deletion with FOR UPDATE so no fileKey is orphaned', async () => {
    const owner = randomUUID();
    await prisma.user.create({
      data: { id: owner, username: 'pg_att_race', usernameLower: `pg_att_${owner.slice(0, 6)}` },
    });
    const xlsx = Buffer.from('PK\x03\x04[Content_Types].xml_xl/workbook.xml');

    // Scenario A: upload starts and acquires FOR UPDATE lock before deleteRoadmap starts.
    const rmA = await prisma.roadmap.create({
      data: { userId: owner, title: 'Upload-Then-Delete', category: 'SQL' },
    });
    const keyA = `ut-race-a-${randomUUID()}`;
    const uploadIdA = `up-race-a-${randomUUID()}`;
    await prisma.storageCleanupJob.create({
      data: {
        fileKey: uploadIdA,
        action: 'STAGED',
        nextAttemptAt: new Date(Date.now() + 3600_000),
      },
    });

    vi.spyOn(uploadthing, 'isUploadThingConfigured').mockReturnValue(true);
    vi.spyOn(uploadthing, 'uploadAttachmentToUploadThing').mockResolvedValueOnce({
      key: keyA,
      ufsUrl: `https://utfs.io/f/${keyA}`,
      uploadId: uploadIdA,
      name: 'race-a.xlsx',
      size: xlsx.length,
    });
    const deleteRemoteSpy = vi
      .spyOn(uploadthing, 'deleteUploadThingFileByKey')
      .mockResolvedValue({ deleted: true });

    const originalRetain = uploadthing.retainUploadedFile;
    let signalUploadHoldingLock!: () => void;
    const uploadHoldingLock = new Promise<void>((resolve) => {
      signalUploadHoldingLock = resolve;
    });
    let releaseUpload!: () => void;
    const allowUploadCommit = new Promise<void>((resolve) => {
      releaseUpload = resolve;
    });
    const retainSpy = vi
      .spyOn(uploadthing, 'retainUploadedFile')
      .mockImplementationOnce(async (tx, uploadId) => {
        signalUploadHoldingLock();
        await allowUploadCommit;
        return originalRetain(tx, uploadId);
      });

    const uploadPromiseA = uploadRoadmapAttachment(rmA.id, owner, {
      buffer: xlsx,
      originalname: 'race-a.xlsx',
    });
    await uploadHoldingLock;
    const deletePromiseA = deleteRoadmap(rmA.id, owner);
    // Give deleteRoadmap time to hit the FOR UPDATE lock on rmA before upload commits
    await new Promise((resolve) => setTimeout(resolve, 150));
    releaseUpload();

    const [createdA] = await Promise.all([uploadPromiseA, deletePromiseA]);
    expect(createdA.id).toBeTruthy();
    expect(await prisma.roadmap.findUnique({ where: { id: rmA.id } })).toBeNull();
    expect(await prisma.roadmapAttachment.count({ where: { roadmapId: rmA.id } })).toBe(0);
    // CRITICAL: keyA MUST have been queued for DELETE even though it committed after deleteRoadmap started!
    expect(
      await prisma.storageCleanupJob.findUnique({
        where: { fileKey_action: { fileKey: keyA, action: 'DELETE' } },
      }),
    ).toBeTruthy();
    expect(
      await prisma.storageCleanupJob.findUnique({
        where: { fileKey_action: { fileKey: uploadIdA, action: 'STAGED' } },
      }),
    ).toBeNull();

    // Scenario B: deleteRoadmap commits while upload is in-flight -> upload sees missing row and deletes remote object.
    const rmB = await prisma.roadmap.create({
      data: { userId: owner, title: 'Delete-Then-Upload', category: 'SQL' },
    });
    const keyB = `ut-race-b-${randomUUID()}`;
    const uploadIdB = `up-race-b-${randomUUID()}`;
    vi.spyOn(uploadthing, 'uploadAttachmentToUploadThing').mockImplementationOnce(async () => {
      await prisma.storageCleanupJob.create({
        data: {
          fileKey: uploadIdB,
          action: 'STAGED',
          nextAttemptAt: new Date(Date.now() + 3600_000),
        },
      });
      // Delete the roadmap while external upload is completing
      await deleteRoadmap(rmB.id, owner);
      return {
        key: keyB,
        ufsUrl: `https://utfs.io/f/${keyB}`,
        uploadId: uploadIdB,
        name: 'race-b.xlsx',
        size: xlsx.length,
      };
    });

    await expect(
      uploadRoadmapAttachment(rmB.id, owner, { buffer: xlsx, originalname: 'race-b.xlsx' }),
    ).rejects.toThrowError(/Roadmap not found/i);

    expect(deleteRemoteSpy).toHaveBeenCalledWith(keyB);
    expect(await prisma.roadmapAttachment.count({ where: { roadmapId: rmB.id } })).toBe(0);
    expect(
      await prisma.storageCleanupJob.findUnique({
        where: { fileKey_action: { fileKey: uploadIdB, action: 'STAGED' } },
      }),
    ).toBeNull();

    retainSpy.mockRestore();
    vi.restoreAllMocks();
  });

  it('enforces roadmap URL resource quota atomically under concurrent requests on PostgreSQL', async () => {
    const userId = randomUUID();
    const token = `pg-rm-url-${randomUUID()}`;
    const csrf = 'csrf-pg-rm-url';
    const cookie = `roadcode_session=${token}; roadcode_csrf=${csrf}`;
    const prevResLimit = env.maxResourcesPerUser;
    const prevRmLimit = env.maxRoadmapsPerUser;
    env.maxResourcesPerUser = 5;
    env.maxRoadmapsPerUser = 10;

    try {
      await prisma.user.create({
        data: { id: userId, username: 'pg_rm_url_user', usernameLower: `pg_rm_url_${userId.slice(0, 6)}` },
      });
      await prisma.session.create({
        data: {
          userId,
          tokenHash: hashSessionToken(token),
          csrfToken: csrf,
          expiresAt: new Date(Date.now() + 3600_000),
        },
      });
      // Already at 4/5 resources -> only ONE roadmap with URL may succeed
      await prisma.resource.createMany({
        data: Array.from({ length: 4 }, (_, i) => ({
          userId,
          title: `Existing ${i}`,
          type: 'ARTICLE' as const,
        })),
      });

      const [r1, r2] = await Promise.all([
        app
          .post('/api/v1/roadmaps')
          .set('Cookie', cookie)
          .set('X-CSRF-Token', csrf)
          .send({ title: 'URL RM 1', category: 'SQL', url: 'https://example.com/u1' }),
        app
          .post('/api/v1/roadmaps')
          .set('Cookie', cookie)
          .set('X-CSRF-Token', csrf)
          .send({ title: 'URL RM 2', category: 'SQL', url: 'https://example.com/u2' }),
      ]);

      const statuses = [r1.status, r2.status].sort((a, b) => a - b);
      expect(statuses[0]).toBe(201);
      expect([400, 409]).toContain(statuses[1]);
      if (statuses[1] === 400) {
        const failed = r1.status === 400 ? r1 : r2;
        expect(failed.body.error.code).toBe('RESOURCE_LIMIT_REACHED');
      }
      expect(await prisma.roadmap.count({ where: { userId } })).toBe(1);
      expect(await prisma.resource.count({ where: { userId } })).toBe(5);
    } finally {
      env.maxResourcesPerUser = prevResLimit;
      env.maxRoadmapsPerUser = prevRmLimit;
    }
  });

  it('prevents concurrent AI/import roadmap saves from exceeding roadmap or resource quotas on PostgreSQL', async () => {
    const userId = randomUUID();
    const token = `pg-ai-save-${randomUUID()}`;
    const csrf = 'csrf-pg-ai-save';
    const cookie = `roadcode_session=${token}; roadcode_csrf=${csrf}`;
    const prevRmLimit = env.maxRoadmapsPerUser;
    const prevResLimit = env.maxResourcesPerUser;
    env.maxRoadmapsPerUser = 1;
    env.maxResourcesPerUser = 2;

    try {
      await prisma.user.create({
        data: { id: userId, username: 'pg_ai_save_user', usernameLower: `pg_ai_${userId.slice(0, 6)}` },
      });
      await prisma.session.create({
        data: {
          userId,
          tokenHash: hashSessionToken(token),
          csrfToken: csrf,
          expiresAt: new Date(Date.now() + 3600_000),
        },
      });

      const makeDraft = (title: string) => ({
        title,
        description: 'Concurrent save test',
        category: 'SQL',
        difficulty: 'BEGINNER',
        targetDurationDays: 30,
        dailyStudyMinutes: 60,
        sections: [
          {
            title: 'Sec 1',
            phaseLabel: 'Phase 1',
            description: '',
            topics: [
              {
                title: 'Topic 1',
                description: '',
                difficulty: 'BEGINNER',
                priority: 'MEDIUM',
                estimatedMinutes: 30,
                prerequisites: [],
                learningObjectives: [],
                subtopics: [],
                recommendedResources: [
                  { title: `${title}-R1`, type: 'ARTICLE', url: 'https://example.com/1', description: '', verified: false },
                  { title: `${title}-R2`, type: 'ARTICLE', url: 'https://example.com/2', description: '', verified: false },
                ],
              },
            ],
          },
        ],
      });

      const [r1, r2] = await Promise.all([
        app
          .post('/api/v1/ai/save-roadmap')
          .set('Cookie', cookie)
          .set('X-CSRF-Token', csrf)
          .send(makeDraft('Draft A')),
        app
          .post('/api/v1/ai/save-roadmap')
          .set('Cookie', cookie)
          .set('X-CSRF-Token', csrf)
          .send(makeDraft('Draft B')),
      ]);

      const statuses = [r1.status, r2.status].sort((a, b) => a - b);
      expect(statuses[0]).toBe(201);
      expect([400, 409]).toContain(statuses[1]);
      if (statuses[1] === 400) {
        const failed = r1.status === 400 ? r1 : r2;
        expect(failed.body.error.code).toBe('ROADMAP_LIMIT_REACHED');
      }
      expect(await prisma.roadmap.count({ where: { userId } })).toBe(1);
      expect(await prisma.resource.count({ where: { userId } })).toBeLessThanOrEqual(2);
    } finally {
      env.maxRoadmapsPerUser = prevRmLimit;
      env.maxResourcesPerUser = prevResLimit;
    }
  });

  it('prevents duplicate sections/topics and preserves custom graphData during concurrent upstream sync on PostgreSQL', async () => {
    const srcOwner = randomUUID();
    const dstOwner = randomUUID();
    const dstToken = `pg-sync-${randomUUID()}`;
    const csrf = 'csrf-pg-sync';
    const cookie = `roadcode_session=${dstToken}; roadcode_csrf=${csrf}`;

    await prisma.user.createMany({
      data: [
        { id: srcOwner, username: 'pg_sync_src', usernameLower: `pg_ss_${srcOwner.slice(0, 6)}` },
        { id: dstOwner, username: 'pg_sync_dst', usernameLower: `pg_sd_${dstOwner.slice(0, 6)}` },
      ],
    });
    await prisma.session.create({
      data: {
        userId: dstOwner,
        tokenHash: hashSessionToken(dstToken),
        csrfToken: csrf,
        expiresAt: new Date(Date.now() + 3600_000),
      },
    });

    const sourceRm = await prisma.roadmap.create({
      data: { userId: srcOwner, title: 'Upstream Source', category: 'SQL', visibility: 'PUBLIC' },
    });
    const srcSec1 = await prisma.section.create({
      data: { roadmapId: sourceRm.id, title: 'Foundations', orderIndex: 0 },
    });
    const srcSec2 = await prisma.section.create({
      data: { roadmapId: sourceRm.id, title: 'Advanced', orderIndex: 1 },
    });
    await prisma.topic.createMany({
      data: [
        { roadmapId: sourceRm.id, sectionId: srcSec1.id, userId: srcOwner, title: 'Intro', orderIndex: 0 },
        { roadmapId: sourceRm.id, sectionId: srcSec1.id, userId: srcOwner, title: 'New Topic In Existing', orderIndex: 1 },
        { roadmapId: sourceRm.id, sectionId: srcSec2.id, userId: srcOwner, title: 'New Section Topic', orderIndex: 0 },
      ],
    });

    const localRm = await prisma.roadmap.create({
      data: {
        userId: dstOwner,
        title: 'Local Custom Clone',
        category: 'SQL',
        visibility: 'PRIVATE',
        clonedFromId: sourceRm.id,
      },
    });
    const localSec1 = await prisma.section.create({
      data: { roadmapId: localRm.id, title: 'Foundations', orderIndex: 0 },
    });
    const localTopic1 = await prisma.topic.create({
      data: {
        roadmapId: localRm.id,
        sectionId: localSec1.id,
        userId: dstOwner,
        title: 'Intro',
        status: 'COMPLETED',
        notes: 'my custom note',
        orderIndex: 0,
      },
    });
    const customRes = await prisma.resource.create({
      data: {
        userId: dstOwner,
        roadmapId: localRm.id,
        sectionId: localSec1.id,
        topicId: localTopic1.id,
        title: 'My Saved Resource',
        type: 'ARTICLE',
      },
    });
    await prisma.roadmap.update({
      where: { id: localRm.id },
      data: {
        graphData: {
          nodes: [
            { id: 'custom-phase-1', kind: 'PHASE', title: 'Foundations', description: '', difficulty: 'BEGINNER', priority: 'MEDIUM', estimatedMinutes: 60, x: 120, y: 80 },
            { id: 'custom-topic-1', kind: 'TOPIC', title: 'Intro', description: '', difficulty: 'BEGINNER', priority: 'MEDIUM', estimatedMinutes: 60, x: 480, y: 150 },
          ],
          edges: [
            { id: 'custom-edge-1', source: 'custom-phase-1', target: 'custom-topic-1', label: 'start' },
          ],
          sectionNodeMap: { 'custom-phase-1': localSec1.id },
          topicNodeMap: { 'custom-topic-1': localTopic1.id },
        },
      },
    });

    const [s1, s2] = await Promise.all([
      app
        .post(`/api/v1/roadmaps/${localRm.id}/sync-upstream`)
        .set('Cookie', cookie)
        .set('X-CSRF-Token', csrf),
      app
        .post(`/api/v1/roadmaps/${localRm.id}/sync-upstream`)
        .set('Cookie', cookie)
        .set('X-CSRF-Token', csrf),
    ]);

    expect(s1.status).toBe(200);
    expect(s2.status).toBe(200);
    expect(s1.body.data.addedSections + s2.body.data.addedSections).toBe(1);
    expect(s1.body.data.addedTopics + s2.body.data.addedTopics).toBe(2);

    const sections = await prisma.section.findMany({ where: { roadmapId: localRm.id }, include: { topics: true } });
    expect(sections).toHaveLength(2);
    const topics = sections.flatMap((s) => s.topics);
    expect(topics).toHaveLength(3);

    // Existing progress and resources preserved
    const keptIntro = topics.find((t) => t.id === localTopic1.id)!;
    expect(keptIntro.status).toBe('COMPLETED');
    expect(keptIntro.notes).toBe('my custom note');
    expect(await prisma.resource.findUnique({ where: { id: customRes.id } })).toBeTruthy();

    // Custom graphData preserved and augmented with new synced nodes + mappings
    const updatedRm = await prisma.roadmap.findUniqueOrThrow({ where: { id: localRm.id } });
    const g = updatedRm.graphData as {
      nodes: Array<{ id: string; x: number; y: number }>;
      edges: Array<{ id: string; source: string; target: string; label?: string }>;
      sectionNodeMap: Record<string, string>;
      topicNodeMap: Record<string, string>;
    };
    expect(g.nodes).toHaveLength(5);
    expect(g.nodes.find((n) => n.id === 'custom-phase-1')).toMatchObject({ x: 120, y: 80 });
    expect(g.nodes.find((n) => n.id === 'custom-topic-1')).toMatchObject({ x: 480, y: 150 });
    expect(g.edges.find((e) => e.id === 'custom-edge-1')).toMatchObject({
      source: 'custom-phase-1',
      target: 'custom-topic-1',
      label: 'start',
    });
    expect(g.topicNodeMap['custom-topic-1']).toBe(localTopic1.id);
    expect(g.sectionNodeMap['custom-phase-1']).toBe(localSec1.id);
    expect(Object.values(g.topicNodeMap)).toHaveLength(3);
    expect(Object.values(g.sectionNodeMap)).toHaveLength(2);
  });

  it('returns the signed-in user feedback in myFeedback even when older than the newest 50 reviews', async () => {
    const rmOwner = randomUUID();
    const oldUser = randomUUID();
    const oldToken = `pg-fb-${randomUUID()}`;
    const cookie = `roadcode_session=${oldToken}`;
    await prisma.user.createMany({
      data: [
        { id: rmOwner, username: 'pg_fb_owner', usernameLower: `pg_fbo_${rmOwner.slice(0, 6)}` },
        { id: oldUser, username: 'pg_fb_old', usernameLower: `pg_fbold_${oldUser.slice(0, 6)}` },
      ],
    });
    await prisma.session.create({
      data: {
        userId: oldUser,
        tokenHash: hashSessionToken(oldToken),
        csrfToken: 'csrf-pg-fb',
        expiresAt: new Date(Date.now() + 3600_000),
      },
    });
    const rm = await prisma.roadmap.create({
      data: { userId: rmOwner, title: 'Popular Feedback Roadmap', category: 'SQL', visibility: 'PUBLIC' },
    });
    const oldDate = new Date('2025-01-01T00:00:00.000Z');
    await prisma.roadmapFeedback.create({
      data: {
        roadmapId: rm.id,
        userId: oldUser,
        perceivedDifficulty: 'ADVANCED',
        hoursSpent: 12,
        comment: 'My very old review',
        createdAt: oldDate,
        updatedAt: oldDate,
      },
    });

    const newerUsers = Array.from({ length: 52 }, (_, i) => ({
      id: randomUUID(),
      username: `pg_fb_n_${i}_${oldUser.slice(0, 4)}`,
      usernameLower: `pg_fb_n_${i}_${oldUser.slice(0, 4)}`.toLowerCase(),
    }));
    await prisma.user.createMany({ data: newerUsers });
    await prisma.roadmapFeedback.createMany({
      data: newerUsers.map((u, i) => ({
        roadmapId: rm.id,
        userId: u.id,
        comment: `New review ${i}`,
        createdAt: new Date(Date.now() - (52 - i) * 1000),
        updatedAt: new Date(Date.now() - (52 - i) * 1000),
      })),
    });

    const res = await app
      .get(`/api/v1/roadmaps/${rm.id}/feedback`)
      .set('Cookie', cookie);
    expect(res.status).toBe(200);
    expect(res.body.data.entries).toHaveLength(50);
    expect(res.body.data.entries.some((e: { userId: string }) => e.userId === oldUser)).toBe(false);
    expect(res.body.data.myFeedback).toMatchObject({
      userId: oldUser,
      hoursSpent: 12,
      comment: 'My very old review',
    });
  });

  it('increments revisionCount atomically and keeps timestamps consistent under PostgreSQL concurrency', async () => {
    const userId = randomUUID();
    const token = `pg-rev-${randomUUID()}`;
    const csrf = 'csrf-pg-rev';
    const cookie = `roadcode_session=${token}; roadcode_csrf=${csrf}`;

    await prisma.user.create({
      data: { id: userId, username: 'pg_rev_user', usernameLower: `pg_rev_${userId.slice(0, 6)}` },
    });
    await prisma.session.create({
      data: {
        userId,
        tokenHash: hashSessionToken(token),
        csrfToken: csrf,
        expiresAt: new Date(Date.now() + 3600_000),
      },
    });
    const rm = await prisma.roadmap.create({
      data: { userId, title: 'Rev Race RM', category: 'SQL' },
    });
    const sec = await prisma.section.create({
      data: { roadmapId: rm.id, title: 'Sec 1', orderIndex: 0 },
    });
    const topic = await prisma.topic.create({
      data: { roadmapId: rm.id, sectionId: sec.id, userId, title: 'Atomic Rev', orderIndex: 0 },
    });

    const concurrency = 10;
    const responses = await Promise.all(
      Array.from({ length: concurrency }, () =>
        app
          .post(`/api/v1/topics/${topic.id}/revision`)
          .set('Cookie', cookie)
          .set('X-CSRF-Token', csrf),
      ),
    );
    expect(responses.every((r) => r.status === 200)).toBe(true);

    const updatedTopic = await prisma.topic.findUniqueOrThrow({ where: { id: topic.id } });
    const updatedRm = await prisma.roadmap.findUniqueOrThrow({ where: { id: rm.id } });
    expect(updatedTopic.revisionCount).toBe(concurrency);
    expect(updatedTopic.lastReviewedAt).toBeTruthy();
    expect(updatedRm.lastActivityAt.getTime()).toBeGreaterThanOrEqual(
      updatedTopic.lastReviewedAt!.getTime(),
    );
  });

  it('materializes implicit phases on upstream sync and respects the 150-node/400-edge graph limits on PostgreSQL', async () => {
    const srcOwner = randomUUID();
    const dstOwner = randomUUID();
    const dstToken = `pg-sync-edge-${randomUUID()}`;
    const csrf = 'csrf-pg-sync-edge';
    const cookie = `roadcode_session=${dstToken}; roadcode_csrf=${csrf}`;

    await prisma.user.createMany({
      data: [
        { id: srcOwner, username: 'pg_syne_src', usernameLower: `pg_es_${srcOwner.slice(0, 6)}` },
        { id: dstOwner, username: 'pg_syne_dst', usernameLower: `pg_ed_${dstOwner.slice(0, 6)}` },
      ],
    });
    await prisma.session.create({
      data: {
        userId: dstOwner,
        tokenHash: hashSessionToken(dstToken),
        csrfToken: csrf,
        expiresAt: new Date(Date.now() + 3600_000),
      },
    });

    // Case 1: TOPIC-only custom graph (__default_phase__) + new upstream section
    const sourceA = await prisma.roadmap.create({
      data: { userId: srcOwner, title: 'Implicit Phase Source', category: 'SQL', visibility: 'PUBLIC' },
    });
    const srcASec1 = await prisma.section.create({ data: { roadmapId: sourceA.id, title: 'Core Learning Path', orderIndex: 0 } });
    const srcASec2 = await prisma.section.create({ data: { roadmapId: sourceA.id, title: 'Bonus Phase', orderIndex: 1 } });
    await prisma.topic.createMany({
      data: [
        { roadmapId: sourceA.id, sectionId: srcASec1.id, userId: srcOwner, title: 'Original Topic', orderIndex: 0 },
        { roadmapId: sourceA.id, sectionId: srcASec2.id, userId: srcOwner, title: 'Bonus Topic', orderIndex: 0 },
      ],
    });

    const localA = await prisma.roadmap.create({
      data: {
        userId: dstOwner,
        title: 'Implicit Phase Clone',
        category: 'SQL',
        visibility: 'PRIVATE',
        clonedFromId: sourceA.id,
      },
    });
    const localASec1 = await prisma.section.create({ data: { roadmapId: localA.id, title: 'Core Learning Path', orderIndex: 0 } });
    const localATopic1 = await prisma.topic.create({
      data: {
        roadmapId: localA.id,
        sectionId: localASec1.id,
        userId: dstOwner,
        title: 'Original Topic',
        status: 'COMPLETED',
        orderIndex: 0,
      },
    });
    await prisma.roadmap.update({
      where: { id: localA.id },
      data: {
        graphData: {
          nodes: [
            { id: 'only-topic-1', kind: 'TOPIC', title: 'Original Topic', description: '', difficulty: 'BEGINNER', priority: 'MEDIUM', estimatedMinutes: 60, x: 100, y: 220 },
          ],
          edges: [],
          sectionNodeMap: { __default_phase__: localASec1.id },
          topicNodeMap: { 'only-topic-1': localATopic1.id },
        },
      },
    });

    const syncA = await app
      .post(`/api/v1/roadmaps/${localA.id}/sync-upstream`)
      .set('Cookie', cookie)
      .set('X-CSRF-Token', csrf);
    expect(syncA.status).toBe(200);
    expect(syncA.body.data).toMatchObject({ addedSections: 1, addedTopics: 1 });

    const afterSyncA = await prisma.roadmap.findUniqueOrThrow({ where: { id: localA.id } });
    const graphA = afterSyncA.graphData as {
      nodes: Array<{ id: string; kind: string; title: string }>;
      edges: Array<{ id: string; source: string; target: string; label: string }>;
      sectionNodeMap: Record<string, string>;
    };
    expect(graphA.nodes.filter((n) => n.kind === 'PHASE')).toHaveLength(2);
    expect(graphA.sectionNodeMap.__default_phase__).toBeUndefined();

    // Resaving the synced graph unchanged must preserve BOTH sections and original topic progress
    const resaveA = await app
      .put(`/api/v1/roadmaps/${localA.id}/graph`)
      .set('Cookie', cookie)
      .set('X-CSRF-Token', csrf)
      .send({ nodes: graphA.nodes, edges: graphA.edges });
    expect(resaveA.status).toBe(200);

    const sectionsA = await prisma.section.findMany({
      where: { roadmapId: localA.id },
      include: { topics: true },
    });
    expect(sectionsA).toHaveLength(2);
    const origSecA = sectionsA.find((s) => s.id === localASec1.id);
    expect(origSecA).toBeTruthy();
    expect(origSecA!.topics.some((t) => t.id === localATopic1.id && t.status === 'COMPLETED')).toBe(true);

    // Case 2: 150-node custom graph stays <= 150 nodes and remains editable via PUT /graph
    const sourceB = await prisma.roadmap.create({
      data: { userId: srcOwner, title: 'Limit Source', category: 'SQL', visibility: 'PUBLIC' },
    });
    const srcBSec = await prisma.section.create({ data: { roadmapId: sourceB.id, title: 'Packed Phase', orderIndex: 0 } });
    await prisma.topic.create({
      data: { roadmapId: sourceB.id, sectionId: srcBSec.id, userId: srcOwner, title: 'Overflow Topic', orderIndex: 0 },
    });

    const localB = await prisma.roadmap.create({
      data: {
        userId: dstOwner,
        title: 'Limit Clone',
        category: 'SQL',
        visibility: 'PRIVATE',
        clonedFromId: sourceB.id,
      },
    });
    const localBSec = await prisma.section.create({ data: { roadmapId: localB.id, title: 'Packed Phase', orderIndex: 0 } });
    const fullNodes = [
      { id: 'packed-phase', kind: 'PHASE', title: 'Packed Phase', description: '', difficulty: 'BEGINNER', priority: 'MEDIUM', estimatedMinutes: 60, x: 40, y: 40 },
      ...Array.from({ length: 149 }, (_, i) => ({
        id: `packed-t-${i}`,
        kind: 'TOPIC',
        title: `Topic ${i}`,
        description: '',
        difficulty: 'BEGINNER',
        priority: 'MEDIUM',
        estimatedMinutes: 60,
        x: 360 + (i % 5) * 100,
        y: 40 + Math.floor(i / 5) * 100,
      })),
    ];
    await prisma.roadmap.update({
      where: { id: localB.id },
      data: {
        graphData: {
          nodes: fullNodes,
          edges: [],
          sectionNodeMap: { 'packed-phase': localBSec.id },
          topicNodeMap: {},
        },
      },
    });

    const syncB = await app
      .post(`/api/v1/roadmaps/${localB.id}/sync-upstream`)
      .set('Cookie', cookie)
      .set('X-CSRF-Token', csrf);
    expect(syncB.status).toBe(200);
    expect(syncB.body.data).toMatchObject({ addedSections: 0, addedTopics: 1 });

    const afterSyncB = await prisma.roadmap.findUniqueOrThrow({ where: { id: localB.id } });
    const graphB = afterSyncB.graphData as {
      nodes: Array<{ id: string }>;
      edges: Array<{ id: string; source: string; target: string; label: string }>;
    };
    expect(graphB.nodes).toHaveLength(150);
    expect(graphB.edges.length).toBeLessThanOrEqual(400);

    const resaveB = await app
      .put(`/api/v1/roadmaps/${localB.id}/graph`)
      .set('Cookie', cookie)
      .set('X-CSRF-Token', csrf)
      .send({ nodes: graphB.nodes, edges: graphB.edges });
    expect(resaveB.status).toBe(200);
  });
  it('preserves concurrent study plan title, completion and reschedule updates', async () => {
    const start = new Date('2026-01-01T00:00:00.000Z');
    const end = new Date('2026-01-03T00:00:00.000Z');
    const user = await prisma.user.create({ data: { username: 'concurrent_planner', usernameLower: 'concurrent_planner' } });
    const plan = await prisma.studyPlan.create({ data: { userId: user.id, title: 'Concurrent plan', startDate: start, endDate: end, items: { create: { title: 'Original', scheduledDate: start, plannedMinutes: 30 } } }, include: { items: true } });
    const itemId = plan.items[0].id;
    await Promise.all([
      updateStudyPlan(plan.id, user.id, { editItemId: itemId, itemTitle: 'Renamed' }),
      updateStudyPlan(plan.id, user.id, { toggleItemId: itemId, toggleCompleted: true }),
      updateStudyPlan(plan.id, user.id, { rescheduleItemId: itemId, newScheduledDate: end.toISOString() }),
    ]);
    const item = await prisma.studyPlanItem.findUniqueOrThrow({ where: { id: itemId } });
    expect(item).toMatchObject({ title: 'Renamed', completed: true, scheduledDate: end });
    const staleItems = [{ id: itemId, title: 'Stale title', scheduledDate: start.toISOString(), plannedMinutes: 30, completed: false, missed: false, notes: '' }];
    await expect(updateStudyPlan(plan.id, user.id, { items: staleItems, expectedVersion: plan.version })).rejects.toMatchObject({ statusCode: 409 });
    await expect(updateStudyPlan(plan.id, user.id, { items: staleItems })).rejects.toMatchObject({ statusCode: 409 });
    const retained = await prisma.studyPlanItem.findUniqueOrThrow({ where: { id: itemId } });
    expect(retained).toMatchObject({ title: 'Renamed', completed: true, scheduledDate: end });
  });

  it('keeps exact session seconds and deduplicates simultaneous deliveries', async () => {
    const user = await prisma.user.create({ data: { username: 'precise_tracker', usernameLower: 'precise_tracker' } });
    const roadmap = await prisma.roadmap.create({ data: { userId: user.id, title: 'Precise', category: 'Test' } });
    const section = await prisma.section.create({ data: { roadmapId: roadmap.id, title: 'Section' } });
    const topic = await prisma.topic.create({ data: { userId: user.id, roadmapId: roadmap.id, sectionId: section.id, title: 'Topic' } });
    for (const seconds of [15, 30, 59, 60, 90]) {
      const input = createStudySessionSchema.parse({ expectedAccountId: user.id, idempotencyKey: randomUUID(), durationSeconds: seconds, roadmapId: roadmap.id, topicId: topic.id, completed: true });
      const [first, second] = await Promise.all([createStudySession(user.id, input), createStudySession(user.id, input)]);
      expect(first.id).toBe(second.id);
    }
    const foreignEvent = createStudySessionSchema.parse({ expectedAccountId: randomUUID(), idempotencyKey: randomUUID(), durationSeconds: 15, completed: true });
    await expect(createStudySession(user.id, foreignEvent)).rejects.toMatchObject({ statusCode: 403 });
    const sessions = await prisma.studySession.findMany({ where: { userId: user.id } });
    expect(sessions.map((s) => s.durationSeconds).sort((a, b) => a! - b!)).toEqual([15, 30, 59, 60, 90]);
    const updated = await prisma.topic.findUniqueOrThrow({ where: { id: topic.id } });
    expect(updated.actualMinutes).toBe(4);
    expect(updated.actualSecondsRemainder).toBe(14);
    expect((await getAnalyticsOverview(user.id)).totalLearningMinutes).toBeCloseTo(254 / 60);
  });

  it('preserves mapped upstream identities through renames and duplicate topic titles', async () => {
    const user = await prisma.user.create({ data: { username: 'mapped_sync', usernameLower: 'mapped_sync' } });
    const source = await prisma.roadmap.create({ data: { userId: user.id, title: 'Source', category: 'Test', visibility: 'PUBLIC' } });
    const sourceSection = await prisma.section.create({ data: { roadmapId: source.id, title: 'Renamed section' } });
    const first = await prisma.topic.create({ data: { userId: user.id, roadmapId: source.id, sectionId: sourceSection.id, title: 'Same title' } });
    await prisma.topic.create({ data: { userId: user.id, roadmapId: source.id, sectionId: sourceSection.id, title: 'Same title' } });
    const clone = await prisma.roadmap.create({ data: { userId: user.id, title: 'Clone', category: 'Test', clonedFromId: source.id, upstreamIdentityInitialized: true } });
    const section = await prisma.section.create({ data: { roadmapId: clone.id, title: 'Custom section', upstreamSectionId: sourceSection.id } });
    const topic = await prisma.topic.create({ data: { userId: user.id, roadmapId: clone.id, sectionId: section.id, title: 'My custom title', notes: 'Keep this', actualMinutes: 20, upstreamTopicId: first.id } });
    const localSection = await prisma.section.create({ data: { roadmapId: clone.id, title: 'My other section' } });
    await prisma.topic.update({ where: { id: topic.id }, data: { sectionId: localSection.id } });
    expect(await syncRoadmapFromUpstream(clone.id, user.id)).toEqual({ addedSections: 0, addedTopics: 1 });
    expect(await syncRoadmapFromUpstream(clone.id, user.id)).toEqual({ addedSections: 0, addedTopics: 0 });
    const topics = await prisma.topic.findMany({ where: { roadmapId: clone.id } });
    expect(topics).toHaveLength(2);
    expect(topics.find((t) => t.id === topic.id)).toMatchObject({ title: 'My custom title', notes: 'Keep this', actualMinutes: 20, sectionId: localSection.id });
    const newUpstreamSection = await prisma.section.create({ data: { roadmapId: source.id, title: 'Another section' } });
    await prisma.topic.update({ where: { id: first.id }, data: { sectionId: newUpstreamSection.id } });
    expect(await syncRoadmapFromUpstream(clone.id, user.id)).toEqual({ addedSections: 1, addedTopics: 0 });
    expect(await prisma.topic.count({ where: { roadmapId: clone.id } })).toBe(2);
  });

  it('matches unambiguous legacy clones and refuses to guess renamed legacy topics', async () => {
    const user = await prisma.user.create({ data: { username: 'legacy_identity', usernameLower: 'legacy_identity' } });
    const source = await prisma.roadmap.create({ data: { userId: user.id, title: 'Legacy source', category: 'Test', visibility: 'PUBLIC' } });
    const sourceSection = await prisma.section.create({ data: { roadmapId: source.id, title: 'Section' } });
    const sourceTopic = await prisma.topic.create({ data: { userId: user.id, roadmapId: source.id, sectionId: sourceSection.id, title: 'Original topic' } });
    const clone = await prisma.roadmap.create({ data: { userId: user.id, title: 'Legacy clone', category: 'Test', clonedFromId: source.id } });
    const section = await prisma.section.create({ data: { roadmapId: clone.id, title: 'Section' } });
    const topic = await prisma.topic.create({ data: { userId: user.id, roadmapId: clone.id, sectionId: section.id, title: 'Original topic', notes: 'Preserve' } });
    expect(await syncRoadmapFromUpstream(clone.id, user.id)).toEqual({ addedSections: 0, addedTopics: 0 });
    expect((await prisma.topic.findUniqueOrThrow({ where: { id: topic.id } })).upstreamTopicId).toBe(sourceTopic.id);
    const ambiguous = await prisma.roadmap.create({ data: { userId: user.id, title: 'Ambiguous clone', category: 'Test', clonedFromId: source.id } });
    const ambiguousSection = await prisma.section.create({ data: { roadmapId: ambiguous.id, title: 'Section' } });
    const local = await prisma.topic.create({ data: { userId: user.id, roadmapId: ambiguous.id, sectionId: ambiguousSection.id, title: 'Renamed locally', notes: 'Keep' } });
    await expect(syncRoadmapFromUpstream(ambiguous.id, user.id)).rejects.toMatchObject({ statusCode: 409 });
    expect((await prisma.topic.findUniqueOrThrow({ where: { id: local.id } })).notes).toBe('Keep');
    expect(await prisma.topic.count({ where: { roadmapId: ambiguous.id } })).toBe(1);
  });

});
