import request from 'supertest';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { createMockPrisma } from './helpers/mockPrisma.js';

const mockPrisma = createMockPrisma();
vi.mock('../src/db/prisma.js', () => ({ prisma: mockPrisma, checkDatabaseConnection: async () => undefined }));

let app: ReturnType<(typeof import('../src/app.js'))['createApp']>;

beforeAll(async () => {
  process.env.NODE_ENV = 'test';
  const mod = await import('../src/app.js');
  app = mod.createApp();
});

beforeEach(() => {
  mockPrisma.reset();
});

describe('Authentication & Session Security', () => {
  it('registers a user with username + password only, issues HTTP-only session cookie, CSRF token, and one-time recovery code', async () => {
    const res = await request(app).post('/api/v1/auth/register').send({
      username: 'Vipin_Dev',
      password: 'StrongPass123!',
      confirmPassword: 'StrongPass123!',
      consentAccepted: true,
      isAdultConfirmed: true,
    });

    expect(res.status).toBe(201);
    expect(res.body.success).toBe(true);
    expect(res.body.data.user.username).toBe('Vipin_Dev');
    expect(res.body.data.user.passwordHash).toBeUndefined();
    expect(res.body.data.recoveryCode).toMatch(/^ROADCODE-/);
    expect(res.body.data.csrfToken).toBeTruthy();

    const cookies = res.headers['set-cookie'] as unknown as string[];
    expect(cookies.some((c) => c.startsWith('roadcode_session=') && c.includes('HttpOnly'))).toBe(
      true,
    );
  });

  it('enforces case-insensitive username uniqueness', async () => {
    await request(app).post('/api/v1/auth/register').send({
      username: 'AlexCoder',
      password: 'StrongPass123!',
      confirmPassword: 'StrongPass123!',
      consentAccepted: true,
      isAdultConfirmed: true,
    });

    const dup = await request(app).post('/api/v1/auth/register').send({
      username: 'alexcoder',
      password: 'AnotherPass123!',
      confirmPassword: 'AnotherPass123!',
      consentAccepted: true,
      isAdultConfirmed: true,
    });

    expect(dup.status).toBe(409);
    expect(dup.body.success).toBe(false);
  });

  it('validates password complexity and mismatch rules', async () => {
    const weak = await request(app).post('/api/v1/auth/register').send({
      username: 'tester1',
      password: 'password',
      confirmPassword: 'password',
      consentAccepted: true,
      isAdultConfirmed: true,
    });
    expect(weak.status).toBe(400);

    const mismatch = await request(app).post('/api/v1/auth/register').send({
      username: 'tester2',
      password: 'StrongPass123!',
      confirmPassword: 'StrongPass124!',
      consentAccepted: true,
      isAdultConfirmed: true,
    });
    expect(mismatch.status).toBe(400);
  });

  it('rejects cross-origin form submissions to public auth endpoints', async () => {
    await request(app).post('/api/v1/auth/register').send({
      username: 'AttackerAccount',
      password: 'StrongPass123!',
      confirmPassword: 'StrongPass123!',
      consentAccepted: true,
      isAdultConfirmed: true,
    });

    const login = await request(app)
      .post('/api/v1/auth/login')
      .set('Origin', 'https://attacker.example')
      .type('form')
      .send({ username: 'AttackerAccount', password: 'StrongPass123!' });

    expect(login.status).toBe(403);
    expect(login.body.error.code).toBe('UNTRUSTED_ORIGIN');
    expect(login.headers['set-cookie']).toBeUndefined();

    // Same-origin requests (e.g. production Workers domain) must be allowed
    const sameOriginLogin = await request(app)
      .post('/api/v1/auth/login')
      .set('Host', 'roadcode.zunoweb.workers.dev')
      .set('X-Forwarded-Proto', 'https')
      .set('Origin', 'https://roadcode.zunoweb.workers.dev')
      .send({ username: 'AttackerAccount', password: 'StrongPass123!' });
    expect(sameOriginLogin.status).toBe(200);
  });

  it('logs in, accesses /auth/me, enforces CSRF on logout, and revokes session on logout', async () => {
    await request(app).post('/api/v1/auth/register').send({
      username: 'LearnerOne',
      password: 'StrongPass123!',
      confirmPassword: 'StrongPass123!',
      consentAccepted: true,
      isAdultConfirmed: true,
    });

    const loginRes = await request(app).post('/api/v1/auth/login').send({
      username: 'learnerone',
      password: 'StrongPass123!',
    });

    expect(loginRes.status).toBe(200);
    const cookies = loginRes.headers['set-cookie'] as unknown as string[];
    const csrfToken = loginRes.body.data.csrfToken;

    const meRes = await request(app).get('/api/v1/auth/me').set('Cookie', cookies);
    expect(meRes.status).toBe(200);
    expect(meRes.body.data.user.username).toBe('LearnerOne');

    // Logout without CSRF must be rejected
    const badLogout = await request(app).post('/api/v1/auth/logout').set('Cookie', cookies);
    expect(badLogout.status).toBe(403);

    // Valid logout revokes session
    const logoutRes = await request(app)
      .post('/api/v1/auth/logout')
      .set('Cookie', cookies)
      .set('X-CSRF-Token', csrfToken);
    expect(logoutRes.status).toBe(200);

    const retry = await request(app)
      .post('/api/v1/auth/logout')
      .set('Cookie', cookies)
      .set('X-CSRF-Token', csrfToken);
    expect(retry.status).toBe(200);
    expect(retry.headers['set-cookie']).toBeDefined();

    const meAfterLogout = await request(app)
      .get('/api/v1/auth/me')
      .set('Cookie', cookies);
    expect(meAfterLogout.status).toBe(401);
  });

  it('allows password recovery using one-time recovery code and rejects reuse', async () => {
    const reg = await request(app).post('/api/v1/auth/register').send({
      username: 'RecoverUser',
      password: 'StrongPass123!',
      confirmPassword: 'StrongPass123!',
      consentAccepted: true,
      isAdultConfirmed: true,
    });

    const code = reg.body.data.recoveryCode;

    const recRes = await request(app).post('/api/v1/auth/recover').send({
      username: 'RecoverUser',
      recoveryCode: code,
      newPassword: 'NewStrongPass456!',
      confirmNewPassword: 'NewStrongPass456!',
    });
    expect(recRes.status).toBe(200);
    expect(recRes.body.data.newRecoveryCode).toMatch(/^ROADCODE-/);

    // Reusing the old recovery code must fail
    const reuseRes = await request(app).post('/api/v1/auth/recover').send({
      username: 'RecoverUser',
      recoveryCode: code,
      newPassword: 'AnotherPass789!',
      confirmNewPassword: 'AnotherPass789!',
    });
    expect(reuseRes.status).toBe(401);

    // Logging in with new password succeeds
    const login = await request(app).post('/api/v1/auth/login').send({
      username: 'RecoverUser',
      password: 'NewStrongPass456!',
    });
    expect(login.status).toBe(200);
  });

  it('rejects registration without mandatory consent or age/parental verification', async () => {
    const noConsent = await request(app).post('/api/v1/auth/register').send({
      username: 'NoConsentUser',
      password: 'StrongPass123!',
      confirmPassword: 'StrongPass123!',
      consentAccepted: false,
      isAdultConfirmed: true,
    });
    expect(noConsent.status).toBe(400);

    const minorNoToken = await request(app).post('/api/v1/auth/register').send({
      username: 'MinorNoToken',
      password: 'StrongPass123!',
      confirmPassword: 'StrongPass123!',
      consentAccepted: true,
      isAdultConfirmed: false,
    });
    expect(minorNoToken.status).toBe(400);
  });

  it('enforces strict CORS origins, CSP headers, and separate live/ready health endpoints', async () => {
    const live = await request(app).get('/api/v1/health/live');
    expect(live.status).toBe(200);
    expect(live.body.data.status).toBe('alive');
    expect(live.headers['content-security-policy']).toBeTruthy();

    const ready = await request(app).get('/api/v1/health/ready');
    expect(ready.status).toBe(200);
    expect(ready.body.data.status).toBe('ready');

    const evilCors = await request(app)
      .get('/api/v1/health/live')
      .set('Origin', 'https://attacker-app.vercel.app');
    expect(evilCors.headers['access-control-allow-origin']).toBeUndefined();
  });

  it('requires valid currentPassword when changing username', async () => {
    const regRes = await request(app).post('/api/v1/auth/register').send({
      username: 'RenameUser',
      password: 'StrongPass123!',
      confirmPassword: 'StrongPass123!',
      consentAccepted: true,
      isAdultConfirmed: true,
    });
    expect(regRes.status).toBe(201);
    const cookies = regRes.headers['set-cookie'] as unknown as string[];
    const csrfToken = regRes.body.data.csrfToken;

    const wrongPwRes = await request(app)
      .put('/api/v1/users/username')
      .set('Cookie', cookies)
      .set('X-CSRF-Token', csrfToken)
      .send({
        username: 'RenamedUser',
        currentPassword: 'WrongPassword123!',
      });
    expect(wrongPwRes.status).toBe(401);

    const rightPwRes = await request(app)
      .put('/api/v1/users/username')
      .set('Cookie', cookies)
      .set('X-CSRF-Token', csrfToken)
      .send({
        username: 'RenamedUser',
        currentPassword: 'StrongPass123!',
      });
    expect(rightPwRes.status).toBe(200);
    expect(rightPwRes.body.data.user.username).toBe('RenamedUser');
  });

  it('stores user name on registration, exposes it on /auth/me, and updates it via /users/profile', async () => {
    const regRes = await request(app).post('/api/v1/auth/register').send({
      name: 'Ananya Sharma',
      username: 'AnanyaDev',
      password: 'StrongPass123!',
      confirmPassword: 'StrongPass123!',
      consentAccepted: true,
      isAdultConfirmed: true,
    });
    expect(regRes.status).toBe(201);
    expect(regRes.body.data.user.name).toBe('Ananya Sharma');

    const cookies = regRes.headers['set-cookie'] as unknown as string[];
    const csrfToken = regRes.body.data.csrfToken;

    const meRes = await request(app).get('/api/v1/auth/me').set('Cookie', cookies);
    expect(meRes.status).toBe(200);
    expect(meRes.body.data.user.name).toBe('Ananya Sharma');

    const updateRes = await request(app)
      .put('/api/v1/users/profile')
      .set('Cookie', cookies)
      .set('X-CSRF-Token', csrfToken)
      .send({ name: 'Ananya S.' });
    expect(updateRes.status).toBe(200);
    expect(updateRes.body.data.user.name).toBe('Ananya S.');
    expect(updateRes.body.data.user.course).toBe('');
    expect(updateRes.body.data.user.department).toBe('');
  });

  it('stores optional course and department on registration and returns them on /auth/me', async () => {
    const regRes = await request(app).post('/api/v1/auth/register').send({
      name: 'Rohan Verma',
      course: 'B.Tech',
      department: 'Computer Science',
      username: 'RohanCS',
      password: 'StrongPass123!',
      confirmPassword: 'StrongPass123!',
      consentAccepted: true,
      isAdultConfirmed: true,
    });
    expect(regRes.status).toBe(201);
    expect(regRes.body.data.user.course).toBe('B.Tech');
    expect(regRes.body.data.user.department).toBe('Computer Science');

    const cookies = regRes.headers['set-cookie'] as unknown as string[];
    const csrfToken = regRes.body.data.csrfToken;

    const meRes = await request(app).get('/api/v1/auth/me').set('Cookie', cookies);
    expect(meRes.status).toBe(200);
    expect(meRes.body.data.user.course).toBe('B.Tech');
    expect(meRes.body.data.user.department).toBe('Computer Science');

    const updateRes = await request(app)
      .put('/api/v1/users/profile')
      .set('Cookie', cookies)
      .set('X-CSRF-Token', csrfToken)
      .send({ name: 'Rohan Verma', course: 'M.Tech', department: 'AI & ML' });
    expect(updateRes.status).toBe(200);
    expect(updateRes.body.data.user.course).toBe('M.Tech');
    expect(updateRes.body.data.user.department).toBe('AI & ML');
  });
});
