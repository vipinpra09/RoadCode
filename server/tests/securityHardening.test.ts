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
  vi.restoreAllMocks();
});

describe('Security hardening regressions', () => {
  const sampleUuid = '11111111-1111-4111-8111-111111111111';

  it('rejects untrusted Origin on public download-count POST endpoints', async () => {
    const noteRes = await request(app)
      .post(`/api/v1/notes/public/${sampleUuid}/download`)
      .set('Origin', 'https://evil.example');
    expect(noteRes.status).toBe(403);
    expect(noteRes.body?.error?.code).toBe('UNTRUSTED_ORIGIN');

    const packRes = await request(app)
      .post(`/api/v1/company-packs/public/${sampleUuid}/download`)
      .set('Origin', 'https://evil.example');
    expect(packRes.status).toBe(403);
    expect(packRes.body?.error?.code).toBe('UNTRUSTED_ORIGIN');
  });

  it('rejects untrusted Origin on POST /api/v1/auth/change-password', async () => {
    const res = await request(app)
      .post('/api/v1/auth/change-password')
      .set('Origin', 'https://evil.example')
      .send({ currentPassword: 'old', newPassword: 'NewStrongPassword123!' });
    expect(res.status).toBe(403);
    expect(res.body?.error?.code).toBe('UNTRUSTED_ORIGIN');
  });

  it('blocks open-redirect fileUrls on note and company pack GET downloads', async () => {
    vi.spyOn(mockPrisma.note, 'findFirst').mockResolvedValue({
      fileUrl: 'https://evil.example/phishing.pdf',
    } as never);
    const noteRes = await request(app).get(`/api/v1/notes/public/${sampleUuid}/download`);
    expect(noteRes.status).toBe(502);
    expect(noteRes.body?.error?.code).toBe('INVALID_DOWNLOAD_URL');

    vi.spyOn(mockPrisma.companyPack, 'findFirst').mockResolvedValue({
      fileUrl: 'https://evil.example/phishing.pdf',
    } as never);
    const packRes = await request(app).get(`/api/v1/company-packs/public/${sampleUuid}/download`);
    expect(packRes.status).toBe(502);
    expect(packRes.body?.error?.code).toBe('INVALID_DOWNLOAD_URL');
  });

  it('allows valid UploadThing HTTPS redirects on GET downloads', async () => {
    const utUrl = 'https://eswzkmmeaj.ufs.sh/f/valid-file-key.pdf';
    vi.spyOn(mockPrisma.note, 'findFirst').mockResolvedValue({
      fileUrl: utUrl,
    } as never);
    const noteRes = await request(app).get(`/api/v1/notes/public/${sampleUuid}/download`);
    expect(noteRes.status).toBe(302);
    expect(noteRes.headers.location).toBe(utUrl);
  });

  it('filters unmoderated/archived roadmaps out of sitemap.xml', async () => {
    const findManySpy = vi.spyOn(mockPrisma.roadmap, 'findMany').mockResolvedValue([]);
    vi.spyOn(mockPrisma.note, 'findMany').mockResolvedValue([]);
    vi.spyOn(mockPrisma.companyPack, 'findMany').mockResolvedValue([]);

    const res = await request(app).get('/sitemap.xml');
    expect(res.status).toBe(200);
    expect(res.text).toContain('/garden');
    expect(res.text).toContain('/bamboo-run');
    expect(findManySpy).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          visibility: 'PUBLIC',
          moderationStatus: { in: ['NONE', 'APPROVED'] },
          status: { in: ['ACTIVE', 'COMPLETED', 'PAUSED'] },
        },
      }),
    );
  });
});
