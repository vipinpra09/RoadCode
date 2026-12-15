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
});

describe('Authentication & Session Security', () => {
  it('registers a user with username + password only, issues HTTP-only session cookie, CSRF token, and one-time recovery code', async () => {
    const res = await request(app).post('/api/v1/auth/register').send({
      username: 'Vipin_Dev',
      password: 'StrongPass123!',
      confirmPassword: 'StrongPass123!',
    });

    expect(res.status).toBe(201);
    expect(res.body.success).toBe(true);
    expect(res.body.data.user.username).toBe('Vipin_Dev');
    expect(res.body.data.user.passwordHash).toBeUndefined();
    expect(res.body.data.recoveryCode).toMatch(/^ZUNO-/);
    expect(res.body.data.csrfToken).toBeTruthy();

    const cookies = res.headers['set-cookie'] as unknown as string[];
    expect(cookies.some((c) => c.startsWith('zuno_session=') && c.includes('HttpOnly'))).toBe(
      true,
    );
  });

  it('enforces case-insensitive username uniqueness', async () => {
    await request(app).post('/api/v1/auth/register').send({
      username: 'AlexCoder',
      password: 'StrongPass123!',
      confirmPassword: 'StrongPass123!',
    });

    const dup = await request(app).post('/api/v1/auth/register').send({
      username: 'alexcoder',
      password: 'AnotherPass123!',
      confirmPassword: 'AnotherPass123!',
    });

    expect(dup.status).toBe(409);
    expect(dup.body.success).toBe(false);
  });

  it('validates password complexity and mismatch rules', async () => {
    const weak = await request(app).post('/api/v1/auth/register').send({
      username: 'tester1',
      password: 'password',
      confirmPassword: 'password',
    });
    expect(weak.status).toBe(400);

    const mismatch = await request(app).post('/api/v1/auth/register').send({
      username: 'tester2',
      password: 'StrongPass123!',
      confirmPassword: 'StrongPass124!',
    });
    expect(mismatch.status).toBe(400);
  });

  it('logs in, accesses /auth/me, enforces CSRF on logout, and revokes session on logout', async () => {
    await request(app).post('/api/v1/auth/register').send({
      username: 'LearnerOne',
      password: 'StrongPass123!',
      confirmPassword: 'StrongPass123!',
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
    });

    const code = reg.body.data.recoveryCode;

    const recRes = await request(app).post('/api/v1/auth/recover').send({
      username: 'RecoverUser',
      recoveryCode: code,
      newPassword: 'NewStrongPass456!',
      confirmNewPassword: 'NewStrongPass456!',
    });
    expect(recRes.status).toBe(200);
    expect(recRes.body.data.newRecoveryCode).toMatch(/^ZUNO-/);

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
});
