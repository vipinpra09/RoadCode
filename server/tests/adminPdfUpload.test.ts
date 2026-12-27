import request from 'supertest';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { createMockPrisma } from './helpers/mockPrisma.js';

const mockPrisma = createMockPrisma();
const mockUploadFiles = vi.fn();
const mockDeleteFiles = vi.fn();
const mockUpdateAcl = vi.fn();

vi.mock('../src/db/prisma.js', () => ({
  prisma: mockPrisma,
  ensureRemediationSchema: async () => undefined,
}));

vi.mock('uploadthing/server', () => ({
  UTFile: class MockUTFile extends Blob {
    name: string;
    constructor(parts: BlobPart[], name: string, options?: BlobPropertyBag) {
      super(parts, options);
      this.name = name;
    }
  },
  UTApi: class MockUTApi {
    uploadFiles = mockUploadFiles;
    deleteFiles = mockDeleteFiles;
    updateACL = mockUpdateAcl;
  },
}));

let app: ReturnType<(typeof import('../src/app.js'))['createApp']>;
let envObj: (typeof import('../src/config/env.js'))['env'];

beforeAll(async () => {
  process.env.NODE_ENV = 'test';
  const envMod = await import('../src/config/env.js');
  envObj = envMod.env;
  const mod = await import('../src/app.js');
  app = mod.createApp();
});

beforeEach(() => {
  mockPrisma.reset();
  mockUploadFiles.mockReset();
  mockDeleteFiles.mockReset();
  envObj.uploadthingToken = 'ut-test-token';
  mockUpdateAcl.mockReset().mockResolvedValue({ success: true });
});

async function registerUser(username: string, role: 'USER' | 'ADMIN' = 'USER') {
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
  if (role === 'ADMIN') {
    await mockPrisma.user.update({ where: { id: userId }, data: { role: 'ADMIN' } });
  }
  return {
    userId,
    cookies: reg.headers['set-cookie'] as unknown as string[],
    csrf: reg.body.data.csrfToken as string,
  };
}

function makePdfBuffer(): Buffer {
  return Buffer.from('%PDF-1.4\n1 0 obj\n<< /Type /Catalog >>\nendobj\n%%EOF\n', 'utf8');
}

