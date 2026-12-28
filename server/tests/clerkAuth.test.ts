import crypto from 'node:crypto';
import request from 'supertest';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { sanitizeRedirectPath } from '@roadcode/shared';
import { createMockPrisma } from './helpers/mockPrisma.js';

const mockPrisma = createMockPrisma();
vi.mock('../src/db/prisma.js', () => ({ prisma: mockPrisma }));

const mockVerifyToken = vi.fn();
vi.mock('@clerk/backend', () => ({
  verifyToken: (...args: unknown[]) => mockVerifyToken(...args),
  createClerkClient: () => ({
    sessions: {
      getSession: vi.fn().mockResolvedValue({ status: 'active' }),
    },
  }),
}));

let app: ReturnType<(typeof import('../src/app.js'))['createApp']>;
let envModule: typeof import('../src/config/env.js');

const WEBHOOK_SECRET_RAW = crypto.randomBytes(32);
const WEBHOOK_SECRET = `whsec_${WEBHOOK_SECRET_RAW.toString('base64')}`;

function signWebhookPayload(
  body: string,
  opts: { id?: string; timestamp?: number; secret?: Buffer } = {},
) {
  const id = opts.id ?? `msg_${crypto.randomUUID()}`;
  const timestamp = opts.timestamp ?? Math.floor(Date.now() / 1000);
  const key = opts.secret ?? WEBHOOK_SECRET_RAW;
  const sig = crypto
    .createHmac('sha256', key)
    .update(`${id}.${timestamp}.${body}`)
    .digest('base64');
  return {
    'svix-id': id,
    'svix-timestamp': String(timestamp),
    'svix-signature': `v1,${sig}`,
  };
}

function mockClerkJwt(sub: string, sid = 'sess_clerk_1') {
  mockVerifyToken.mockResolvedValueOnce({
    sub,
    sid,
    iss: 'https://clerk.roadcode.test',
  });
  return 'header.payload.signature';
}

beforeAll(async () => {
  process.env.NODE_ENV = 'test';
  envModule = await import('../src/config/env.js');
  const mod = await import('../src/app.js');
  app = mod.createApp();
});

beforeEach(() => {
  mockPrisma.reset();
  mockVerifyToken.mockReset();
  envModule.env.clerkAuthEnabled = true;
  envModule.env.clerkPublishableKey = 'pk_test_fake';
  envModule.env.clerkSecretKey = 'sk_test_fake';
  envModule.env.clerkIssuer = '';
  envModule.env.clerkWebhookSigningSecret = WEBHOOK_SECRET;
});

afterEach(() => {
  envModule.env.clerkAuthEnabled = false;
  envModule.env.clerkPublishableKey = '';
  envModule.env.clerkSecretKey = '';
  envModule.env.clerkWebhookSigningSecret = '';
});

