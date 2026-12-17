import request from 'supertest';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { createMockPrisma } from './helpers/mockPrisma.js';

const mockPrisma = createMockPrisma();
vi.mock('../src/db/prisma.js', () => ({
  prisma: mockPrisma,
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
  const reg = await request(app).post('/api/v1/auth/register').send({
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
  const reg = await request(app).post('/api/v1/auth/register').send({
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
});