describe('Admin Notes UploadThing PDF Uploads (separate from Resources)', () => {
  it('enforces ADMIN role and reports UploadThing configuration status', async () => {
    const user = await registerUser('RegularLearner', 'USER');
    const admin = await registerUser('AdminUploader', 'ADMIN');

    const userStatus = await request(app)
      .get('/api/v1/admin/notes/uploadthing-status')
      .set('Cookie', user.cookies);
    expect(userStatus.status).toBe(403);

    const adminStatus = await request(app)
      .get('/api/v1/admin/notes/uploadthing-status')
      .set('Cookie', admin.cookies);
    expect(adminStatus.status).toBe(200);
    expect(adminStatus.body.data.configured).toBe(true);

    envObj.uploadthingToken = '';
    const unconfiguredStatus = await request(app)
      .get('/api/v1/admin/notes/uploadthing-status')
      .set('Cookie', admin.cookies);
    expect(unconfiguredStatus.status).toBe(200);
    expect(unconfiguredStatus.body.data.configured).toBe(false);
  });

  it('validates PDF file presence, extension, magic bytes, and token configuration', async () => {
    const admin = await registerUser('AdminValidator', 'ADMIN');

    const missingFile = await request(app)
      .post('/api/v1/admin/notes/upload')
      .set('Cookie', admin.cookies)
      .set('X-CSRF-Token', admin.csrf);
    expect(missingFile.status).toBe(400);
    expect(missingFile.body.error.code).toBe('FILE_REQUIRED');

    const badExt = await request(app)
      .post('/api/v1/admin/notes/upload')
      .set('Cookie', admin.cookies)
      .set('X-CSRF-Token', admin.csrf)
      .attach('file', Buffer.from('hello'), 'notes.txt');
    expect(badExt.status).toBe(400);
    expect(badExt.body.error.code).toBe('UNSUPPORTED_FILE_TYPE');

    const fakePdf = await request(app)
      .post('/api/v1/admin/notes/upload')
      .set('Cookie', admin.cookies)
      .set('X-CSRF-Token', admin.csrf)
      .attach('file', Buffer.from('not a real pdf'), 'spoofed.pdf');
    expect(fakePdf.status).toBe(400);
    expect(fakePdf.body.error.code).toBe('UNSUPPORTED_OR_CORRUPTED_FILE');

    envObj.uploadthingToken = '';
    const noToken = await request(app)
      .post('/api/v1/admin/notes/upload')
      .set('Cookie', admin.cookies)
      .set('X-CSRF-Token', admin.csrf)
      .attach('file', makePdfBuffer(), 'dsa-notes.pdf');
    expect(noToken.status).toBe(503);
    expect(noToken.body.error.code).toBe('UPLOADTHING_NOT_CONFIGURED');
    expect(mockUploadFiles).not.toHaveBeenCalled();
  });

  it('retains a cleanup job when the storage provider fails after the upload starts', async () => {
    const admin = await registerUser('FailedUploader', 'ADMIN');
    mockUploadFiles.mockResolvedValue({ error: { message: 'Storage unavailable' } });
    const result = await request(app)
      .post('/api/v1/admin/notes/upload')
      .set('Cookie', admin.cookies)
      .set('X-CSRF-Token', admin.csrf)
      .attach('file', makePdfBuffer(), 'study.pdf');

    expect(result.status).toBe(502);
    expect(await mockPrisma.storageCleanupJob.count({ where: { action: 'STAGED' } })).toBe(1);
    expect(await mockPrisma.note.count()).toBe(0);
  });

  it('stores PDF in Notes (NOT Resources), supports visibility toggle and deletes the note record', async () => {
    const admin = await registerUser('AdminPublisher', 'ADMIN');
    const fileKey = 'abc123def456_dsa-notes.pdf';
    const ufsUrl = `https://myappid.ufs.sh/f/${fileKey}`;

    mockUploadFiles.mockResolvedValueOnce({
      data: {
        key: fileKey,
        ufsUrl,
        url: `https://utfs.io/f/${fileKey}`,
        name: 'dsa-notes.pdf',
        size: 512,
      },
      error: null,
    });
    mockDeleteFiles.mockResolvedValueOnce({ success: true, deletedCount: 1 });

    const uploadRes = await request(app)
      .post('/api/v1/admin/notes/upload')
      .set('Cookie', admin.cookies)
      .set('X-CSRF-Token', admin.csrf)
      .field('title', 'DSA Complete Notes')
      .field('category', 'DS')
      .field('description', 'All patterns and complexity tables')
      .field('visibility', 'PUBLIC')
      .attach('file', makePdfBuffer(), 'dsa-notes.pdf');

    expect(uploadRes.status).toBe(201);
    expect(uploadRes.body.data.fileUrl).toBe(`/api/v1/admin/notes/${uploadRes.body.data.id}/download`);
    expect(uploadRes.body.data.fileKey).toBe('');
    expect(uploadRes.body.data.category).toBe('DS');
    expect(uploadRes.body.data.visibility).toBe('PUBLIC');
    expect(mockUploadFiles).toHaveBeenCalledTimes(1);
    expect(mockUploadFiles.mock.calls[0][1]).toEqual({ contentDisposition: 'attachment', acl: 'private' });

    // Public Notes endpoint exposes it without authentication and supports category filter
    const publicNotes = await request(app).get('/api/v1/notes/public');
    expect(publicNotes.status).toBe(200);
    expect(
      publicNotes.body.data.some((note: { id: string }) => note.id === uploadRes.body.data.id),
    ).toBe(true);

    const dsFiltered = await request(app).get('/api/v1/notes/public?category=ds');
    expect(dsFiltered.status).toBe(200);
    expect(dsFiltered.body.data).toHaveLength(1);

    const coaFiltered = await request(app).get('/api/v1/notes/public?category=COA');
    expect(coaFiltered.status).toBe(200);
    expect(coaFiltered.body.data).toHaveLength(0);

    // Admin can recategorize note to COA
    const recatRes = await request(app)
      .patch(`/api/v1/admin/notes/${uploadRes.body.data.id}`)
      .set('Cookie', admin.cookies)
      .set('X-CSRF-Token', admin.csrf)
      .send({ category: 'COA' });
    expect(recatRes.status).toBe(200);
    expect(recatRes.body.data.category).toBe('COA');

    const coaAfterUpdate = await request(app).get('/api/v1/notes/public?category=COA');
    expect(coaAfterUpdate.body.data).toHaveLength(1);

    // Public Resources endpoint does NOT contain uploaded notes
    const publicResources = await request(app).get('/api/v1/resources/public');
    expect(publicResources.status).toBe(200);
    expect(
      publicResources.body.data.find((item: { url?: string }) => item.url === ufsUrl),
    ).toBeUndefined();

    // Admin can toggle note to PRIVATE, hiding it from /api/v1/notes/public
    const patchRes = await request(app)
      .patch(`/api/v1/admin/notes/${uploadRes.body.data.id}`)
      .set('Cookie', admin.cookies)
      .set('X-CSRF-Token', admin.csrf)
      .send({ visibility: 'PRIVATE' });
    expect(patchRes.status).toBe(200);
    expect(patchRes.body.data.visibility).toBe('PRIVATE');
    expect(mockUpdateAcl).toHaveBeenCalledWith(fileKey, 'private');

    const publicAfterHide = await request(app).get('/api/v1/notes/public');
    expect(
      publicAfterHide.body.data.some((note: { id: string }) => note.id === uploadRes.body.data.id),
    ).toBe(false);

    // The actual database migration queues storage deletion in the same transaction.
    const delRes = await request(app)
      .delete(`/api/v1/admin/notes/${uploadRes.body.data.id}`)
      .set('Cookie', admin.cookies)
      .set('X-CSRF-Token', admin.csrf);
    expect(delRes.status).toBe(200);
    expect(await mockPrisma.note.findUnique({ where: { id: uploadRes.body.data.id } })).toBeNull();
  });
});
