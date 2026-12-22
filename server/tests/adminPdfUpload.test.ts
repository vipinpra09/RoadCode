import request from 'supertest';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { createMockPrisma } from './helpers/mockPrisma.js';

const mockPrisma = createMockPrisma();
const mockUploadFiles = vi.fn();
const mockDeleteFiles = vi.fn();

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
  envObj.uploadthingAllowAclOverride = false;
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

describe('Admin UploadThing PDF Note Uploads', () => {
  it('enforces ADMIN role and reports UploadThing configuration status', async () => {
    const user = await registerUser('RegularLearner', 'USER');
    const admin = await registerUser('AdminUploader', 'ADMIN');

    const userStatus = await request(app)
      .get('/api/v1/admin/resources/uploadthing-status')
      .set('Cookie', user.cookies);
    expect(userStatus.status).toBe(403);

    const adminStatus = await request(app)
      .get('/api/v1/admin/resources/uploadthing-status')
      .set('Cookie', admin.cookies);
    expect(adminStatus.status).toBe(200);
    expect(adminStatus.body.data.configured).toBe(true);

    envObj.uploadthingToken = '';
    const unconfiguredStatus = await request(app)
      .get('/api/v1/admin/resources/uploadthing-status')
      .set('Cookie', admin.cookies);
    expect(unconfiguredStatus.status).toBe(200);
    expect(unconfiguredStatus.body.data.configured).toBe(false);
  });

  it('validates PDF file presence, extension, magic bytes, and token configuration', async () => {
    const admin = await registerUser('AdminValidator', 'ADMIN');

    const missingFile = await request(app)
      .post('/api/v1/admin/resources/upload-pdf')
      .set('Cookie', admin.cookies)
      .set('X-CSRF-Token', admin.csrf);
    expect(missingFile.status).toBe(400);
    expect(missingFile.body.error.code).toBe('FILE_REQUIRED');

    const badExt = await request(app)
      .post('/api/v1/admin/resources/upload-pdf')
      .set('Cookie', admin.cookies)
      .set('X-CSRF-Token', admin.csrf)
      .attach('file', Buffer.from('hello'), 'notes.txt');
    expect(badExt.status).toBe(400);
    expect(badExt.body.error.code).toBe('UNSUPPORTED_FILE_TYPE');

    const fakePdf = await request(app)
      .post('/api/v1/admin/resources/upload-pdf')
      .set('Cookie', admin.cookies)
      .set('X-CSRF-Token', admin.csrf)
      .attach('file', Buffer.from('not a real pdf'), 'spoofed.pdf');
    expect(fakePdf.status).toBe(400);
    expect(fakePdf.body.error.code).toBe('UNSUPPORTED_OR_CORRUPTED_FILE');

    envObj.uploadthingToken = '';
    const noToken = await request(app)
      .post('/api/v1/admin/resources/upload-pdf')
      .set('Cookie', admin.cookies)
      .set('X-CSRF-Token', admin.csrf)
      .attach('file', makePdfBuffer(), 'dsa-notes.pdf');
    expect(noToken.status).toBe(503);
    expect(noToken.body.error.code).toBe('UPLOADTHING_NOT_CONFIGURED');
    expect(mockUploadFiles).not.toHaveBeenCalled();
  });

  it('uploads PDF to UploadThing, exposes it publicly for download, and deletes remote file on removal', async () => {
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
      .post('/api/v1/admin/resources/upload-pdf')
      .set('Cookie', admin.cookies)
      .set('X-CSRF-Token', admin.csrf)
      .field('title', 'DSA Complete Notes')
      .field('description', 'All patterns and complexity tables')
      .field('visibility', 'PUBLIC')
      .field('verified', 'true')
      .attach('file', makePdfBuffer(), 'dsa-notes.pdf');

    expect(uploadRes.status).toBe(201);
    expect(uploadRes.body.data.url).toBe(ufsUrl);
    expect(uploadRes.body.data.visibility).toBe('PUBLIC');
    expect(uploadRes.body.data.verified).toBe(true);
    expect(mockUploadFiles).toHaveBeenCalledTimes(1);
    expect(mockUploadFiles.mock.calls[0][1]).toEqual({ contentDisposition: 'attachment' });

    // Unauthenticated visitors can see the PDF note via /api/v1/resources/public
    const publicList = await request(app).get('/api/v1/resources/public');
    expect(publicList.status).toBe(200);
    const created = publicList.body.data.find(
      (item: { id: string }) => item.id === uploadRes.body.data.id,
    );
    expect(created).toBeTruthy();
    expect(created.url).toBe(ufsUrl);

    // Deleting from admin also removes the remote file from UploadThing
    const delRes = await request(app)
      .delete(`/api/v1/admin/resources/${uploadRes.body.data.id}`)
      .set('Cookie', admin.cookies)
      .set('X-CSRF-Token', admin.csrf);
    expect(delRes.status).toBe(200);
    expect(mockDeleteFiles).toHaveBeenCalledWith(fileKey);
  });
});
