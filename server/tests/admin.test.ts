import request from 'supertest';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { createMockPrisma } from './helpers/mockPrisma.js';

const mockPrisma = createMockPrisma();
vi.mock('../src/db/prisma.js', () => ({
  prisma: mockPrisma, checkDatabaseConnection: async () => undefined,
  ensureRemediationSchema: async () => undefined,
}));

let app: ReturnType<(typeof import('../src/app.js'))['createApp']>;

beforeAll(async () => {
  process.env.NODE_ENV = 'test';
  const mod = await import('../src/app.js');
  app = mod.createApp();
});

beforeEach(() => {
  mockPrisma.reset();
});

async function registerAndPromoteAdmin(username: string) {
  const reg = await request(app)
    .post('/api/v1/auth/register')
    .send({
      name: `${username} Name`,
      username,
      password: 'StrongPass123!',
      confirmPassword: 'StrongPass123!',
      consentAccepted: true,
      isAdultConfirmed: true,
    });
  const userId = reg.body.data.user.id as string;
  await mockPrisma.user.update({
    where: { id: userId },
    data: { role: 'ADMIN' },
  });
  return {
    userId,
    cookies: reg.headers['set-cookie'] as unknown as string[],
    csrf: reg.body.data.csrfToken as string,
  };
}

async function registerRegularUser(username: string) {
  const reg = await request(app)
    .post('/api/v1/auth/register')
    .send({
      name: `${username} Name`,
      username,
      password: 'StrongPass123!',
      confirmPassword: 'StrongPass123!',
      consentAccepted: true,
      isAdultConfirmed: true,
    });
  return {
    userId: reg.body.data.user.id as string,
    cookies: reg.headers['set-cookie'] as unknown as string[],
    csrf: reg.body.data.csrfToken as string,
  };
}