describe('Clerk Dual Authentication', () => {
  it('exposes only the public publishable key in /auth/config and never the secret key', async () => {
    const res = await request(app).get('/api/v1/auth/config');
    expect(res.status).toBe(200);
    expect(res.body.data).toEqual({
      clerkAuthEnabled: true,
      clerkConfigured: true,
      clerkPublishableKey: 'pk_test_fake',
    });
    expect(JSON.stringify(res.body)).not.toContain('sk_test_fake');

    envModule.env.clerkAuthEnabled = false;
    const offRes = await request(app).get('/api/v1/auth/config');
    expect(offRes.status).toBe(200);
    expect(offRes.body.data.clerkAuthEnabled).toBe(false);
    expect(offRes.body.data.clerkPublishableKey).toBeNull();
  });

  it('fails closed when CLERK_AUTH_ENABLED=true but server keys are missing', async () => {
    envModule.env.clerkPublishableKey = '';
    envModule.env.clerkSecretKey = '';
    envModule.env.clerkJwtKey = '';

    const res = await request(app).post('/api/v1/auth/login').send({
      username: 'ExistingUser',
      password: 'StrongPass123!',
    });

    expect(res.status).toBe(503);
    expect(res.body.error.code).toBe('CLERK_NOT_CONFIGURED');
  });

  it('requires Clerk verification after valid legacy password and keeps protected APIs denied during pending stage', async () => {
    const reg = await request(app).post('/api/v1/auth/register').send({
      username: 'LegacyUser',
      password: 'StrongPass123!',
      confirmPassword: 'StrongPass123!',
      consentAccepted: true,
      isAdultConfirmed: true,
    });
    expect(reg.status).toBe(201);
    const originalUserId = reg.body.data.user.id;

    // Login with valid password returns pending challenge and NO roadcode_session cookie
    const login = await request(app).post('/api/v1/auth/login').send({
      username: 'LegacyUser',
      password: 'StrongPass123!',
    });
    expect(login.status).toBe(200);
    expect(login.body.data.status).toBe('CLERK_VERIFICATION_REQUIRED');
    expect(login.body.data.alreadyLinked).toBe(false);

    const preauthCookies = login.headers['set-cookie'] as unknown as string[];
    expect(preauthCookies.some((c) => c.startsWith('roadcode_session='))).toBe(false);
    expect(preauthCookies.some((c) => c.startsWith('roadcode_preauth='))).toBe(true);
    expect(preauthCookies.some((c) => c.startsWith('roadcode_preauth_bind='))).toBe(true);

    // Protected route MUST be denied during pending challenge
    const meDuringPending = await request(app)
      .get('/api/v1/auth/me')
      .set('Cookie', preauthCookies);
    expect(meDuringPending.status).toBe(401);

    // Completing challenge with valid Clerk token links account and preserves original UUID
    const clerkToken = mockClerkJwt('user_clerk_legacy_1', 'sess_legacy_1');
    const verifyRes = await request(app)
      .post('/api/v1/auth/clerk/verify-challenge')
      .set('Cookie', preauthCookies)
      .set('Authorization', `Bearer ${clerkToken}`);

    expect(verifyRes.status).toBe(200);
    expect(verifyRes.body.data.linkedNow).toBe(true);
    expect(verifyRes.body.data.user.id).toBe(originalUserId);
    expect(verifyRes.body.data.user.clerkLinked).toBe(true);
    expect(verifyRes.body.data.user.authProvider).toBe('LEGACY_LINKED');

    // Replaying the same challenge MUST fail
    const replayToken = mockClerkJwt('user_clerk_legacy_1', 'sess_legacy_2');
    const replayRes = await request(app)
      .post('/api/v1/auth/clerk/verify-challenge')
      .set('Cookie', preauthCookies)
      .set('Authorization', `Bearer ${replayToken}`);
    expect(replayRes.status).toBe(401);

    // Subsequent password login with a DIFFERENT Clerk user MUST fail and never overwrite link
    const secondLogin = await request(app).post('/api/v1/auth/login').send({
      username: 'LegacyUser',
      password: 'StrongPass123!',
    });
    expect(secondLogin.body.data.alreadyLinked).toBe(true);
    const secondCookies = secondLogin.headers['set-cookie'] as unknown as string[];

    const wrongClerkToken = mockClerkJwt('user_clerk_attacker', 'sess_attacker');
    const mismatchRes = await request(app)
      .post('/api/v1/auth/clerk/verify-challenge')
      .set('Cookie', secondCookies)
      .set('Authorization', `Bearer ${wrongClerkToken}`);
    expect(mismatchRes.status).toBe(403);
    expect(mismatchRes.body.error.code).toBe('CLERK_IDENTITY_MISMATCH');

    // Direct Clerk login with the linked Clerk ID restores original UUID
    const directToken = mockClerkJwt('user_clerk_legacy_1', 'sess_direct_1');
    const directRes = await request(app)
      .post('/api/v1/auth/clerk/session')
      .set('Authorization', `Bearer ${directToken}`);
    expect(directRes.status).toBe(200);
    expect(directRes.body.data.status).toBe('AUTHENTICATED');
    expect(directRes.body.data.user.id).toBe(originalUserId);
  });

  it('rejects missing, invalid, or browser-mismatched challenge verification', async () => {
    await request(app).post('/api/v1/auth/register').send({
      username: 'BindUser',
      password: 'StrongPass123!',
      confirmPassword: 'StrongPass123!',
      consentAccepted: true,
      isAdultConfirmed: true,
    });

    const login = await request(app).post('/api/v1/auth/login').send({
      username: 'BindUser',
      password: 'StrongPass123!',
    });
    const cookies = (login.headers['set-cookie'] as unknown as string[]).filter((c) =>
      c.startsWith('roadcode_preauth='),
    );

    // Missing browser binding cookie must be rejected
    const token = mockClerkJwt('user_clerk_bind');
    const res = await request(app)
      .post('/api/v1/auth/clerk/verify-challenge')
      .set('Cookie', cookies)
      .set('Authorization', `Bearer ${token}`);
    expect(res.status).toBe(401);

    // Missing bearer token must be rejected
    const noTokenRes = await request(app)
      .post('/api/v1/auth/clerk/verify-challenge')
      .set('Cookie', login.headers['set-cookie'] as unknown as string[]);
    expect(noTokenRes.status).toBe(401);
  });

  it('guides unmapped Clerk users through onboarding, enforces DPDP consent, assigns USER role, and is idempotent on retry', async () => {
    const clerkId = 'user_clerk_new_oauth_1';
    const token1 = mockClerkJwt(clerkId, 'sess_new_1');
    const sessionCheck = await request(app)
      .post('/api/v1/auth/clerk/session')
      .set('Authorization', `Bearer ${token1}`);
    expect(sessionCheck.status).toBe(200);
    expect(sessionCheck.body.data.status).toBe('ONBOARDING_REQUIRED');
    expect(sessionCheck.headers['set-cookie']).toBeUndefined();

    // Reject onboarding without DPDP consent
    const tokenNoConsent = mockClerkJwt(clerkId, 'sess_new_2');
    const noConsent = await request(app)
      .post('/api/v1/auth/clerk/onboarding')
      .set('Authorization', `Bearer ${tokenNoConsent}`)
      .send({
        username: 'OAuthLearner',
        name: 'OAuth Learner',
        consentAccepted: false,
        isAdultConfirmed: true,
      });
    expect(noConsent.status).toBe(400);

    // Reject minor onboarding without parental consent token
    const tokenMinor = mockClerkJwt(clerkId, 'sess_new_3');
    const minorNoToken = await request(app)
      .post('/api/v1/auth/clerk/onboarding')
      .set('Authorization', `Bearer ${tokenMinor}`)
      .send({
        username: 'MinorOAuth',
        name: 'Minor Learner',
        consentAccepted: true,
        isAdultConfirmed: false,
      });
    expect(minorNoToken.status).toBe(400);

    // Valid onboarding creates OAuth-only USER account (even if client sneaks role: ADMIN)
    const tokenValid = mockClerkJwt(clerkId, 'sess_new_4');
    const onboardRes = await request(app)
      .post('/api/v1/auth/clerk/onboarding')
      .set('Authorization', `Bearer ${tokenValid}`)
      .send({
        username: 'OAuthLearner',
        name: 'OAuth Learner',
        role: 'ADMIN',
        consentAccepted: true,
        aiConsent: false,
        isAdultConfirmed: true,
      });
    expect(onboardRes.status).toBe(201);
    expect(onboardRes.body.data.created).toBe(true);
    expect(onboardRes.body.data.user.role).toBe('USER');
    expect(onboardRes.body.data.user.hasPassword).toBe(false);
    expect(onboardRes.body.data.user.authProvider).toBe('CLERK');

    const createdId = onboardRes.body.data.user.id;
    const cookies = onboardRes.headers['set-cookie'] as unknown as string[];
    const csrfToken = onboardRes.body.data.csrfToken;

    // Retrying onboarding for the same Clerk identity is idempotent (no duplicate user)
    const tokenRetry = mockClerkJwt(clerkId, 'sess_new_5');
    const retryRes = await request(app)
      .post('/api/v1/auth/clerk/onboarding')
      .set('Authorization', `Bearer ${tokenRetry}`)
      .send({
        username: 'OAuthLearner',
        name: 'OAuth Learner',
        consentAccepted: true,
        isAdultConfirmed: true,
      });
    expect(retryRes.status).toBe(200);
    expect(retryRes.body.data.created).toBe(false);
    expect(retryRes.body.data.user.id).toBe(createdId);

    // OAuth-only user cannot exploit change-password, recover, or unlink
    const cpRes = await request(app)
      .post('/api/v1/auth/change-password')
      .set('Cookie', cookies)
      .set('X-CSRF-Token', csrfToken)
      .send({
        currentPassword: 'AnyPassword1!',
        newPassword: 'NewStrongPass123!',
        confirmNewPassword: 'NewStrongPass123!',
      });
    expect(cpRes.status).toBe(400);
    expect(cpRes.body.error.code).toBe('PASSWORD_AUTH_NOT_ENABLED');

    const recRes = await request(app).post('/api/v1/auth/recover').send({
      username: 'OAuthLearner',
      recoveryCode: 'ROADCODE-ABCD-EFGH-IJKL-MNOP',
      newPassword: 'NewStrongPass123!',
      confirmNewPassword: 'NewStrongPass123!',
    });
    expect(recRes.status).toBe(401);

    const unlinkRes = await request(app)
      .post('/api/v1/auth/clerk/unlink')
      .set('Cookie', cookies)
      .set('X-CSRF-Token', csrfToken)
      .send({ currentPassword: 'AnyPassword1!' });
    expect(unlinkRes.status).toBe(400);
    expect(unlinkRes.body.error.code).toBe('PASSWORD_AUTH_NOT_ENABLED');
  });

  it('links an unmapped Clerk user to an existing RoadCode account after verifying password', async () => {
    const reg = await request(app).post('/api/v1/auth/register').send({
      username: 'OldAccount',
      password: 'StrongPass123!',
      confirmPassword: 'StrongPass123!',
      consentAccepted: true,
      isAdultConfirmed: true,
    });
    const originalId = reg.body.data.user.id;

    // Wrong password rejected
    const badToken = mockClerkJwt('user_clerk_link_1');
    const badRes = await request(app)
      .post('/api/v1/auth/clerk/link-existing')
      .set('Authorization', `Bearer ${badToken}`)
      .send({ username: 'OldAccount', password: 'WrongPassword1!' });
    expect(badRes.status).toBe(401);

    // Valid password links securely and preserves UUID
    const okToken = mockClerkJwt('user_clerk_link_1');
    const okRes = await request(app)
      .post('/api/v1/auth/clerk/link-existing')
      .set('Authorization', `Bearer ${okToken}`)
      .send({ username: 'OldAccount', password: 'StrongPass123!' });
    expect(okRes.status).toBe(200);
    expect(okRes.body.data.user.id).toBe(originalId);
    expect(okRes.body.data.user.clerkLinked).toBe(true);
  });

  it('blocks suspended users across both legacy and direct Clerk login', async () => {
    const reg = await request(app).post('/api/v1/auth/register').send({
      username: 'SuspendedUser',
      password: 'StrongPass123!',
      confirmPassword: 'StrongPass123!',
      consentAccepted: true,
      isAdultConfirmed: true,
    });
    const userId = reg.body.data.user.id;

    // Link user while active
    const login1 = await request(app).post('/api/v1/auth/login').send({
      username: 'SuspendedUser',
      password: 'StrongPass123!',
    });
    const linkToken = mockClerkJwt('user_clerk_suspended');
    await request(app)
      .post('/api/v1/auth/clerk/verify-challenge')
      .set('Cookie', login1.headers['set-cookie'] as unknown as string[])
      .set('Authorization', `Bearer ${linkToken}`);

    // Suspend user in DB
    await mockPrisma.user.update({ where: { id: userId }, data: { status: 'SUSPENDED' } });

    const legacyRes = await request(app).post('/api/v1/auth/login').send({
      username: 'SuspendedUser',
      password: 'StrongPass123!',
    });
    expect(legacyRes.status).toBe(403);
    expect(legacyRes.body.error.code).toBe('ACCOUNT_SUSPENDED');

    const directToken = mockClerkJwt('user_clerk_suspended');
    const directRes = await request(app)
      .post('/api/v1/auth/clerk/session')
      .set('Authorization', `Bearer ${directToken}`);
    expect(directRes.status).toBe(403);
    expect(directRes.body.error.code).toBe('ACCOUNT_SUSPENDED');
  });

  it('verifies webhook signatures, prevents replay, and revokes RoadCode sessions on session.revoked', async () => {
    const onboardToken = mockClerkJwt('user_clerk_wh_1', 'sess_to_revoke');
    const onboard = await request(app)
      .post('/api/v1/auth/clerk/onboarding')
      .set('Authorization', `Bearer ${onboardToken}`)
      .send({
        username: 'WebhookUser',
        consentAccepted: true,
        isAdultConfirmed: true,
      });
    const cookies = onboard.headers['set-cookie'] as unknown as string[];

    // Sanity check session works
    const meBefore = await request(app).get('/api/v1/auth/me').set('Cookie', cookies);
    expect(meBefore.status).toBe(200);

    const payloadObj = {
      type: 'session.revoked',
      data: { id: 'sess_to_revoke', user_id: 'user_clerk_wh_1' },
    };
    const payloadStr = JSON.stringify(payloadObj);

    // Invalid signature rejected
    const badSig = await request(app)
      .post('/api/v1/auth/clerk/webhook')
      .set('Content-Type', 'application/json')
      .set(signWebhookPayload(payloadStr, { secret: crypto.randomBytes(32) }))
      .send(payloadStr);
    expect(badSig.status).toBe(401);

    // Expired timestamp rejected
    const oldTs = Math.floor(Date.now() / 1000) - 600;
    const expired = await request(app)
      .post('/api/v1/auth/clerk/webhook')
      .set('Content-Type', 'application/json')
      .set(signWebhookPayload(payloadStr, { timestamp: oldTs }))
      .send(payloadStr);
    expect(expired.status).toBe(401);

    // Valid webhook revokes local session
    const validHeaders = signWebhookPayload(payloadStr, { id: 'msg_revoke_1' });
    const okRes = await request(app)
      .post('/api/v1/auth/clerk/webhook')
      .set('Content-Type', 'application/json')
      .set(validHeaders)
      .send(payloadStr);
    expect(okRes.status).toBe(200);
    expect(okRes.body.data.processed).toBe(true);

    // Duplicate delivery is ignored idempotently
    const dupRes = await request(app)
      .post('/api/v1/auth/clerk/webhook')
      .set('Content-Type', 'application/json')
      .set(validHeaders)
      .send(payloadStr);
    expect(dupRes.status).toBe(200);
    expect(dupRes.body.data.duplicate).toBe(true);

    // RoadCode session is now revoked
    const meAfter = await request(app).get('/api/v1/auth/me').set('Cookie', cookies);
    expect(meAfter.status).toBe(401);
  });

  it('allows Clerk onboarding without isAdultConfirmed (stores null attestation, cannot issue guardian tokens)', async () => {
    const token = mockClerkJwt('user_clerk_no_age_flag', 'sess_no_age_1');
    const res = await request(app)
      .post('/api/v1/auth/clerk/onboarding')
      .set('Authorization', `Bearer ${token}`)
      .send({
        username: 'NoAgeFlagUser',
        name: 'No Age Flag',
        consentAccepted: true,
        aiConsent: false,
      });

    expect(res.status).toBe(201);
    const createdUser = await mockPrisma.user.findUnique({
      where: { id: res.body.data.user.id },
    });
    expect(createdUser?.ageAttestation).toBeNull();

    // Must NOT be allowed to issue parental consent tokens without ADULT attestation
    const cookies = res.headers['set-cookie'] as unknown as string[];
    const csrfToken = res.body.data.csrfToken;
    const guardianRes = await request(app)
      .post('/api/v1/privacy/parental-consent')
      .set('Cookie', cookies)
      .set('X-CSRF-Token', csrfToken)
      .send({ minorUsername: 'some_minor' });
    expect(guardianRes.status).toBe(403);
    expect(guardianRes.body.error.code).toBe('GUARDIAN_ADULT_REQUIRED');
  });

  it('validates redirect paths strictly against open-redirect vectors', () => {
    expect(sanitizeRedirectPath('/dashboard')).toBe('/dashboard');
    expect(sanitizeRedirectPath('/roadmaps/123?tab=notes')).toBe('/roadmaps/123?tab=notes');
    expect(sanitizeRedirectPath('https://evil.example/steal')).toBe('/dashboard');
    expect(sanitizeRedirectPath('//evil.example')).toBe('/dashboard');
    expect(sanitizeRedirectPath('/\\evil.example')).toBe('/dashboard');
    expect(sanitizeRedirectPath('javascript:alert(1)')).toBe('/dashboard');
    expect(sanitizeRedirectPath(undefined)).toBe('/dashboard');
  });
});
