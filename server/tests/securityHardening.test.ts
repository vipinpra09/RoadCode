import request from 'supertest';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { createMockPrisma } from './helpers/mockPrisma.js';
import { addAdminRoadmapResourceSchema } from '../../shared/src/admin.js';

const mockPrisma = createMockPrisma();
vi.mock('../src/db/prisma.js', () => ({ prisma: mockPrisma }));

const mockSignedUrl = vi.hoisted(() => vi.fn());
vi.mock('../src/services/uploadthing.service.js', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../src/services/uploadthing.service.js')>()),
  getPrivateUploadThingUrl: mockSignedUrl,
}));

let app: ReturnType<(typeof import('../src/app.js'))['createApp']>;

beforeAll(async () => {
  process.env.NODE_ENV = 'test';
  const mod = await import('../src/app.js');
  app = mod.createApp();
});

beforeEach(() => {
  mockPrisma.reset();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  mockSignedUrl.mockReset();
});

describe('Security hardening regressions', () => {
  const sampleUuid = '11111111-1111-4111-8111-111111111111';

  it('accepts only HTTP(S) URLs for admin roadmap resources', () => {
    for (const url of ['javascript:alert(1)', 'data:text/html,hi', 'ftp://example.com/file']) {
      expect(addAdminRoadmapResourceSchema.safeParse({ title: 'Resource', url }).success, url).toBe(
        false,
      );
    }
    for (const url of ['https://example.com/docs', 'http://example.com/docs']) {
      expect(addAdminRoadmapResourceSchema.safeParse({ title: 'Resource', url }).success, url).toBe(
        true,
      );
    }
  });

  it('removes standalone download count POST endpoints', async () => {
    for (const catalog of ['notes', 'company-packs']) {
      const res = await request(app).post(`/api/v1/${catalog}/public/${sampleUuid}/download`);
      expect(res.status).toBe(404);
    }
  });

  it('returns client errors and no-store for invalid JSON bodies', async () => {
    const malformed = await request(app).post('/api/v1/auth/login').type('json').send('{');
    expect(malformed.status).toBe(400);
    expect(malformed.headers['cache-control']).toContain('no-store');
    expect(malformed.body.error.code).toBe('INVALID_JSON');
    const tooLarge = await request(app)
      .post('/api/v1/auth/login')
      .send({ value: 'x'.repeat(1024 * 1024) });
    expect(tooLarge.status).toBe(413);
  });

  it('rejects untrusted Origin on POST /api/v1/auth/change-password', async () => {
    const res = await request(app)
      .post('/api/v1/auth/change-password')
      .set('Origin', 'https://evil.example')
      .send({ currentPassword: 'old', newPassword: 'NewStrongPassword123!' });
    expect(res.status).toBe(403);
    expect(res.body?.error?.code).toBe('UNTRUSTED_ORIGIN');
  });

  const file = {
    fileKey: 'valid-key',
    fileName: 'study.pdf',
    mimeType: 'application/pdf',
    sizeBytes: 4,
  };

  async function registerTestUser(username: string) {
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
    return { cookies: reg.headers['set-cookie'] as unknown as string[] };
  }

  it('requires authentication on all resource and attachment downloads', async () => {
    const endpoints = [
      `/api/v1/notes/public/${sampleUuid}/download`,
      `/api/v1/study-material/public/${sampleUuid}/download`,
      `/api/v1/company-packs/public/${sampleUuid}/download`,
      `/api/v1/roadmaps/public/${sampleUuid}/attachments/${sampleUuid}/download`,
      '/resources/dsa/striver-a2z-dsa-sheet.xlsx',
      '/resources/dsa/dsa-patterns-cheatsheet.md',
    ];
    for (const endpoint of endpoints) {
      const res = await request(app).get(endpoint);
      expect(res.status, endpoint).toBe(401);
    }
  });

  it('serves embedded curated files to authenticated users and rejects unknown names', async () => {
    const { cookies } = await registerTestUser('CuratedDownloader');
    const ok = await request(app)
      .get('/resources/dsa/striver-a2z-dsa-sheet.xlsx')
      .set('Cookie', cookies);
    expect(ok.status).toBe(200);
    expect(ok.headers['cache-control']).toContain('no-store');
    expect(ok.headers['content-disposition']).toContain('attachment');
    expect(ok.headers['x-content-type-options']).toBe('nosniff');

    const curatedViaApi = await request(app)
      .get('/api/v1/notes/public/20000000-0000-4000-8000-000000000101/download')
      .set('Cookie', cookies);
    expect(curatedViaApi.status).toBe(200);
    expect(curatedViaApi.headers['content-disposition']).toContain('striver-a2z-dsa-sheet.xlsx');

    const missing = await request(app)
      .get('/resources/dsa/does-not-exist.xlsx')
      .set('Cookie', cookies);
    expect(missing.status).toBe(404);
  });

  it('rejects invalid storage URLs for authenticated note and company pack downloads', async () => {
    const { cookies } = await registerTestUser('InvalidUrlUser');
    mockSignedUrl.mockResolvedValue('https://evil.example/file.pdf');
    vi.spyOn(mockPrisma.note, 'findFirst').mockResolvedValue(file);
    vi.spyOn(mockPrisma.companyPack, 'findFirst').mockResolvedValue(file);
    for (const catalog of ['notes', 'company-packs']) {
      const res = await request(app)
        .get(`/api/v1/${catalog}/public/${sampleUuid}/download`)
        .set('Cookie', cookies);
      expect(res.status).toBe(502);
      expect(res.body.error.code).toBe('INVALID_DOWNLOAD_URL');
    }
  });

  it('records complete downloads and skips failed transfers and inline previews for authenticated users', async () => {
    const { cookies } = await registerTestUser('DownloadCounter');
    mockSignedUrl.mockResolvedValue('https://app.ufs.sh/f/valid-key');
    vi.spyOn(mockPrisma.note, 'findFirst').mockResolvedValue(file);
    const increment = vi.spyOn(mockPrisma.note, 'updateMany').mockResolvedValue({ count: 1 });
    const storage = vi
      .fn()
      .mockResolvedValueOnce(new Response(null, { status: 404 }))
      .mockResolvedValueOnce(new Response('%PDF'))
      .mockResolvedValueOnce(new Response('%PDF'));
    vi.stubGlobal('fetch', storage);

    const path = `/api/v1/notes/public/${sampleUuid}/download`;
    expect((await request(app).get(path).set('Cookie', cookies)).status).toBe(502);
    expect((await request(app).get(`${path}?inline=true`).set('Cookie', cookies)).status).toBe(200);
    expect(increment).not.toHaveBeenCalled();
    const download = await request(app).get(path).set('Cookie', cookies);
    expect(download.status).toBe(200);
    expect(download.headers['cache-control']).toContain('no-store');
    expect(download.headers['content-disposition']).toContain('attachment');
    expect(increment).toHaveBeenCalledTimes(1);
  });

  it('filters unmoderated/archived roadmaps out of sitemap.xml', async () => {
    const findManySpy = vi.spyOn(mockPrisma.roadmap, 'findMany').mockResolvedValue([]);
    vi.spyOn(mockPrisma.note, 'findMany').mockResolvedValue([]);
    vi.spyOn(mockPrisma.companyPack, 'findMany').mockResolvedValue([]);

    const res = await request(app).get('/sitemap.xml');
    expect(res.status).toBe(200);
    expect(res.text).toContain('/garden');
    expect(res.text).toContain('/bamboo-run');
    expect(res.text).toContain('/dsa-visualizer');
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