describe('Admin Dashboard RBAC, Management, Moderation, Analytics & Audit Logs', () => {
  it('enforces authentication (401), ADMIN RBAC (403), and prevents self-assignment of ADMIN on registration', async () => {
    // 1. Unauthenticated access rejected with 401
    const unauth = await request(app).get('/api/v1/admin/dashboard');
    expect(unauth.status).toBe(401);

    const unauthAlias = await request(app).get('/api/admin/dashboard');
    expect(unauthAlias.status).toBe(401);

    // 2. Public registration ignores any attempted role: 'ADMIN'
    const reg = await request(app).post('/api/v1/auth/register').send({
      username: 'SneakyUser',
      password: 'StrongPass123!',
      confirmPassword: 'StrongPass123!',
      role: 'ADMIN',
      consentAccepted: true,
      isAdultConfirmed: true,
    });
    expect(reg.status).toBe(201);
    expect(reg.body.data.user.role).toBe('USER');

    const cookies = reg.headers['set-cookie'] as unknown as string[];
    const csrf = reg.body.data.csrfToken as string;

    // 3. Regular user rejected with 403 on all admin endpoints
    const userDash = await request(app).get('/api/v1/admin/dashboard').set('Cookie', cookies);
    expect(userDash.status).toBe(403);

    const userAudit = await request(app).get('/api/v1/admin/audit-logs').set('Cookie', cookies);
    expect(userAudit.status).toBe(403);

    const userRoleAttempt = await request(app)
      .patch(`/api/v1/admin/users/${reg.body.data.user.id}/role`)
      .set('Cookie', cookies)
      .set('X-CSRF-Token', csrf)
      .send({ role: 'ADMIN' });
    expect(userRoleAttempt.status).toBe(403);
  });

  it('supports user management, last-admin protection, suspension, and audit logging', async () => {
    const admin = await registerAndPromoteAdmin('RootAdmin');
    const learner = await registerRegularUser('LearnerOne');

    // Search and pagination
    const listRes = await request(app)
      .get('/api/v1/admin/users?search=Learner&page=1&limit=10')
      .set('Cookie', admin.cookies);
    expect(listRes.status).toBe(200);
    expect(listRes.body.data.items).toHaveLength(1);
    expect(listRes.body.data.items[0].username).toBe('LearnerOne');

    // Admin cannot demote themselves / last admin
    const selfDemote = await request(app)
      .patch(`/api/v1/admin/users/${admin.userId}/role`)
      .set('Cookie', admin.cookies)
      .set('X-CSRF-Token', admin.csrf)
      .send({ role: 'USER', reason: 'test' });
    expect(selfDemote.status).toBe(403);

    // Promote learner to ADMIN, then demote back to USER
    const promote = await request(app)
      .patch(`/api/v1/admin/users/${learner.userId}/role`)
      .set('Cookie', admin.cookies)
      .set('X-CSRF-Token', admin.csrf)
      .send({ role: 'ADMIN', reason: 'Trusted moderator' });
    expect(promote.status).toBe(200);
    expect(promote.body.data.role).toBe('ADMIN');

    const demote = await request(app)
      .patch(`/api/v1/admin/users/${learner.userId}/role`)
      .set('Cookie', admin.cookies)
      .set('X-CSRF-Token', admin.csrf)
      .send({ role: 'USER', reason: 'Revert test' });
    expect(demote.status).toBe(200);
    expect(demote.body.data.role).toBe('USER');

    // Suspend learner -> learner's existing session is rejected
    const suspend = await request(app)
      .patch(`/api/v1/admin/users/${learner.userId}/status`)
      .set('Cookie', admin.cookies)
      .set('X-CSRF-Token', admin.csrf)
      .send({ status: 'SUSPENDED', reason: 'Abuse check' });
    expect(suspend.status).toBe(200);
    expect(suspend.body.data.status).toBe('SUSPENDED');

    const learnerAfterSuspend = await request(app)
      .get('/api/v1/auth/me')
      .set('Cookie', learner.cookies);
    expect(learnerAfterSuspend.status).toBe(401);

    // Audit logs recorded and cannot be modified or deleted via API
    const auditRes = await request(app)
      .get('/api/v1/admin/audit-logs')
      .set('Cookie', admin.cookies);
    expect(auditRes.status).toBe(200);
    const actions = auditRes.body.data.items.map((i: { action: string }) => i.action);
    expect(actions).toContain('USER_ROLE_UPDATED');
    expect(actions).toContain('USER_SUSPENDED');

    const mutateAudit = await request(app)
      .delete('/api/v1/admin/audit-logs')
      .set('Cookie', admin.cookies)
      .set('X-CSRF-Token', admin.csrf);
    expect(mutateAudit.status).toBe(404);
  });

  it('moderates public roadmaps without altering user clones and returns real dashboard/analytics/AI stats', async () => {
    const admin = await registerAndPromoteAdmin('ModAdmin');
    const author = await registerRegularUser('CourseAuthor');
    const cloner = await registerRegularUser('CourseCloner');

    // Author creates a PUBLIC roadmap
    const createRm = await request(app)
      .post('/api/v1/roadmaps')
      .set('Cookie', author.cookies)
      .set('X-CSRF-Token', author.csrf)
      .send({
        title: 'Systems Design Track',
        category: 'Systems',
        difficulty: 'INTERMEDIATE',
        visibility: 'PUBLIC',
      });
    expect(createRm.status).toBe(201);
    const publicId = createRm.body.data.id as string;

    // Cloner clones the public roadmap
    const cloneRm = await request(app)
      .post(`/api/v1/roadmaps/${publicId}/clone`)
      .set('Cookie', cloner.cookies)
      .set('X-CSRF-Token', cloner.csrf);
    expect(cloneRm.status).toBe(201);
    const cloneId = cloneRm.body.data.id as string;

    // Admin rejects and unpublishes the public roadmap
    const modRes = await request(app)
      .patch(`/api/v1/admin/roadmaps/${publicId}/moderation`)
      .set('Cookie', admin.cookies)
      .set('X-CSRF-Token', admin.csrf)
      .send({
        moderationStatus: 'REJECTED',
        moderationReason: 'Needs more detail',
        visibility: 'PRIVATE',
      });
    expect(modRes.status).toBe(200);
    expect(modRes.body.data.moderationStatus).toBe('REJECTED');
    expect(modRes.body.data.visibility).toBe('PRIVATE');

    // Cloner's private copy remains intact and ACTIVE
    const cloneDetail = await request(app)
      .get(`/api/v1/roadmaps/${cloneId}`)
      .set('Cookie', cloner.cookies);
    expect(cloneDetail.status).toBe(200);
    expect(cloneDetail.body.data.title).toBe('Systems Design Track (Copy)');
    expect(cloneDetail.body.data.moderationStatus).toBe('NONE');

    // Dashboard & Analytics reflect real counts
    const dash = await request(app)
      .get('/api/v1/admin/dashboard?range=30d')
      .set('Cookie', admin.cookies);
    expect(dash.status).toBe(200);
    expect(dash.body.data.kpis.totalUsers).toBe(3);
    expect(dash.body.data.kpis.totalRoadmapClones).toBe(1);

    const analytics = await request(app)
      .get('/api/v1/admin/analytics?range=30d')
      .set('Cookie', admin.cookies);
    expect(analytics.status).toBe(200);
    expect(analytics.body.data.userAnalytics.retentionStatus).toBe('unavailable');

    const aiMonitor = await request(app)
      .get('/api/v1/admin/ai-monitor?range=30d')
      .set('Cookie', admin.cookies);
    expect(aiMonitor.status).toBe(200);
    expect(aiMonitor.body.data.summary.estimatedCostUsd).toBeNull();
  });

  it('manages privacy grievances and enforces persisted platform settings', async () => {
    const admin = await registerAndPromoteAdmin('GovAdmin');
    const learner = await registerRegularUser('PrivacyUser');

    // Learner files a grievance
    const ticketRes = await request(app)
      .post('/api/v1/privacy/grievances')
      .set('Cookie', learner.cookies)
      .set('X-CSRF-Token', learner.csrf)
      .send({
        category: 'ACCESS',
        subject: 'Export verification',
        description: 'Requesting verification of exported data format.',
      });
    expect(ticketRes.status).toBe(201);
    const ticketId = ticketRes.body.data.ticket.id as string;

    // Admin updates ticket
    const adminTicket = await request(app)
      .patch(`/api/v1/admin/privacy/requests/${ticketId}`)
      .set('Cookie', admin.cookies)
      .set('X-CSRF-Token', admin.csrf)
      .send({
        status: 'RESOLVED',
        resolutionNotes: 'Verified and resolved.',
        assignToSelf: true,
      });
    expect(adminTicket.status).toBe(200);
    expect(adminTicket.body.data.status).toBe('RESOLVED');

    // Admin disables public roadmap submissions
    const settingsRes = await request(app)
      .patch('/api/v1/admin/settings')
      .set('Cookie', admin.cookies)
      .set('X-CSRF-Token', admin.csrf)
      .send({ allowPublicRoadmapSubmissions: false });
    expect(settingsRes.status).toBe(200);
    expect(settingsRes.body.data.settings.allowPublicRoadmapSubmissions).toBe(false);

    // Learner is blocked from creating a PUBLIC roadmap
    const blockedPublicRm = await request(app)
      .post('/api/v1/roadmaps')
      .set('Cookie', learner.cookies)
      .set('X-CSRF-Token', learner.csrf)
      .send({
        title: 'Blocked Public Roadmap',
        category: 'Systems',
        visibility: 'PUBLIC',
      });
    expect(blockedPublicRm.status).toBe(403);

    const maintenance = await request(app)
      .patch('/api/v1/admin/settings')
      .set('Cookie', admin.cookies)
      .set('X-CSRF-Token', admin.csrf)
      .send({ maintenanceMode: true });
    expect(maintenance.status).toBe(200);

    const unavailable = await request(app).get('/api/v1/roadmaps').set('Cookie', learner.cookies);
    expect(unavailable.status).toBe(503);
    expect(unavailable.body.error.code).toBe('MAINTENANCE_MODE');

    const health = await request(app).get('/api/v1/health');
    expect(health.status).toBe(200);

    const adminStillWorks = await request(app)
      .get('/api/v1/admin/dashboard')
      .set('Cookie', admin.cookies);
    expect(adminStillWorks.status).toBe(200);
  });

  it('allows admin to create pre-approved public resources and public roadmaps with phases and topics', async () => {
    const admin = await registerAndPromoteAdmin('admin_pub_test');
    const learner = await registerRegularUser('learner_pub_test');

    // Non-admin cannot create via admin endpoints
    const forbiddenRes = await request(app)
      .post('/api/v1/admin/resources')
      .set('Cookie', learner.cookies)
      .set('X-CSRF-Token', learner.csrf)
      .send({ title: 'Unauthorized Resource' });
    expect(forbiddenRes.status).toBe(403);

    // Admin creates a public resource
    const resCreate = await request(app)
      .post('/api/v1/admin/resources')
      .set('Cookie', admin.cookies)
      .set('X-CSRF-Token', admin.csrf)
      .send({
        title: 'MIT Distributed Systems',
        url: 'https://pdos.csail.mit.edu/6.824/',
        type: 'COURSE',
        visibility: 'PUBLIC',
        verified: true,
        description: 'Graduate distributed systems lectures.',
      });
    expect(resCreate.status).toBe(201);
    expect(resCreate.body.data.visibility).toBe('PUBLIC');
    expect(resCreate.body.data.moderationStatus).toBe('APPROVED');
    expect(resCreate.body.data.verified).toBe(true);

    // Admin creates a featured public roadmap with a phase and topics
    const rmCreate = await request(app)
      .post('/api/v1/admin/roadmaps')
      .set('Cookie', admin.cookies)
      .set('X-CSRF-Token', admin.csrf)
      .send({
        title: 'Admin Curated Cloud Track',
        category: 'Cloud',
        difficulty: 'INTERMEDIATE',
        visibility: 'PUBLIC',
        isFeatured: true,
        sections: [
          {
            title: 'Core Infrastructure',
            topics: [{ title: 'Containers' }, { title: 'Kubernetes' }],
          },
        ],
      });
    expect(rmCreate.status).toBe(201);
    expect(rmCreate.body.data.visibility).toBe('PUBLIC');
    expect(rmCreate.body.data.isFeatured).toBe(true);
    expect(rmCreate.body.data.moderationStatus).toBe('APPROVED');

    // Public catalog returns the featured roadmap first
    const publicList = await request(app).get('/api/v1/roadmaps/public');
    expect(publicList.status).toBe(200);
    expect(publicList.body.data.items[0].id).toBe(rmCreate.body.data.id);
    expect(publicList.body.data.items[0].isFeatured).toBe(true);
  });

  it('allows admin to create a public roadmap by pasting text for AI and edit a public roadmap with AI', async () => {
    const admin = await registerAndPromoteAdmin('admin_ai_rm');
    const learner = await registerRegularUser('learner_ai_rm');
    const { env: envObj } = await import('../src/config/env.js');
    const originalFetch = globalThis.fetch;
    const prevKey = envObj.geminiApiKey;

    try {
      envObj.geminiApiKey = 'test-gemini-key';

      const generatedDraft = {
        title: 'Backend Engineering Mastery',
        description: 'Structured from pasted backend curriculum.',
        category: 'Backend Engineering',
        difficulty: 'INTERMEDIATE',
        targetDurationDays: 45,
        dailyStudyMinutes: 90,
        sections: [
          {
            title: 'APIs & Databases',
            phaseLabel: 'Phase 1',
            description: 'Core HTTP and SQL foundations',
            topics: [
              {
                title: 'REST API Design',
                description: 'Status codes, pagination, and idempotency.',
                difficulty: 'INTERMEDIATE',
                priority: 'HIGH',
                estimatedMinutes: 90,
                prerequisites: ['HTTP Basics'],
                learningObjectives: ['Design clean REST endpoints'],
                subtopics: ['Resources', 'Versioning'],
                recommendedResources: [],
              },
            ],
          },
        ],
      };

      globalThis.fetch = vi.fn().mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: async () => ({
          candidates: [{ content: { parts: [{ text: JSON.stringify(generatedDraft) }] } }],
        }),
      }) as unknown as typeof fetch;

      // Non-admin cannot use admin AI roadmap endpoints
      const forbiddenGen = await request(app)
        .post('/api/v1/admin/roadmaps/ai/generate')
        .set('Cookie', learner.cookies)
        .set('X-CSRF-Token', learner.csrf)
        .send({ pastedRoadmap: 'Phase 1: REST API Design and SQL' });
      expect(forbiddenGen.status).toBe(403);

      // Admin generates a draft from pasted roadmap text
      const genRes = await request(app)
        .post('/api/v1/admin/roadmaps/ai/generate')
        .set('Cookie', admin.cookies)
        .set('X-CSRF-Token', admin.csrf)
        .send({
          pastedRoadmap: 'Phase 1: APIs & Databases\n- REST API Design\n- PostgreSQL Indexing',
          title: 'Backend Engineering Mastery',
        });
      expect(genRes.status).toBe(200);
      expect(genRes.body.data.draft.title).toBe('Backend Engineering Mastery');

      // Admin saves the AI-generated roadmap as PUBLIC + APPROVED
      const saveRes = await request(app)
        .post('/api/v1/admin/roadmaps/ai/save')
        .set('Cookie', admin.cookies)
        .set('X-CSRF-Token', admin.csrf)
        .send({ draft: genRes.body.data.draft, isFeatured: true });
      expect(saveRes.status).toBe(201);
      expect(saveRes.body.data.visibility).toBe('PUBLIC');
      expect(saveRes.body.data.moderationStatus).toBe('APPROVED');
      expect(saveRes.body.data.isFeatured).toBe(true);
      const roadmapId = saveRes.body.data.id as string;

      // Admin proposes an AI edit on the public roadmap
      const editProposal = {
        summary: 'Added Phase 2 on Caching & Queues',
        rationale: ['Included Redis caching and message queues for scale.'],
        proposedRoadmap: {
          ...generatedDraft,
          title: 'Backend Engineering Mastery (Updated)',
          sections: [
            ...generatedDraft.sections,
            {
              title: 'Scaling & Caching',
              phaseLabel: 'Phase 2',
              description: 'Caching and async jobs',
              topics: [
                {
                  title: 'Redis Caching Patterns',
                  description: 'Cache-aside and TTL invalidation.',
                  difficulty: 'ADVANCED',
                  priority: 'HIGH',
                  estimatedMinutes: 75,
                  prerequisites: ['REST API Design'],
                  learningObjectives: ['Apply cache-aside safely'],
                  subtopics: ['Cache-aside', 'Eviction'],
                  recommendedResources: [],
                },
              ],
            },
          ],
        },
      };

      const editJsonWithTrailingComma = JSON.stringify(editProposal).replace(
        '"recommendedResources":[]',
        '"recommendedResources":[],',
      );
      globalThis.fetch = vi
        .fn()
        .mockResolvedValueOnce({
          ok: true,
          status: 200,
          json: async () => ({
            candidates: [
              {
                finishReason: 'MAX_TOKENS',
                content: { parts: [{ text: '{"summary":"Truncated' }] },
              },
            ],
          }),
        })
        .mockResolvedValueOnce({
          ok: true,
          status: 200,
          json: async () => ({
            candidates: [
              {
                finishReason: 'STOP',
                content: {
                  parts: [
                    { thought: true, text: 'Let me think about the roadmap structure.' },
                    {
                      text: `Here is the updated roadmap:\n\`\`\`json\n${editJsonWithTrailingComma}\n\`\`\``,
                    },
                  ],
                },
              },
            ],
          }),
        }) as unknown as typeof fetch;

      const proposeRes = await request(app)
        .post(`/api/v1/admin/roadmaps/${roadmapId}/ai-edit`)
        .set('Cookie', admin.cookies)
        .set('X-CSRF-Token', admin.csrf)
        .send({
          instruction: 'Add a Phase 2 on Redis caching and queues',
          preset: 'ADD_MISSING_TOPICS',
        });
      expect(proposeRes.status).toBe(200);
      expect(proposeRes.body.data.proposal.summary).toContain('Caching');

      const beforeEdit = await request(app)
        .get(`/api/v1/admin/roadmaps/${roadmapId}`)
        .set('Cookie', admin.cookies);
      const preservedTopicId = beforeEdit.body.data.sections[0].topics[0].id as string;
      const currentTopic = await mockPrisma.topic.findUnique({
        where: { id: preservedTopicId },
      });
      await mockPrisma.topic.update({
        where: { id: preservedTopicId },
        data: {
          status: 'COMPLETED',
          actualMinutes: 45,
          notes: 'Keep my progress',
          subtopics: currentTopic.subtopics.map(
            (item: { title: string; completed: boolean }, index: number) => ({
              ...item,
              completed: index === 0,
            }),
          ),
        },
      });

      const addedResource = await request(app)
        .post(`/api/v1/admin/roadmaps/${roadmapId}/resources`)
        .set('Cookie', admin.cookies)
        .set('X-CSRF-Token', admin.csrf)
        .send({
          topicId: preservedTopicId,
          title: 'Existing docs',
          url: 'https://example.com/docs',
        });
      expect(addedResource.status).toBe(201);

      // Admin applies the AI edit
      const applyRes = await request(app)
        .put(`/api/v1/admin/roadmaps/${roadmapId}/ai-edit`)
        .set('Cookie', admin.cookies)
        .set('X-CSRF-Token', admin.csrf)
        .send({ proposedRoadmap: proposeRes.body.data.proposal.proposedRoadmap });
      expect(applyRes.status).toBe(200);
      expect(applyRes.body.data.title).toBe('Backend Engineering Mastery (Updated)');
      const preservedTopic = await mockPrisma.topic.findUnique({
        where: { id: preservedTopicId },
      });
      expect(preservedTopic.status).toBe('COMPLETED');
      expect(preservedTopic.actualMinutes).toBe(45);
      expect(preservedTopic.notes).toBe('Keep my progress');
      expect(preservedTopic.subtopics[0].completed).toBe(true);

      // Inspect updated roadmap detail
      const detailRes = await request(app)
        .get(`/api/v1/admin/roadmaps/${roadmapId}`)
        .set('Cookie', admin.cookies);
      expect(detailRes.status).toBe(200);
      expect(detailRes.body.data.sections).toHaveLength(2);
      expect(detailRes.body.data.sections[1].topics[0].title).toBe('Redis Caching Patterns');
      expect(detailRes.body.data.sections[0].topics[0].resources).toEqual(
        expect.arrayContaining([expect.objectContaining({ title: 'Existing docs' })]),
      );

      const replacement = structuredClone(proposeRes.body.data.proposal.proposedRoadmap);
      replacement.sections[0].topics[0].recommendedResources = [
        {
          title: 'New docs',
          url: 'https://example.com/new',
          type: 'DOCUMENTATION',
          description: '',
        },
      ];
      const replaceRes = await request(app)
        .put(`/api/v1/admin/roadmaps/${roadmapId}/ai-edit`)
        .set('Cookie', admin.cookies)
        .set('X-CSRF-Token', admin.csrf)
        .send({ proposedRoadmap: replacement });
      expect(replaceRes.status).toBe(200);
      const replacedDetail = await request(app)
        .get(`/api/v1/admin/roadmaps/${roadmapId}`)
        .set('Cookie', admin.cookies);
      expect(replacedDetail.body.data.sections[0].topics[0].resources).toEqual([
        expect.objectContaining({ title: 'New docs' }),
      ]);

      const clearRes = await request(app)
        .put(`/api/v1/admin/roadmaps/${roadmapId}`)
        .set('Cookie', admin.cookies)
        .set('X-CSRF-Token', admin.csrf)
        .send({ roadmap: proposeRes.body.data.proposal.proposedRoadmap });
      expect(clearRes.status).toBe(200);
      const clearedDetail = await request(app)
        .get(`/api/v1/admin/roadmaps/${roadmapId}`)
        .set('Cookie', admin.cookies);
      expect(clearedDetail.body.data.sections[0].topics[0].resources).toEqual([]);

      const archiveRes = await request(app)
        .patch(`/api/v1/admin/roadmaps/${roadmapId}/moderation`)
        .set('Cookie', admin.cookies)
        .set('X-CSRF-Token', admin.csrf)
        .send({ status: 'ARCHIVED' });
      expect(archiveRes.status).toBe(200);
      const publicRoadmaps = await request(app).get('/api/v1/roadmaps/public');
      expect(
        publicRoadmaps.body.data.items.some((item: { id: string }) => item.id === roadmapId),
      ).toBe(false);

      // Audit log recorded ROADMAP_AI_EDITED
      const auditRes = await request(app)
        .get('/api/v1/admin/audit-logs')
        .set('Cookie', admin.cookies);
      const actions = auditRes.body.data.items.map((i: { action: string }) => i.action);
      expect(actions).toContain('ROADMAP_AI_EDITED');
    } finally {
      globalThis.fetch = originalFetch;
      envObj.geminiApiKey = prevKey;
    }
  });

  it('allows admin to manually edit any public roadmap with phases and topics', async () => {
    const admin = await registerRegularUser('admin_manual_edit');
    await mockPrisma.user.update({ where: { id: admin.userId }, data: { role: 'ADMIN' } });
    const learner = await registerRegularUser('learner_manual_edit');

    const createRes = await request(app)
      .post('/api/v1/admin/roadmaps')
      .set('Cookie', admin.cookies)
      .set('X-CSRF-Token', admin.csrf)
      .send({
        title: 'Original Public Roadmap',
        description: 'Initial description',
        category: 'Systems',
        difficulty: 'BEGINNER',
        visibility: 'PUBLIC',
        isFeatured: false,
        sections: [
          {
            title: 'Phase One',
            phaseLabel: 'Phase 1',
            topics: [{ title: 'Intro Topic', estimatedMinutes: 45 }],
          },
        ],
      });
    expect(createRes.status).toBe(201);
    const roadmapId = createRes.body.data.id;

    // Non-admin cannot manually edit via admin endpoint
    const forbiddenRes = await request(app)
      .put(`/api/v1/admin/roadmaps/${roadmapId}`)
      .set('Cookie', learner.cookies)
      .set('X-CSRF-Token', learner.csrf)
      .send({
        roadmap: {
          title: 'Hacked Title',
          description: '',
          category: 'Systems',
          difficulty: 'BEGINNER',
          targetDurationDays: 30,
          dailyStudyMinutes: 60,
          sections: [
            {
              title: 'Phase One',
              phaseLabel: 'Phase 1',
              description: '',
              topics: [
                {
                  title: 'Intro Topic',
                  description: '',
                  difficulty: 'BEGINNER',
                  priority: 'MEDIUM',
                  estimatedMinutes: 45,
                  prerequisites: [],
                  learningObjectives: [],
                  subtopics: [],
                  recommendedResources: [],
                },
              ],
            },
          ],
        },
      });
    expect(forbiddenRes.status).toBe(403);

    // Admin manually edits title, difficulty, visibility, featured, and phases/topics
    const updateRes = await request(app)
      .put(`/api/v1/admin/roadmaps/${roadmapId}`)
      .set('Cookie', admin.cookies)
      .set('X-CSRF-Token', admin.csrf)
      .send({
        visibility: 'PUBLIC',
        isFeatured: true,
        roadmap: {
          title: 'Updated Public Roadmap',
          description: 'Updated description',
          category: 'Distributed Systems',
          difficulty: 'INTERMEDIATE',
          targetDurationDays: 90,
          dailyStudyMinutes: 90,
          sections: [
            {
              title: 'Phase One Updated',
              phaseLabel: 'Phase 1',
              description: '',
              topics: [
                {
                  title: 'Intro Topic',
                  description: 'Enriched topic description',
                  difficulty: 'INTERMEDIATE',
                  priority: 'HIGH',
                  estimatedMinutes: 60,
                  prerequisites: [],
                  learningObjectives: ['Understand basics'],
                  subtopics: ['Subtopic A'],
                  recommendedResources: [],
                },
              ],
            },
            {
              title: 'Phase Two',
              phaseLabel: 'Phase 2',
              description: '',
              topics: [
                {
                  title: 'Consensus Algorithms',
                  description: 'Raft and Paxos',
                  difficulty: 'ADVANCED',
                  priority: 'CRITICAL',
                  estimatedMinutes: 120,
                  prerequisites: ['Intro Topic'],
                  learningObjectives: [],
                  subtopics: [],
                  recommendedResources: [],
                },
              ],
            },
          ],
        },
      });

    expect(updateRes.status).toBe(200);
    expect(updateRes.body.data.title).toBe('Updated Public Roadmap');
    expect(updateRes.body.data.difficulty).toBe('INTERMEDIATE');
    expect(updateRes.body.data.isFeatured).toBe(true);

    const detailRes = await request(app)
      .get(`/api/v1/admin/roadmaps/${roadmapId}`)
      .set('Cookie', admin.cookies);
    expect(detailRes.status).toBe(200);
    expect(detailRes.body.data.sections).toHaveLength(2);
    expect(detailRes.body.data.sections[1].topics[0].title).toBe('Consensus Algorithms');

    const auditRes = await request(app)
      .get('/api/v1/admin/audit-logs')
      .set('Cookie', admin.cookies);
    const actions = auditRes.body.data.items.map((i: { action: string }) => i.action);
    expect(actions).toContain('ROADMAP_MANUALLY_EDITED');
  });

  it('preserves resources on AI edits in the non-batch transaction path', async () => {
    const admin = await registerAndPromoteAdmin('admin_nobatch');
    const create = await request(app)
      .post('/api/v1/admin/roadmaps')
      .set('Cookie', admin.cookies)
      .set('X-CSRF-Token', admin.csrf)
      .send({
        title: 'Fallback Roadmap',
        category: 'Testing',
        difficulty: 'BEGINNER',
        visibility: 'PUBLIC',
        sections: [{ title: 'Phase One', topics: [{ title: 'Topic One', estimatedMinutes: 30 }] }],
      });
    expect(create.status).toBe(201);
    const id = create.body.data.id;
    const before = await request(app)
      .get(`/api/v1/admin/roadmaps/${id}`)
      .set('Cookie', admin.cookies);
    const topicId = before.body.data.sections[0].topics[0].id;
    const added = await request(app)
      .post(`/api/v1/admin/roadmaps/${id}/resources`)
      .set('Cookie', admin.cookies)
      .set('X-CSRF-Token', admin.csrf)
      .send({ topicId, title: 'Keep me', url: 'https://example.com/docs' });
    expect(added.status).toBe(201);

    const originalCreateMany = mockPrisma.section.createMany;
    mockPrisma.section.createMany = undefined;
    try {
      const applied = await request(app)
        .put(`/api/v1/admin/roadmaps/${id}/ai-edit`)
        .set('Cookie', admin.cookies)
        .set('X-CSRF-Token', admin.csrf)
        .send({
          proposedRoadmap: {
            title: 'Fallback Roadmap',
            description: '',
            category: 'Testing',
            difficulty: 'BEGINNER',
            targetDurationDays: 30,
            dailyStudyMinutes: 60,
            sections: [
              {
                title: 'Phase One',
                phaseLabel: 'Phase 1',
                description: '',
                topics: [
                  {
                    title: 'Topic One',
                    description: '',
                    difficulty: 'BEGINNER',
                    priority: 'MEDIUM',
                    estimatedMinutes: 30,
                    prerequisites: [],
                    learningObjectives: [],
                    subtopics: [],
                    recommendedResources: [],
                  },
                ],
              },
            ],
          },
        });
      expect(applied.status).toBe(200);
    } finally {
      mockPrisma.section.createMany = originalCreateMany;
    }
    const after = await request(app)
      .get(`/api/v1/admin/roadmaps/${id}`)
      .set('Cookie', admin.cookies);
    expect(after.body.data.sections[0].topics[0].resources).toEqual([
      expect.objectContaining({ title: 'Keep me' }),
    ]);
  });
});
