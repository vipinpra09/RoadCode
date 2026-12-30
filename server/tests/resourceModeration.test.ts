import request from 'supertest';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { createMockPrisma } from './helpers/mockPrisma.js';

const mockPrisma = createMockPrisma();
vi.mock('../src/db/prisma.js', () => ({ prisma: mockPrisma }));

let app: ReturnType<(typeof import('../src/app.js'))['createApp']>;
let updateAdminResourceFn: (typeof import('../src/services/admin/resources.service.js'))['updateAdminResource'];

beforeAll(async () => {
  process.env.NODE_ENV = 'test';
  const mod = await import('../src/app.js');
  app = mod.createApp();
  const adminResMod = await import('../src/services/admin/resources.service.js');
  updateAdminResourceFn = adminResMod.updateAdminResource;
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
    userId: res.body.data.user.id as string,
  };
}

describe('Resource verification & moderation on material edits', () => {
  it('removes verified status and resets approved public resource to PENDING_REVIEW on URL or material change', async () => {
    const owner = await registerUser('ResOwner');
    const created = await request(app)
      .post('/api/v1/resources')
      .set('Cookie', owner.cookies)
      .set('X-CSRF-Token', owner.csrf)
      .send({
        title: 'React Docs',
        url: 'https://react.dev',
        description: 'Official docs',
        type: 'DOCUMENTATION',
        visibility: 'PUBLIC',
      });
    expect(created.status).toBe(201);
    const resourceId = created.body.data.id as string;

    await mockPrisma.resource.update({
      where: { id: resourceId },
      data: {
        verified: true,
        moderationStatus: 'APPROVED',
        moderationReason: 'Verified link',
        moderatedAt: new Date('2026-12-01T00:00:00.000Z'),
        moderatedById: 'admin-1',
      },
    });

    // Updating private notes alone does NOT remove verified/approved status
    const noteEdit = await request(app)
      .put(`/api/v1/resources/${resourceId}`)
      .set('Cookie', owner.cookies)
      .set('X-CSRF-Token', owner.csrf)
      .send({ notes: 'Chapter 1 is great' });
    expect(noteEdit.status).toBe(200);
    expect(noteEdit.body.data.verified).toBe(true);
    expect(noteEdit.body.data.moderationStatus).toBe('APPROVED');

    // No-op save with identical content preserves verified/approved status
    const noopEdit = await request(app)
      .put(`/api/v1/resources/${resourceId}`)
      .set('Cookie', owner.cookies)
      .set('X-CSRF-Token', owner.csrf)
      .send({ url: 'https://react.dev', title: 'React Docs' });
    expect(noopEdit.status).toBe(200);
    expect(noopEdit.body.data.verified).toBe(true);
    expect(noopEdit.body.data.moderationStatus).toBe('APPROVED');

    // Changing URL strips verified and sends back to PENDING_REVIEW
    const urlEdit = await request(app)
      .put(`/api/v1/resources/${resourceId}`)
      .set('Cookie', owner.cookies)
      .set('X-CSRF-Token', owner.csrf)
      .send({ url: 'https://example.org/different' });
    expect(urlEdit.status).toBe(200);
    expect(urlEdit.body.data.verified).toBe(false);
    expect(urlEdit.body.data.moderationStatus).toBe('PENDING_REVIEW');
    expect(urlEdit.body.data.moderationReason).toBe('');
    expect(urlEdit.body.data.moderatedAt).toBeNull();
    expect(urlEdit.body.data.moderatedById).toBeNull();

    // Changing title on an approved public resource also strips verified & requires review
    await mockPrisma.resource.update({
      where: { id: resourceId },
      data: { verified: true, moderationStatus: 'APPROVED', moderatedById: 'admin-1' },
    });
    const titleEdit = await request(app)
      .put(`/api/v1/resources/${resourceId}`)
      .set('Cookie', owner.cookies)
      .set('X-CSRF-Token', owner.csrf)
      .send({ title: 'Updated Title' });
    expect(titleEdit.status).toBe(200);
    expect(titleEdit.body.data.verified).toBe(false);
    expect(titleEdit.body.data.moderationStatus).toBe('PENDING_REVIEW');

    // Clearing URL to null also strips verified & requires review without crashing
    await mockPrisma.resource.update({
      where: { id: resourceId },
      data: { verified: true, moderationStatus: 'APPROVED', moderatedById: 'admin-1' },
    });
    const clearUrlEdit = await request(app)
      .put(`/api/v1/resources/${resourceId}`)
      .set('Cookie', owner.cookies)
      .set('X-CSRF-Token', owner.csrf)
      .send({ url: null });
    expect(clearUrlEdit.status).toBe(200);
    expect(clearUrlEdit.body.data.url).toBeNull();
    expect(clearUrlEdit.body.data.verified).toBe(false);
    expect(clearUrlEdit.body.data.moderationStatus).toBe('PENDING_REVIEW');
  });

  it('requires moderation when a public resource with NONE status is materially edited while moderation is enabled', async () => {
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

    const owner = await registerUser('ResModUser');
    const created = await request(app)
      .post('/api/v1/resources')
      .set('Cookie', owner.cookies)
      .set('X-CSRF-Token', owner.csrf)
      .send({
        title: 'MDN',
        url: 'https://developer.mozilla.org',
        visibility: 'PUBLIC',
      });
    const resourceId = created.body.data.id as string;
    const edited = await request(app)
      .put(`/api/v1/resources/${resourceId}`)
      .set('Cookie', owner.cookies)
      .set('X-CSRF-Token', owner.csrf)
      .send({ description: 'Material description update' });
    expect(edited.status).toBe(200);
    expect(edited.body.data.moderationStatus).toBe('PENDING_REVIEW');
  });

  it('clears verified on admin material edit unless admin explicitly sets verified: true', async () => {
    const owner = await registerUser('AdminEditUser');
    const resource = await mockPrisma.resource.create({
      data: {
        userId: owner.userId,
        title: 'Original',
        url: 'https://react.dev',
        description: 'Official',
        type: 'DOCUMENTATION',
        visibility: 'PUBLIC',
        verified: true,
        moderationStatus: 'APPROVED',
      },
    });

    const autoCleared = await updateAdminResourceFn(
      resource.id,
      { url: 'https://example.org/new' },
      'admin-1',
    );
    expect(autoCleared.verified).toBe(false);

    const explicitlyVerified = await updateAdminResourceFn(
      resource.id,
      { url: 'https://example.org/reviewed', verified: true },
      'admin-1',
    );
    expect(explicitlyVerified.verified).toBe(true);
  });
});
