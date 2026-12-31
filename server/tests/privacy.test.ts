import request from 'supertest';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { maskIndianPii } from '../src/utils/piiMasker.js';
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

async function registerWithConsent(username = 'dpdp_user') {
  const res = await request(app).post('/api/v1/auth/register').send({
    username,
    password: 'StrongPass123!',
    confirmPassword: 'StrongPass123!',
    consentAccepted: true,
    aiConsent: false,
    isAdultConfirmed: true,
  });

  const cookies = res.headers['set-cookie'] as unknown as string[];
  const csrfToken = res.body.data.csrfToken as string;
  return { cookies, csrfToken, userId: res.body.data.user.id as string };
}

describe('DPDP Act 2023 Compliance & Rights', () => {
  it('records immutable consent on registration and allows one-click grant/withdraw', async () => {
    const { cookies, csrfToken } = await registerWithConsent();

    const initial = await request(app)
      .get('/api/v1/privacy/consent')
      .set('Cookie', cookies)
      .set('X-CSRF-Token', csrfToken);

    expect(initial.status).toBe(200);
    expect(initial.body.data.current.CORE_ACCOUNT.granted).toBe(true);
    expect(initial.body.data.current.AI_PROCESSING.granted).toBe(false);
    expect(initial.body.data.history.length).toBe(2);

    const granted = await request(app)
      .put('/api/v1/privacy/consent')
      .set('Cookie', cookies)
      .set('X-CSRF-Token', csrfToken)
      .send({ purpose: 'AI_PROCESSING', granted: true });

    expect(granted.status).toBe(200);
    expect(granted.body.data.current.AI_PROCESSING.granted).toBe(true);
    expect(granted.body.data.history.length).toBe(3);

    const withdrawn = await request(app)
      .put('/api/v1/privacy/consent')
      .set('Cookie', cookies)
      .set('X-CSRF-Token', csrfToken)
      .send({ purpose: 'AI_PROCESSING', granted: false });

    expect(withdrawn.status).toBe(200);
    expect(withdrawn.body.data.current.AI_PROCESSING.granted).toBe(false);
    expect(withdrawn.body.data.history.length).toBe(4);
  });

  it('requires explicit age confirmation for unconfirmed accounts and keeps consent separate', async () => {
    const account = await registerWithConsent();
    await mockPrisma.user.update({ where: { id: account.userId }, data: { ageAttestation: null } });
    const send = () => request(app).post('/api/v1/privacy/age-confirmation').set('Cookie', account.cookies).set('X-CSRF-Token', account.csrfToken);
    const before = await request(app).put('/api/v1/privacy/consent').set('Cookie', account.cookies).set('X-CSRF-Token', account.csrfToken).send({ purpose: 'AI_PROCESSING', granted: true });
    expect(before.status).toBe(403);
    expect((await send().send({ confirmed: false })).status).toBe(400);
    expect((await send().send({ confirmed: true, userId: account.userId })).status).toBe(400);
    expect((await request(app).post('/api/v1/privacy/age-confirmation').send({ confirmed: true })).status).toBe(401);
    expect((await request(app).post('/api/v1/privacy/age-confirmation').set('Cookie', account.cookies).send({ confirmed: true })).status).toBe(403);
    const confirmed = await send().send({ confirmed: true });
    expect(confirmed.status).toBe(200);
    expect(confirmed.body.data.ageAttestation).toBe('ADULT');
    expect(confirmed.body.data.current.AI_PROCESSING.granted).toBe(false);
    expect((await mockPrisma.user.findUnique({ where: { id: account.userId } })).ageConfirmedAt).toBeTruthy();
    expect((await send().send({ confirmed: true })).status).toBe(200);
    expect((await request(app).put('/api/v1/privacy/consent').set('Cookie', account.cookies).set('X-CSRF-Token', account.csrfToken).send({ purpose: 'AI_PROCESSING', granted: true })).status).toBe(200);
    expect((await request(app).put('/api/v1/privacy/consent').set('Cookie', account.cookies).set('X-CSRF-Token', account.csrfToken).send({ purpose: 'AI_PROCESSING', granted: false })).status).toBe(200);
    await mockPrisma.user.update({ where: { id: account.userId }, data: { ageAttestation: 'MINOR' } });
    expect((await send().send({ confirmed: true })).status).toBe(403);
  });

  it('exports structured personal data under Section 11 without exposing passwordHash', async () => {
    const owner = await registerWithConsent('export_user');
    const other = await registerWithConsent('other_export_user');

    // Create a roadmap & attachment for owner, and one for another user
    const ownerRm = await request(app)
      .post('/api/v1/roadmaps')
      .set('Cookie', owner.cookies)
      .set('X-CSRF-Token', owner.csrfToken)
      .send({ title: 'Owner Roadmap', category: 'CS' });
    const otherRm = await request(app)
      .post('/api/v1/roadmaps')
      .set('Cookie', other.cookies)
      .set('X-CSRF-Token', other.csrfToken)
      .send({ title: 'Other Roadmap', category: 'CS' });

    await mockPrisma.roadmapAttachment.create({
      data: {
        roadmapId: ownerRm.body.data.id,
        userId: owner.userId,
        fileName: 'syllabus.pdf',
        fileType: 'pdf',
        mimeType: 'application/pdf',
        sizeBytes: 128,
        data: Buffer.from('%PDF-1.4\n'),
      },
    });
    await mockPrisma.roadmapAttachment.create({
      data: {
        roadmapId: otherRm.body.data.id,
        userId: other.userId,
        fileName: 'private-other.pdf',
        fileType: 'pdf',
        mimeType: 'application/pdf',
        sizeBytes: 64,
        data: Buffer.from('%PDF-1.4\n'),
      },
    });
    await mockPrisma.note.create({
      data: {
        userId: owner.userId,
        roadmapId: ownerRm.body.data.id,
        title: 'Owner Notes',
        description: 'Revision PDF',
        category: 'CS',
        fileName: 'notes.pdf',
        fileKey: 'owner-note-key',
        fileUrl: 'https://utfs.io/f/owner-note-key',
        mimeType: 'application/pdf',
        sizeBytes: 512,
        visibility: 'PRIVATE',
      },
    });

    const res = await request(app)
      .get('/api/v1/privacy/export')
      .set('Cookie', owner.cookies)
      .set('X-CSRF-Token', owner.csrfToken);

    expect(res.status).toBe(200);
    expect(res.body.data.exportVersion).toBe('2.1');
    expect(res.body.data.dpdpaSection).toContain('Section 11');
    expect(res.body.data.personalData.account.username).toBe('export_user');
    expect(res.body.data.personalData.account.passwordHash).toBeUndefined();
    expect(Array.isArray(res.body.data.personalData.consentRecords)).toBe(true);
    expect(res.body.data.personalData.roadmapAttachments).toHaveLength(1);
    expect(res.body.data.personalData.roadmapAttachments[0].fileName).toBe('syllabus.pdf');
    expect(res.body.data.personalData.roadmapAttachments[0].data).toBeUndefined();
    expect(res.body.data.personalData.roadmapAttachments[0].downloadPath).toContain(
      ownerRm.body.data.id,
    );
    expect(res.body.data.personalData.notes).toHaveLength(1);
    expect(res.body.data.personalData.notes[0].title).toBe('Owner Notes');
    expect(Array.isArray(res.body.data.personalData.aiUsageLogs)).toBe(true);
    expect(res.body.data.personalData.sessions).toHaveLength(1);
    expect(res.body.data.personalData.sessions[0]).not.toHaveProperty('tokenHash');
  });

  it('supports Section 14 nominee management and Section 13 grievance submission', async () => {
    const { cookies, csrfToken } = await registerWithConsent('rights_user');

    const nomRes = await request(app)
      .put('/api/v1/privacy/nominee')
      .set('Cookie', cookies)
      .set('X-CSRF-Token', csrfToken)
      .send({
        nomineeName: 'Aarav Sharma',
        relationship: 'Sibling',
        contactInfo: 'aarav@example.com',
      });

    expect(nomRes.status).toBe(200);
    expect(nomRes.body.data.nominee.nomineeName).toBe('Aarav Sharma');

    const grvRes = await request(app)
      .post('/api/v1/privacy/grievances')
      .set('Cookie', cookies)
      .set('X-CSRF-Token', csrfToken)
      .send({
        category: 'ACCESS',
        subject: 'Question about AI prompt retention',
        description: 'Please confirm how long chat conversations are retained.',
      });

    expect(grvRes.status).toBe(201);
    expect(grvRes.body.data.ticket.referenceCode).toMatch(/^DPDP-GRV-/);
    expect(grvRes.body.data.ticket.status).toBe('ACKNOWLEDGED');
  });

  it('erases user account and cascades deletion under Section 12', async () => {
    const { cookies, csrfToken } = await registerWithConsent('erase_user');

    const badPass = await request(app)
      .delete('/api/v1/privacy/account')
      .set('Cookie', cookies)
      .set('X-CSRF-Token', csrfToken)
      .send({ currentPassword: 'WrongPassword1!', confirmationText: 'DELETE' });

    expect(badPass.status).toBe(401);

    const ok = await request(app)
      .delete('/api/v1/privacy/account')
      .set('Cookie', cookies)
      .set('X-CSRF-Token', csrfToken)
      .send({ currentPassword: 'StrongPass123!', confirmationText: 'DELETE' });

    expect(ok.status).toBe(200);
    expect(ok.body.data.erased).toBe(true);
    expect(ok.body.data.scope).toEqual({
      roadcodeDataDeleted: true,
      storageFilesQueuedForDeletion: 0,
      clerkIdentityStatus: 'not_linked',
      auditLogsRetainedAnonymized: true,
    });

    const me = await request(app).get('/api/v1/auth/me').set('Cookie', cookies);
    expect(me.status).toBe(401);
  });

  it('queues owned remote storage file keys for deletion on account erasure', async () => {
    const { cookies, csrfToken, userId } = await registerWithConsent('erase_files_user');
    const rm = await request(app)
      .post('/api/v1/roadmaps')
      .set('Cookie', cookies)
      .set('X-CSRF-Token', csrfToken)
      .send({ title: 'RM', category: 'CS' });
    await mockPrisma.note.create({
      data: {
        userId,
        title: 'N',
        category: 'CS',
        fileName: 'n.pdf',
        fileKey: 'note-key-1',
        fileUrl: 'https://utfs.io/f/note-key-1',
        mimeType: 'application/pdf',
        sizeBytes: 10,
        visibility: 'PRIVATE',
      },
    });
    await mockPrisma.companyPack.create({
      data: {
        userId,
        company: 'Acme',
        companySlug: 'acme',
        title: 'P',
        fileName: 'p.pdf',
        fileKey: 'pack-key-1',
        fileUrl: 'https://utfs.io/f/pack-key-1',
        mimeType: 'application/pdf',
        sizeBytes: 10,
        visibility: 'PRIVATE',
      },
    });
    await mockPrisma.roadmapAttachment.create({
      data: {
        roadmapId: rm.body.data.id,
        userId,
        fileName: 'sheet.xlsx',
        fileType: 'xlsx',
        mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        sizeBytes: 10,
        fileKey: 'att-key-1',
        fileUrl: 'https://utfs.io/f/att-key-1',
      },
    });

    const ok = await request(app)
      .delete('/api/v1/privacy/account')
      .set('Cookie', cookies)
      .set('X-CSRF-Token', csrfToken)
      .send({ currentPassword: 'StrongPass123!', confirmationText: 'DELETE' });

    expect(ok.status).toBe(200);
    expect(ok.body.data.scope.storageFilesQueuedForDeletion).toBe(3);
    const queued = await mockPrisma.storageCleanupJob.findMany({ where: { action: 'DELETE' } });
    expect(queued.map((j: { fileKey: string }) => j.fileKey).sort()).toEqual([
      'att-key-1',
      'note-key-1',
      'pack-key-1',
    ]);
  });

  it('masks Indian PII (Aadhaar, PAN, UPI, phone, email, IFSC) before outbound AI calls', () => {
    const raw =
      'My Aadhaar is 2345 6789 0123, PAN ABCDE1234F, UPI user@okicici and alt@sbi, phone +919876543210, email test@example.com, IFSC HDFC0001234';
    const result = maskIndianPii(raw);

    expect(result.maskedText).not.toContain('2345 6789 0123');
    expect(result.maskedText).not.toContain('ABCDE1234F');
    expect(result.maskedText).not.toContain('user@okicici');
    expect(result.maskedText).not.toContain('alt@sbi');
    expect(result.maskedText).not.toContain('9876543210');
    expect(result.maskedText).not.toContain('test@example.com');
    expect(result.maskedText).not.toContain('HDFC0001234');
    expect(result.redactedTypes).toEqual(
      expect.arrayContaining(['AADHAAR', 'PAN', 'IFSC', 'UPI', 'EMAIL', 'PHONE_IN']),
    );
  });

  it('uses a single-use guardian token and blocks AI consent for minor accounts', async () => {
    const guardian = await registerWithConsent('guardian_adult');

    const tokenRes = await request(app)
      .post('/api/v1/privacy/parental-consent')
      .set('Cookie', guardian.cookies)
      .set('X-CSRF-Token', guardian.csrfToken)
      .send({ minorUsername: 'minor_learner' });
    expect(tokenRes.status).toBe(201);
    const parentalConsentToken = tokenRes.body.data.parentalConsentToken;

    const minorReg = await request(app).post('/api/v1/auth/register').send({
      username: 'minor_learner',
      password: 'StrongPass123!',
      confirmPassword: 'StrongPass123!',
      consentAccepted: true,
      isAdultConfirmed: false,
      parentalConsentToken,
    });
    expect(minorReg.status).toBe(201);

    const minorCookies = minorReg.headers['set-cookie'] as unknown as string[];
    const minorCsrf = minorReg.body.data.csrfToken as string;

    // Minor has AI_PROCESSING=false by default, so AI calls must be blocked with 403
    const aiBlocked = await request(app)
      .post('/api/v1/ai/generate-roadmap')
      .set('Cookie', minorCookies)
      .set('X-CSRF-Token', minorCsrf)
      .send({ prompt: 'Learn TypeScript' });
    expect(aiBlocked.status).toBe(403);
    expect(aiBlocked.body.error.code).toBe('MINOR_AI_RESTRICTED');

    const enable = await request(app).put('/api/v1/privacy/consent')
      .set('Cookie', minorCookies)
      .set('X-CSRF-Token', minorCsrf)
      .send({ purpose: 'AI_PROCESSING', granted: true });
    expect(enable.status).toBe(403);
    expect(enable.body.error.code).toBe('MINOR_AI_RESTRICTED');

    // Core account consent cannot be withdrawn without account erasure
    const coreWithdraw = await request(app)
      .put('/api/v1/privacy/consent')
      .set('Cookie', guardian.cookies)
      .set('X-CSRF-Token', guardian.csrfToken)
      .send({ purpose: 'CORE_ACCOUNT', granted: false });
    expect(coreWithdraw.status).toBe(400);
  });

  it('discloses TinyFish Search API and uses centralized verified contact details', async () => {
    const { PRIVACY_CONTACT } = await import('@roadcode/shared');
    const { cookies, csrfToken } = await registerWithConsent('disclosure_user');

    const exportRes = await request(app)
      .get('/api/v1/privacy/export')
      .set('Cookie', cookies)
      .set('X-CSRF-Token', csrfToken);

    expect(exportRes.status).toBe(200);
    expect(exportRes.body.data.dataFiduciary.email).toBe(PRIVACY_CONTACT.email);
    expect(exportRes.body.data.dataFiduciary.email).toBe('roadcode.support@gmail.com');

    const aiPurpose = exportRes.body.data.processingSummary.purposes.find(
      (p: { purpose: string }) => p.purpose === 'AI_PROCESSING',
    );
    expect(aiPurpose.processor).toContain('Google Gemini API');
    expect(aiPurpose.processor).toContain('TinyFish Search API');
    expect(aiPurpose.fields.join(' ')).toContain('TinyFish');

    const grvList = await request(app)
      .get('/api/v1/privacy/grievances')
      .set('Cookie', cookies)
      .set('X-CSRF-Token', csrfToken);
    expect(grvList.status).toBe(200);
    expect(grvList.body.data.officer.email).toBe(PRIVACY_CONTACT.email);
  });
});
