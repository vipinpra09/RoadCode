import crypto from 'node:crypto';
import request from 'supertest';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { sanitizeRedirectPath } from '@roadcode/shared';
import { createMockPrisma } from './helpers/mockPrisma.js';

const mockPrisma = createMockPrisma();
vi.mock('../src/db/prisma.js', () => ({ prisma: mockPrisma }));

const mockVerifyToken = vi.fn();
const mockGetSession = vi.fn();
const mockDeleteUser = vi.fn();
vi.mock('@clerk/backend', () => ({
  verifyToken: (...args: unknown[]) => mockVerifyToken(...args),
  createClerkClient: () => ({
    sessions: {
      getSession: (...args: unknown[]) => mockGetSession(...args),
    },
    users: {
      deleteUser: (...args: unknown[]) => mockDeleteUser(...args),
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

function mockClerkJwt(
  sub: string,
  sid = 'sess_clerk_1',
  fva: [number, number] | null = [0, -1],
) {
  mockVerifyToken.mockResolvedValueOnce({
    sub,
    sid,
    iss: 'https://clerk.roadcode.test',
    azp: 'http://localhost:5173',
    sts: 'active',
    ...(fva !== null ? { fva } : {}),
  });
  mockGetSession.mockResolvedValue({ status: 'active', userId: sub });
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
  mockGetSession.mockReset();
  mockDeleteUser.mockReset();
  mockDeleteUser.mockResolvedValue({ id: 'deleted', deleted: true });
  envModule.env.clerkAuthEnabled = true;
  envModule.env.clerkPublishableKey = 'pk_test_fake';
  envModule.env.clerkSecretKey = 'sk_test_fake';
  envModule.env.clerkIssuer = 'https://clerk.roadcode.test';
  envModule.env.clerkAuthorizedParties = 'http://localhost:5173';
  envModule.env.clerkJwtKey = '';
  envModule.env.clerkWebhookSigningSecret = WEBHOOK_SECRET;
});

afterEach(() => {
  envModule.env.restrictedPasswordLogin = false;
  envModule.env.passwordLoginUserIds = [];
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

    for (let attempts = 1; attempts < 5; attempts++) {
      const mismatch = await request(app)
        .post('/api/v1/auth/clerk/verify-challenge')
        .set('Cookie', secondCookies)
        .set('Authorization', `Bearer ${mockClerkJwt('user_clerk_attacker', 'sess_attacker')}`);
      expect(mismatch.body.error.code).toBe('CLERK_IDENTITY_MISMATCH');
    }
    expect(await mockPrisma.securityAuditEvent.count({
      where: { userId: originalUserId, eventType: 'CLERK_LINK_MISMATCH' },
    })).toBe(5);
    const locked = await request(app)
      .post('/api/v1/auth/clerk/verify-challenge')
      .set('Cookie', secondCookies)
      .set('Authorization', `Bearer ${mockClerkJwt('user_clerk_legacy_1', 'sess_legacy_3')}`);
    expect(locked.status).toBe(403);
    expect(locked.body.error.code).toBe('CHALLENGE_LOCKED');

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

  it('rotates a recovery code without signing in and invalidates pending password verification', async () => {
    const username = 'RecoverWithClerk';
    const password = 'StrongPass123!';
    const reg = await request(app).post('/api/v1/auth/register').send({
      username, password, confirmPassword: password, consentAccepted: true, isAdultConfirmed: true,
    });
    expect(reg.status).toBe(201);

    const login = await request(app).post('/api/v1/auth/login').send({ username, password });
    expect(login.body.data.status).toBe('CLERK_VERIFICATION_REQUIRED');
    const pendingCookies = login.headers['set-cookie'] as unknown as string[];

    const newPassword = 'ReplacementPass123!';
    const recovery = await request(app).post('/api/v1/auth/recover').send({
      username, recoveryCode: reg.body.data.recoveryCode, newPassword, confirmNewPassword: newPassword,
    });
    expect(recovery.status).toBe(200);
    expect(recovery.body.data).toEqual({
      status: 'SIGN_IN_REQUIRED',
      newRecoveryCode: expect.any(String),
    });
    expect(recovery.body.data.newRecoveryCode).not.toBe(reg.body.data.recoveryCode);
    expect(await mockPrisma.session.count({
      where: { userId: reg.body.data.user.id, revokedAt: null },
    })).toBe(0);
    const stale = await request(app)
      .post('/api/v1/auth/clerk/verify-challenge')
      .set('Cookie', pendingCookies)
      .set('Authorization', `Bearer ${mockClerkJwt('user_recovered', 'sess_recovered')}`);
    expect(stale.status).toBe(401);
    const next = await request(app).post('/api/v1/auth/login').send({ username, password: newPassword });
    expect(next.body.data.status).toBe('CLERK_VERIFICATION_REQUIRED');
  });

  it.each([
    { sid: undefined },
    { azp: 'https://different.example' },
    { iss: 'https://different.example' },
    { sts: 'pending' },
  ])('rejects invalid session claims %j', async (claims) => {
    mockVerifyToken.mockResolvedValueOnce({
      sub: 'user_test', sid: 'sess_test', iss: envModule.env.clerkIssuer,
      azp: envModule.env.clerkAuthorizedParties, ...claims,
    });
    const result = await request(app).post('/api/v1/auth/clerk/session')
      .set('Authorization', 'Bearer header.payload.signature');
    expect(result.status).toBe(401);
    expect(mockGetSession).not.toHaveBeenCalled();
  });

  it('verifies signed session JWTs with the real Clerk SDK and rejects invalid signatures and claims', async () => {
    const actual = await vi.importActual<typeof import('@clerk/backend')>('@clerk/backend');
    const { publicKey, privateKey } = crypto.generateKeyPairSync('rsa', { modulusLength: 2048 });
    envModule.env.clerkJwtKey = publicKey.export({ type: 'spki', format: 'pem' }).toString();
    mockVerifyToken.mockImplementation(actual.verifyToken);
    const encode = (value: object) => Buffer.from(JSON.stringify(value)).toString('base64url');
    const header = { alg: 'RS256', typ: 'JWT', cat: 'cl_B7d4PD111AAA', kid: 'test_key' };
    const now = Math.floor(Date.now() / 1000);
    const claims = {
      sub: 'user_real_jwt',
      sid: 'sess_real_jwt',
      iss: envModule.env.clerkIssuer,
      azp: envModule.env.clerkAuthorizedParties,
      iat: now,
      nbf: now,
      exp: now + 60,
    };
    const sign = (overrides: Partial<typeof claims> = {}) => {
      const content = `${encode(header)}.${encode({ ...claims, ...overrides })}`;
      const signature = crypto.sign('RSA-SHA256', Buffer.from(content), privateKey).toString('base64url');
      return `${content}.${signature}`;
    };
    const exchange = (token: string) => request(app).post('/api/v1/auth/clerk/session')
      .set('Authorization', `Bearer ${token}`);

    const unsigned = `${encode({ ...header, alg: 'none' })}.${encode(claims)}.`;
    expect((await exchange(unsigned)).status).toBe(401);
    expect((await exchange(sign({ azp: 'https://wrong.example' }))).status).toBe(401);
    expect((await exchange(sign({ iss: 'https://wrong.example' }))).status).toBe(401);
    expect((await exchange(sign({ exp: now - 60 }))).status).toBe(401);
    expect(mockGetSession).not.toHaveBeenCalled();

    mockGetSession.mockResolvedValue({ status: 'active', userId: claims.sub });
    const valid = await exchange(sign());
    expect(valid.status).toBe(200);
    expect(valid.body.data.status).toBe('ONBOARDING_REQUIRED');
  });

  it('denies revoked provider sessions at exchange and after the cached check expires', async () => {
    const token = mockClerkJwt('user_revoked_provider', 'sess_revoked_provider');
    mockGetSession.mockResolvedValueOnce({ status: 'revoked', userId: 'user_revoked_provider' });
    const denied = await request(app).post('/api/v1/auth/clerk/session').set('Authorization', `Bearer ${token}`);
    expect(denied.status).toBe(401);

    const liveToken = mockClerkJwt('user_revoked_provider', 'sess_revoked_provider');
    const onboard = await request(app).post('/api/v1/auth/clerk/onboarding')
      .set('Authorization', `Bearer ${liveToken}`)
      .send({ username: 'ProviderRevokes', consentAccepted: true });
    expect(onboard.status).toBe(201);
    const cookies = onboard.headers['set-cookie'] as unknown as string[];
    const started = Date.now();
    expect((await request(app).get('/api/v1/auth/me').set('Cookie', cookies)).status).toBe(200);

    const clock = vi.spyOn(Date, 'now').mockReturnValue(started + 61_000);
    try {
      mockGetSession.mockResolvedValueOnce({ status: 'revoked', userId: 'user_revoked_provider' });
      expect((await request(app).get('/api/v1/auth/me').set('Cookie', cookies)).status).toBe(401);
    } finally {
      clock.mockRestore();
    }
  });

  it('limits local password sign-in to two account IDs without changing their roles', async () => {
    const password = 'StrongPass123!';
    const register = (username: string) => request(app).post('/api/v1/auth/register').send({
      username, password, confirmPassword: password, consentAccepted: true, isAdultConfirmed: true,
    });
    const admin = await register('KeepAdmin');
    const member = await register('KeepMember');
    const other = await register('OtherMember');
    const adminId = admin.body.data.user.id;
    await mockPrisma.user.update({ where: { id: adminId }, data: { role: 'ADMIN' } });
    envModule.env.restrictedPasswordLogin = true;
    envModule.env.passwordLoginUserIds = [adminId, member.body.data.user.id];

    const adminLogin = (username: string, suppliedPassword = password) =>
      request(app).post('/api/v1/auth/admin/login').send({ username, password: suppliedPassword });

    expect((await adminLogin('KeepAdmin', 'bad-password')).status).toBe(401);
    expect((await adminLogin('OtherMember')).status).toBe(401);
    const adminResult = await adminLogin('KeepAdmin');
    const memberResult = await adminLogin('KeepMember');
    expect(adminResult.body.data.user.role).toBe('ADMIN');
    expect(memberResult.body.data.user.role).toBe('USER');
    expect(mockVerifyToken).not.toHaveBeenCalled();

    const memberCookies = memberResult.headers['set-cookie'] as unknown as string[];
    const protectedAdmin = await request(app).get('/api/v1/admin/users').set('Cookie', memberCookies);
    expect(protectedAdmin.status).toBe(403);
    expect(protectedAdmin.body.error.code).toBe('ADMIN_REQUIRED');

    const oldCookies = other.headers['set-cookie'] as unknown as string[];
    expect((await request(app).get('/api/v1/auth/me').set('Cookie', oldCookies)).status).toBe(401);
    expect((await register('NewLegacyAccount')).status).toBe(403);
    expect((await request(app).post('/api/v1/auth/login').send({ username: 'KeepAdmin', password })).status).toBe(403);
    expect((await request(app).post('/api/v1/auth/clerk/verify-challenge')).status).toBe(403);
    expect((await request(app).post('/api/v1/auth/clerk/link-existing').send({ username: 'OtherMember', password })).status).toBe(403);

    const recovery = (username: string, recoveryCode: string) =>
      request(app).post('/api/v1/auth/recover').send({
        username, recoveryCode, newPassword: 'ReplacementPass123!', confirmNewPassword: 'ReplacementPass123!',
      });
    expect((await recovery('OtherMember', other.body.data.recoveryCode)).status).toBe(401);
    const recovered = await recovery('KeepMember', member.body.data.recoveryCode);
    expect(recovered.body.data.status).toBe('SIGN_IN_REQUIRED');

    const token = mockClerkJwt('user_restricted_public', 'sess_restricted_public');
    const onboarded = await request(app).post('/api/v1/auth/clerk/onboarding')
      .set('Authorization', `Bearer ${token}`)
      .send({ username: 'NewClerkAccount', name: 'Optional Name', consentAccepted: true });
    expect(onboarded.status).toBe(201);
    expect(onboarded.body.data.user).toMatchObject({
      username: 'NewClerkAccount', role: 'USER', hasPassword: false, name: '',
    });

    envModule.env.passwordLoginUserIds = [adminId];
    expect((await adminLogin('KeepAdmin')).status).toBe(503);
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

    const retry = await request(app)
      .post('/api/v1/auth/clerk/link-existing')
      .set('Authorization', `Bearer ${mockClerkJwt('user_clerk_link_1')}`)
      .send({ username: 'OldAccount', password: 'StrongPass123!' });
    expect(retry.status).toBe(200);
    expect(retry.body.data.user.id).toBe(originalId);

    const cookies = retry.headers['set-cookie'] as unknown as string[];
    const withoutCsrf = await request(app).post('/api/v1/auth/clerk/unlink')
      .set('Cookie', cookies).send({ currentPassword: 'StrongPass123!' });
    expect(withoutCsrf.status).toBe(403);
    const unlink = await request(app).post('/api/v1/auth/clerk/unlink')
      .set('Cookie', cookies).set('X-CSRF-Token', retry.body.data.csrfToken)
      .send({ currentPassword: 'StrongPass123!' });
    expect(unlink.status).toBe(200);
    expect((await request(app).get('/api/v1/auth/me').set('Cookie', cookies)).status).toBe(401);

  });

  it('preserves safe AuthUser flags after Clerk profile and username updates', async () => {
    const clerkId = 'user_settings_clerk';
    const sid = 'sess_settings_clerk';
    const initial = await request(app)
      .post('/api/v1/auth/clerk/onboarding')
      .set('Authorization', `Bearer ${mockClerkJwt(clerkId, sid)}`)
      .send({ username: 'SettingsClerk', consentAccepted: true, isAdultConfirmed: true });
    expect(initial.status).toBe(201);
    const cookies = initial.headers['set-cookie'] as unknown as string[];
    const csrf = initial.body.data.csrfToken as string;
    const userId = initial.body.data.user.id;
    const profile = await request(app)
      .put('/api/v1/users/profile')
      .set('Cookie', cookies)
      .set('X-CSRF-Token', csrf)
      .send({ name: 'New Name' });
    expect(profile.status).toBe(200);
    expect(profile.body.data.user).toMatchObject({
      id: userId,
      name: 'New Name',
      username: 'SettingsClerk',
      role: 'USER',
      status: 'ACTIVE',
      authProvider: 'CLERK',
      clerkLinked: true,
      hasPassword: false,
    });
    expect(profile.body.data.user).not.toHaveProperty('passwordHash');
    expect(profile.body.data.user).not.toHaveProperty('clerkUserId');

    const ch = await request(app)
      .post('/api/v1/auth/reauth/challenge')
      .set('Cookie', cookies)
      .set('X-CSRF-Token', csrf)
      .send({ action: 'UPDATE_USERNAME' });
    expect(ch.status).toBe(201);

    const username = await request(app)
      .put('/api/v1/users/username')
      .set('Cookie', cookies)
      .set('X-CSRF-Token', csrf)
      .set('Authorization', `Bearer ${mockClerkJwt(clerkId, sid, [0, -1])}`)
      .send({
        username: 'RenamedClerk',
        reauthMethod: 'clerk',
        reauthChallenge: ch.body.data.challengeToken,
      });
    expect(username.status).toBe(200);
    expect(username.body.data.user).toMatchObject({
      id: userId,
      name: 'New Name',
      username: 'RenamedClerk',
      role: 'USER',
      status: 'ACTIVE',
      authProvider: 'CLERK',
      clerkLinked: true,
      hasPassword: false,
    });
    expect(username.body.data.user).not.toHaveProperty('passwordHash');
    expect(username.body.data.user).not.toHaveProperty('clerkUserId');
  });

  it('requires fresh step-up verification bound to user, session, and action for sensitive Clerk operations', async () => {
    const clerkId = 'user_stepup_clerk';
    const sid = 'sess_stepup_clerk';
    const onboard = await request(app)
      .post('/api/v1/auth/clerk/onboarding')
      .set('Authorization', `Bearer ${mockClerkJwt(clerkId, sid)}`)
      .send({ username: 'StepUpUser', consentAccepted: true, isAdultConfirmed: true });
    expect(onboard.status).toBe(201);
    const cookies = onboard.headers['set-cookie'] as unknown as string[];
    const csrf = onboard.body.data.csrfToken as string;

    const getChallenge = async (action: 'UPDATE_USERNAME' | 'ERASE_ACCOUNT') => {
      const res = await request(app)
        .post('/api/v1/auth/reauth/challenge')
        .set('Cookie', cookies)
        .set('X-CSRF-Token', csrf)
        .send({ action });
      expect(res.status).toBe(201);
      return res.body.data.challengeToken as string;
    };

    // Missing fva rejected with reverification hint
    const missingFva = await request(app)
      .put('/api/v1/users/username')
      .set('Cookie', cookies)
      .set('X-CSRF-Token', csrf)
      .set('Authorization', `Bearer ${mockClerkJwt(clerkId, sid, null)}`)
      .send({ username: 'NoFvaName', reauthMethod: 'clerk', reauthChallenge: await getChallenge('UPDATE_USERNAME') });
    expect(missingFva.status).toBe(403);
    expect(missingFva.body.error.code).toBe('REVERIFICATION_REQUIRED');
    expect(missingFva.body.error.details.clerk_error.reason).toBe('reverification-error');

    // Stale first factor / second factor rejected
    for (const staleFva of [[15, -1], [0, 15]] as Array<[number, number]>) {
      const stale = await request(app)
        .delete('/api/v1/privacy/account')
        .set('Cookie', cookies)
        .set('X-CSRF-Token', csrf)
        .set('Authorization', `Bearer ${mockClerkJwt(clerkId, sid, staleFva)}`)
        .send({
          reauthMethod: 'clerk',
          reauthChallenge: await getChallenge('ERASE_ACCOUNT'),
          confirmationText: 'DELETE',
        });
      expect(stale.status).toBe(403);
      expect(stale.body.error.code).toBe('REVERIFICATION_REQUIRED');
    }

    // Mismatched Clerk session rejected
    const wrongSession = await request(app)
      .put('/api/v1/users/username')
      .set('Cookie', cookies)
      .set('X-CSRF-Token', csrf)
      .set('Authorization', `Bearer ${mockClerkJwt(clerkId, 'sess_other_device', [0, -1])}`)
      .send({ username: 'OtherSess', reauthMethod: 'clerk', reauthChallenge: await getChallenge('UPDATE_USERNAME') });
    expect(wrongSession.status).toBe(401);

    // Challenge bound to UPDATE_USERNAME cannot be replayed for ERASE_ACCOUNT
    const renameChallenge = await getChallenge('UPDATE_USERNAME');
    const crossAction = await request(app)
      .delete('/api/v1/privacy/account')
      .set('Cookie', cookies)
      .set('X-CSRF-Token', csrf)
      .set('Authorization', `Bearer ${mockClerkJwt(clerkId, sid, [0, -1])}`)
      .send({
        reauthMethod: 'clerk',
        reauthChallenge: renameChallenge,
        confirmationText: 'DELETE',
      });
    expect(crossAction.status).toBe(403);
    expect(crossAction.body.error.code).toBe('REAUTH_CHALLENGE_INVALID');

    // Valid rename consumes challenge; replaying same challenge is rejected
    const renamed = await request(app)
      .put('/api/v1/users/username')
      .set('Cookie', cookies)
      .set('X-CSRF-Token', csrf)
      .set('Authorization', `Bearer ${mockClerkJwt(clerkId, sid, [0, -1])}`)
      .send({ username: 'StepUpRenamed', reauthMethod: 'clerk', reauthChallenge: renameChallenge });
    expect(renamed.status).toBe(200);

    const replay = await request(app)
      .put('/api/v1/users/username')
      .set('Cookie', cookies)
      .set('X-CSRF-Token', csrf)
      .set('Authorization', `Bearer ${mockClerkJwt(clerkId, sid, [0, -1])}`)
      .send({ username: 'StepUpReplay', reauthMethod: 'clerk', reauthChallenge: renameChallenge });
    expect(replay.status).toBe(403);
    expect(replay.body.error.code).toBe('REAUTH_CHALLENGE_INVALID');

    // Valid erasure queues remote files, deletes Clerk identity, and returns accurate scope
    await mockPrisma.note.create({
      data: {
        userId: onboard.body.data.user.id,
        title: 'User PDF',
        category: 'CS',
        fileName: 'user.pdf',
        fileKey: 'clerk-erase-note-key',
        fileUrl: 'https://utfs.io/f/clerk-erase-note-key',
        mimeType: 'application/pdf',
        sizeBytes: 100,
        visibility: 'PRIVATE',
      },
    });
    const eraseRes = await request(app)
      .delete('/api/v1/privacy/account')
      .set('Cookie', cookies)
      .set('X-CSRF-Token', csrf)
      .set('Authorization', `Bearer ${mockClerkJwt(clerkId, sid, [1, 0])}`)
      .send({
        reauthMethod: 'clerk',
        reauthChallenge: await getChallenge('ERASE_ACCOUNT'),
        confirmationText: 'DELETE',
      });
    expect(eraseRes.status).toBe(200);
    expect(eraseRes.body.data.scope).toEqual({
      roadcodeDataDeleted: true,
      storageFilesQueuedForDeletion: 1,
      clerkIdentityStatus: 'deleted',
      auditLogsRetainedAnonymized: true,
    });
    expect(mockDeleteUser).toHaveBeenCalledWith(clerkId);
    const cleanupJobs = await mockPrisma.storageCleanupJob.findMany({
      where: { fileKey: 'clerk-erase-note-key', action: 'DELETE' },
    });
    expect(cleanupJobs).toHaveLength(1);
  });

  it('reports clerkIdentityStatus=failed when remote Clerk deletion fails during erasure', async () => {
    const clerkId = 'user_erase_fail';
    const sid = 'sess_erase_fail';
    const onboard = await request(app)
      .post('/api/v1/auth/clerk/onboarding')
      .set('Authorization', `Bearer ${mockClerkJwt(clerkId, sid)}`)
      .send({ username: 'EraseFailUser', consentAccepted: true, isAdultConfirmed: true });
    const cookies = onboard.headers['set-cookie'] as unknown as string[];
    const csrf = onboard.body.data.csrfToken as string;

    const ch = await request(app)
      .post('/api/v1/auth/reauth/challenge')
      .set('Cookie', cookies)
      .set('X-CSRF-Token', csrf)
      .send({ action: 'ERASE_ACCOUNT' });
    mockDeleteUser.mockRejectedValueOnce(new Error('Clerk API down'));

    const eraseRes = await request(app)
      .delete('/api/v1/privacy/account')
      .set('Cookie', cookies)
      .set('X-CSRF-Token', csrf)
      .set('Authorization', `Bearer ${mockClerkJwt(clerkId, sid, [0, -1])}`)
      .send({
        reauthMethod: 'clerk',
        reauthChallenge: ch.body.data.challengeToken,
        confirmationText: 'DELETE',
      });
    expect(eraseRes.status).toBe(200);
    expect(eraseRes.body.data.scope.clerkIdentityStatus).toBe('failed');
  });

  it('keeps the only available Clerk login linked and permits unlink only with a valid password fallback', async () => {
    const password = 'StrongPass123!';
    const register = async (username: string) => {
      const res = await request(app).post('/api/v1/auth/register').send({
        username,
        password,
        confirmPassword: password,
        consentAccepted: true,
        isAdultConfirmed: true,
      });
      expect(res.status).toBe(201);
      return res.body.data.user.id as string;
    };
    const protectedId = await register('ClerkOnlyFallback');
    const allowedId = await register('AllowedFallback');
    const anotherAllowedId = await register('AnotherFallback');

    const link = async (username: string, clerkId: string, sid: string) => {
      const res = await request(app)
        .post('/api/v1/auth/clerk/link-existing')
        .set('Authorization', `Bearer ${mockClerkJwt(clerkId, sid)}`)
        .send({ username, password });
      expect(res.status).toBe(200);
      return {
        cookies: res.headers['set-cookie'] as unknown as string[],
        csrf: res.body.data.csrfToken as string,
      };
    };
    const protectedAuth = await link('ClerkOnlyFallback', 'user_unlink_protected', 'sess_unlink_protected');
    const allowedAuth = await link('AllowedFallback', 'user_unlink_allowed', 'sess_unlink_allowed');

    envModule.env.restrictedPasswordLogin = true;
    envModule.env.passwordLoginUserIds = [allowedId, anotherAllowedId];
    const policy = (cookies: string[]) =>
      request(app).get('/api/v1/auth/clerk/unlink-policy').set('Cookie', cookies);
    const unlink = (auth: { cookies: string[]; csrf: string }) =>
      request(app)
        .post('/api/v1/auth/clerk/unlink')
        .set('Cookie', auth.cookies)
        .set('X-CSRF-Token', auth.csrf)
        .send({ currentPassword: password });

    expect((await request(app).get('/api/v1/auth/clerk/unlink-policy')).status).toBe(401);
    expect((await policy(protectedAuth.cookies)).body.data).toMatchObject({
      allowed: false,
      reason: expect.stringContaining('only available sign-in method'),
    });
    const blocked = await unlink(protectedAuth);
    expect(blocked.status).toBe(403);
    expect(blocked.body.error.code).toBe('CLERK_UNLINK_WOULD_LOCK_ACCOUNT');
    expect(await mockPrisma.user.findUnique({ where: { id: protectedId } })).toMatchObject({
      clerkUserId: 'user_unlink_protected',
      authProvider: 'LEGACY_LINKED',
    });
    expect((await request(app).get('/api/v1/auth/me').set('Cookie', protectedAuth.cookies)).status).toBe(200);

    for (const invalid of [[allowedId], [allowedId, allowedId], [allowedId, 'not-a-uuid']]) {
      envModule.env.passwordLoginUserIds = invalid;
      expect((await policy(allowedAuth.cookies)).body.data.allowed).toBe(false);
      const denied = await unlink(allowedAuth);
      expect(denied.status).toBe(503);
      expect(denied.body.error.code).toBe('PASSWORD_LOGIN_UNAVAILABLE');
      expect(await mockPrisma.user.findUnique({ where: { id: allowedId } })).toMatchObject({
        clerkUserId: 'user_unlink_allowed',
      });
    }

    envModule.env.passwordLoginUserIds = [allowedId, anotherAllowedId];
    expect((await policy(allowedAuth.cookies)).body.data).toEqual({ allowed: true, loginPath: '/admin' });
    const unlinked = await unlink(allowedAuth);
    expect(unlinked.status).toBe(200);
    expect(unlinked.body.data).toEqual({ unlinked: true, loginPath: '/admin' });
    expect((await request(app).get('/api/v1/auth/me').set('Cookie', allowedAuth.cookies)).status).toBe(401);
    const relogin = await request(app)
      .post('/api/v1/auth/admin/login')
      .send({ username: 'AllowedFallback', password });
    expect(relogin.status).toBe(200);
    expect(relogin.body.data.user.id).toBe(allowedId);
  });

  it('fails closed in JWT-key-only mode when webhook signing secret is missing', async () => {
    const clerkService = await import('../src/services/clerk.service.js');
    envModule.env.clerkSecretKey = '';
    envModule.env.clerkJwtKey = '-----BEGIN PUBLIC KEY-----\nfake\n-----END PUBLIC KEY-----';
    envModule.env.clerkWebhookSigningSecret = '';

    expect(clerkService.isClerkConfigured()).toBe(false);
    await expect(clerkService.assertActiveClerkSession('sess_1', 'user_1')).rejects.toMatchObject({
      statusCode: 503,
      code: 'CLERK_NOT_CONFIGURED',
    });

    envModule.env.clerkWebhookSigningSecret = WEBHOOK_SECRET;
    expect(clerkService.isClerkConfigured()).toBe(true);
    await expect(clerkService.assertActiveClerkSession('sess_1', 'user_1')).resolves.toBeUndefined();
  });

  it('reuses existing matching Clerk session, bounds active sessions, and prunes expired auth records', async () => {
    const { pruneExpiredAuthRecords } = await import('../src/services/clerkAuth.service.js');
    const clerkId = 'user_session_dedupe';
    const sid = 'sess_session_dedupe';

    const onboard = await request(app)
      .post('/api/v1/auth/clerk/onboarding')
      .set('Authorization', `Bearer ${mockClerkJwt(clerkId, sid)}`)
      .send({ username: 'DedupeUser', consentAccepted: true, isAdultConfirmed: true });
    expect(onboard.status).toBe(201);
    const cookies = onboard.headers['set-cookie'] as unknown as string[];
    const userId = onboard.body.data.user.id as string;

    const beforeSessions = await mockPrisma.session.count({ where: { userId } });
    const beforeAudits = await mockPrisma.securityAuditEvent.count({
      where: { userId, eventType: 'CLERK_OAUTH_LOGIN' },
    });

    // Re-exchanging with existing matching cookie reuses the session without adding rows
    const repeat = await request(app)
      .post('/api/v1/auth/clerk/session')
      .set('Cookie', cookies)
      .set('Authorization', `Bearer ${mockClerkJwt(clerkId, sid)}`);
    expect(repeat.status).toBe(200);
    expect(await mockPrisma.session.count({ where: { userId } })).toBe(beforeSessions);
    expect(
      await mockPrisma.securityAuditEvent.count({ where: { userId, eventType: 'CLERK_OAUTH_LOGIN' } }),
    ).toBe(beforeAudits);

    // Creating many fresh sessions without reusing cookie caps active sessions at 10
    for (let i = 0; i < 12; i++) {
      await request(app)
        .post('/api/v1/auth/clerk/session')
        .set('Authorization', `Bearer ${mockClerkJwt(clerkId, `sess_multi_${i}`)}`);
    }
    const activeCount = await mockPrisma.session.count({
      where: { userId, revokedAt: null },
    });
    expect(activeCount).toBeLessThanOrEqual(10);

    // Prune removes expired sessions, expired challenges, and old webhook events
    const oldDate = new Date(Date.now() - 40 * 24 * 60 * 60_000);
    await mockPrisma.session.create({
      data: {
        userId,
        tokenHash: 'expired-tok',
        csrfToken: 'csrf',
        expiresAt: oldDate,
      },
    });
    await mockPrisma.authChallenge.create({
      data: {
        tokenHash: 'expired-chal',
        userId,
        browserBindingHash: 'bind',
        expiresAt: oldDate,
      },
    });
    await mockPrisma.clerkWebhookEvent.createMany({
      data: { eventId: 'evt_old', eventType: 'session.ended', processedAt: oldDate },
    });
    const pruned = await pruneExpiredAuthRecords(mockPrisma as never);
    expect(pruned.sessionsDeleted).toBeGreaterThanOrEqual(1);
    expect(pruned.challengesDeleted).toBeGreaterThanOrEqual(1);
    expect(pruned.webhookEventsDeleted).toBeGreaterThanOrEqual(1);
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

  it('allows Clerk onboarding without isAdultConfirmed (stores null attestation, denies AI, cannot issue guardian tokens)', async () => {
    const token = mockClerkJwt('user_clerk_no_age_flag', 'sess_no_age_1');
    const res = await request(app)
      .post('/api/v1/auth/clerk/onboarding')
      .set('Authorization', `Bearer ${token}`)
      .send({
        username: 'NoAgeFlagUser',
        name: 'No Age Flag',
        consentAccepted: true,
        aiConsent: true,
      });

    expect(res.status).toBe(201);
    const createdUser = await mockPrisma.user.findUnique({
      where: { id: res.body.data.user.id },
    });
    expect(createdUser?.ageAttestation).toBeNull();

    const cookies = res.headers['set-cookie'] as unknown as string[];
    const csrfToken = res.body.data.csrfToken;

    // Unknown-age accounts MUST NOT have AI processing granted during onboarding
    const consent = await request(app)
      .get('/api/v1/privacy/consent')
      .set('Cookie', cookies)
      .set('X-CSRF-Token', csrfToken);
    expect(consent.body.data.current.AI_PROCESSING.granted).toBe(false);

    // Unknown-age accounts MUST NOT enable AI processing later either
    const enableAi = await request(app)
      .put('/api/v1/privacy/consent')
      .set('Cookie', cookies)
      .set('X-CSRF-Token', csrfToken)
      .send({ purpose: 'AI_PROCESSING', granted: true });
    expect(enableAi.status).toBe(403);
    expect(enableAi.body.error.code).toBe('AGE_VERIFICATION_REQUIRED');

    // Unknown-age accounts MUST NOT call AI endpoints
    const aiCall = await request(app)
      .post('/api/v1/ai/generate-roadmap')
      .set('Cookie', cookies)
      .set('X-CSRF-Token', csrfToken)
      .send({ prompt: 'Learn TypeScript' });
    expect(aiCall.status).toBe(403);
    expect(aiCall.body.error.code).toBe('AGE_VERIFICATION_REQUIRED');

    // Must NOT be allowed to issue parental consent tokens without ADULT attestation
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

  it('invalidates cached Clerk sessions on webhook revocation and bypasses cache on session minting', async () => {
    const clerkService = await import('../src/services/clerk.service.js');
    const token = mockClerkJwt('user_clerk_cache_1', 'sess_cache_1');
    const onboard = await request(app)
      .post('/api/v1/auth/clerk/onboarding')
      .set('Authorization', `Bearer ${token}`)
      .send({
        username: 'CacheCheckUser',
        name: 'Cache User',
        consentAccepted: true,
        isAdultConfirmed: true,
      });
    expect(onboard.status).toBe(201);

    // Onboarding already checked Clerk live (skipCache: true) and warmed the cache.
    expect(mockGetSession).toHaveBeenCalledTimes(1);
    mockGetSession.mockClear();

    // Cached hit avoids calling Clerk again.
    await clerkService.assertActiveClerkSession('sess_cache_1', 'user_clerk_cache_1');
    expect(mockGetSession).toHaveBeenCalledTimes(0);

    // Webhook revokes session and evicts cache entry
    const payloadStr = JSON.stringify({
      type: 'session.revoked',
      data: { id: 'sess_cache_1', user_id: 'user_clerk_cache_1' },
    });
    const wh = await request(app)
      .post('/api/v1/auth/clerk/webhook')
      .set('Content-Type', 'application/json')
      .set(signWebhookPayload(payloadStr, { id: 'msg_cache_revoke_1' }))
      .send(payloadStr);
    expect(wh.status).toBe(200);

    // Next assertActiveClerkSession MUST hit Clerk again instead of trusting stale cache
    mockGetSession.mockResolvedValueOnce({ status: 'revoked', userId: 'user_clerk_cache_1' });
    await expect(
      clerkService.assertActiveClerkSession('sess_cache_1', 'user_clerk_cache_1'),
    ).rejects.toThrow(/ended/i);
    expect(mockGetSession).toHaveBeenCalledTimes(1);

    // Session-minting endpoint also checks Clerk live (skipCache: true)
    const token2 = mockClerkJwt('user_clerk_cache_1', 'sess_cache_2');
    await clerkService.assertActiveClerkSession('sess_cache_2', 'user_clerk_cache_1');
    mockGetSession.mockClear();
    mockGetSession.mockResolvedValueOnce({ status: 'revoked', userId: 'user_clerk_cache_1' });
    const mint = await request(app)
      .post('/api/v1/auth/clerk/session')
      .set('Authorization', `Bearer ${token2}`);
    expect(mint.status).toBe(401);
    expect(mockGetSession).toHaveBeenCalledTimes(1);
  });

  it('caps active sessions at 10 for password logins via shared createCappedSession helper', async () => {
    const authService = await import('../src/services/auth.service.js');
    envModule.env.clerkAuthEnabled = false;
    const reg = await authService.registerUser({
      username: 'CapLoginUser',
      password: 'StrongPassword!1',
      name: 'Cap User',
      consentAccepted: true,
      isAdultConfirmed: true,
    });

    for (let i = 0; i < 12; i++) {
      await authService.loginUser({
        username: 'CapLoginUser',
        password: 'StrongPassword!1',
      });
    }

    const active = await mockPrisma.session.findMany({
      where: { userId: reg.user.id, revokedAt: null },
    });
    expect(active.length).toBeLessThanOrEqual(10);
  });
});
