import crypto from 'node:crypto';
import { createClerkClient, verifyToken } from '@clerk/backend';
import type { ReauthAction } from '@roadcode/shared';
import type { Request } from 'express';
import { env } from '../config/env.js';
import { logger } from '../config/logger.js';
import { AppError, ServiceUnavailableError, UnauthorizedError } from '../utils/errors.js';

export const STEP_UP_MAX_AGE_MINUTES = 10;

export interface VerifiedClerkToken {
  clerkUserId: string;
  clerkSessionId: string;
  issuer: string;
  factorVerificationAge: [number, number] | null;
}

export function isClerkAuthEnabled(): boolean {
  return env.clerkAuthEnabled;
}

export function isClerkConfigured(): boolean {
  if (!env.clerkPublishableKey) return false;
  if (env.clerkSecretKey) return true;
  // JWT-key-only mode skips live session lookups and relies on signed lifecycle webhooks for revocation.
  return Boolean(env.clerkJwtKey && env.clerkWebhookSigningSecret);
}

export function assertClerkReady(): void {
  if (!isClerkAuthEnabled()) {
    throw new ServiceUnavailableError(
      'Clerk authentication is not enabled on this environment.',
      'CLERK_DISABLED',
    );
  }
  if (!isClerkConfigured()) {
    throw new ServiceUnavailableError(
      'Clerk authentication is enabled but server keys are not configured.',
      'CLERK_NOT_CONFIGURED',
    );
  }
}

export function getAuthorizedParties(): string[] {
  const explicit = env.clerkAuthorizedParties.trim();
  const raw = (explicit || [env.clientUrl, env.allowedOrigins].join(','))
    .split(',')
    .map((o) => o.trim().replace(/\/+$/, ''))
    .filter(Boolean);

  if (!explicit && !env.isProd) {
    raw.push('http://localhost:5173', 'http://127.0.0.1:5173');
  }

  return Array.from(new Set(raw));
}

export function extractBearerToken(req: Request): string | null {
  const header = req.headers.authorization;
  if (!header || typeof header !== 'string') return null;
  const match = /^Bearer\s+(.+)$/i.exec(header.trim());
  if (!match) return null;
  const token = match[1].trim();
  return token.length > 0 ? token : null;
}

function getClerkIssuer(): string {
  if (env.clerkIssuer) return env.clerkIssuer;
  // Clerk publishable keys encode the Frontend API hostname followed by "$".
  const encodedHost = env.clerkPublishableKey.replace(/^pk_(live|test)_/, '');
  const host = Buffer.from(encodedHost, 'base64').toString('utf8');
  if (!/^[a-z0-9.-]+\$$/i.test(host)) {
    throw new ServiceUnavailableError('Clerk issuer is not configured.', 'CLERK_NOT_CONFIGURED');
  }
  return `https://${host.slice(0, -1)}`;
}

/**
 * Independently verifies a Clerk session JWT using @clerk/backend.
 * Fails closed when Clerk is unconfigured or if signature, issuer, expiry,
 * authorized party (`azp`), or subject claims are invalid.
 */
export async function verifyClerkSessionToken(
  token: string,
): Promise<VerifiedClerkToken> {
  assertClerkReady();

  if (!token || typeof token !== 'string' || token.split('.').length !== 3) {
    throw new UnauthorizedError('Invalid Clerk session token');
  }

  const authorizedParties = getAuthorizedParties();
  const issuer = getClerkIssuer();

  try {
    const payload = await verifyToken(token, {
      ...(env.clerkSecretKey ? { secretKey: env.clerkSecretKey } : {}),
      ...(env.clerkJwtKey ? { jwtKey: env.clerkJwtKey } : {}),
      authorizedParties,
      issuer,
      clockSkewInMs: 10_000,
    });

    const sub = typeof payload.sub === 'string' ? payload.sub.trim() : '';
    if (!sub || !sub.startsWith('user_')) {
      throw new UnauthorizedError('Invalid Clerk subject claim');
    }

    const sid = payload.sid;
    if (typeof sid !== 'string' || !/^sess_[\w-]+$/.test(sid) || sid.length > 128) {
      throw new UnauthorizedError('Invalid Clerk session claim');
    }

    if (payload.iss !== issuer || !payload.azp || !authorizedParties.includes(payload.azp)) {
      throw new UnauthorizedError('Invalid Clerk token origin or issuer');
    }

    if (payload.sts && payload.sts !== 'active') {
      throw new UnauthorizedError('Clerk session is not active');
    }

    const rawFva = payload.fva;
    const factorVerificationAge: [number, number] | null =
      Array.isArray(rawFva) &&
      rawFva.length === 2 &&
      typeof rawFva[0] === 'number' &&
      Number.isFinite(rawFva[0]) &&
      typeof rawFva[1] === 'number' &&
      Number.isFinite(rawFva[1])
        ? [rawFva[0], rawFva[1]]
        : null;

    return { clerkUserId: sub, clerkSessionId: sid, issuer, factorVerificationAge };
  } catch (err) {
    if (err instanceof UnauthorizedError || err instanceof ServiceUnavailableError) {
      throw err;
    }
    throw new UnauthorizedError('Clerk session verification failed or token expired');
  }
}

export async function verifyClerkRequestHeader(
  req: Request,
  options?: { skipCache?: boolean },
): Promise<VerifiedClerkToken> {
  const token = extractBearerToken(req);
  if (!token) {
    throw new UnauthorizedError('Missing Clerk authorization token');
  }
  const verified = await verifyClerkSessionToken(token);
  await assertActiveClerkSession(verified.clerkSessionId, verified.clerkUserId, options);
  return verified;
}

export function buildReverificationError(
  action: ReauthAction,
  level: 'first_factor' | 'multi_factor' = 'first_factor',
): AppError {
  return new AppError(
    'Please re-verify your identity before completing this sensitive action.',
    403,
    'REVERIFICATION_REQUIRED',
    {
      action,
      maxAgeMinutes: STEP_UP_MAX_AGE_MINUTES,
      clerk_error: {
        type: 'forbidden',
        reason: 'reverification-error',
        metadata: {
          reverification: {
            level,
            afterMinutes: STEP_UP_MAX_AGE_MINUTES,
          },
        },
      },
    },
  );
}

/**
 * Verifies a recent provider step-up factor verification (`fva` claim) bound to the
 * authenticated user and Clerk session. Fails closed when `fva` is absent or stale.
 */
export async function verifyClerkReauthentication(
  req: Request,
  expected: {
    clerkUserId?: string | null;
    clerkSessionId?: string | null;
    action: ReauthAction;
  },
): Promise<VerifiedClerkToken> {
  if (!expected.clerkUserId) {
    throw new UnauthorizedError('Verified Clerk reauthentication is required');
  }
  const verified = await verifyClerkRequestHeader(req);
  if (verified.clerkUserId !== expected.clerkUserId) {
    throw new UnauthorizedError('Clerk identity does not match the signed-in account');
  }
  if (expected.clerkSessionId && verified.clerkSessionId !== expected.clerkSessionId) {
    throw new UnauthorizedError('Clerk session does not match the current browser session');
  }

  const fva = verified.factorVerificationAge;
  if (!fva) {
    throw buildReverificationError(expected.action, 'first_factor');
  }
  const [firstFactorAge, secondFactorAge] = fva;
  if (firstFactorAge < 0 || firstFactorAge > STEP_UP_MAX_AGE_MINUTES) {
    throw buildReverificationError(expected.action, secondFactorAge >= 0 ? 'multi_factor' : 'first_factor');
  }
  if (secondFactorAge >= 0 && secondFactorAge > STEP_UP_MAX_AGE_MINUTES) {
    throw buildReverificationError(expected.action, 'multi_factor');
  }

  return verified;
}

export async function deleteClerkUserIdentity(
  clerkUserId: string,
): Promise<'deleted' | 'not_configured' | 'failed'> {
  if (!env.clerkSecretKey) return 'not_configured';
  try {
    const client = createClerkClient({ secretKey: env.clerkSecretKey });
    await client.users.deleteUser(clerkUserId);
    return 'deleted';
  } catch (err: unknown) {
    if (typeof err === 'object' && err !== null && 'status' in err && err.status === 404) {
      return 'deleted';
    }
    logger.error({ err, clerkUserId }, 'Failed to delete Clerk user identity during account erasure');
    return 'failed';
  }
}

const activeSessions = new Map<string, number>();

export function invalidateCachedClerkSession(clerkSessionId: string): void {
  const marker = `:${clerkSessionId}:`;
  for (const key of activeSessions.keys()) {
    if (key.includes(marker)) activeSessions.delete(key);
  }
}

export function invalidateCachedClerkUserSessions(clerkUserId: string): void {
  const suffix = `:${clerkUserId}`;
  for (const key of activeSessions.keys()) {
    if (key.endsWith(suffix)) activeSessions.delete(key);
  }
}

export async function assertActiveClerkSession(
  sessionId: string,
  userId: string,
  options?: { skipCache?: boolean },
): Promise<void> {
  // JWT-key-only installs rely on signed lifecycle webhooks for local session revocation.
  if (!env.clerkSecretKey) {
    if (!env.clerkWebhookSigningSecret) {
      throw new ServiceUnavailableError(
        'Clerk session revocation is not configured.',
        'CLERK_NOT_CONFIGURED',
      );
    }
    return;
  }

  const cacheKey = `${getClerkIssuer()}:${sessionId}:${userId}`;
  const now = Date.now();
  if (!options?.skipCache && (activeSessions.get(cacheKey) ?? 0) > now) return;

  const client = createClerkClient({ secretKey: env.clerkSecretKey });
  const session = await client.sessions.getSession(sessionId).catch((err: unknown) => {
    if (typeof err === 'object' && err !== null && 'status' in err && err.status === 404) {
      throw new UnauthorizedError('Clerk session has ended');
    }
    throw new ServiceUnavailableError('Could not contact Clerk. Please try again.', 'CLERK_UNAVAILABLE');
  });
  if (session.status !== 'active' || session.userId !== userId) {
    activeSessions.delete(cacheKey);
    throw new UnauthorizedError('Clerk session has ended');
  }

  activeSessions.delete(cacheKey);
  const oldest = activeSessions.keys().next().value;
  if (activeSessions.size >= 1000 && oldest !== undefined) activeSessions.delete(oldest);
  activeSessions.set(cacheKey, now + 60_000);
}

const WEBHOOK_TOLERANCE_SECONDS = 5 * 60;

/**
 * Verifies Svix webhook signatures sent by Clerk against the raw request body.
 * Enforces timestamp tolerance (5 min) to prevent replay attacks and uses
 * constant-time comparison across all versioned signatures.
 */
export function verifyClerkWebhookSignature(
  rawBody: Buffer | string,
  headers: {
    svixId?: string;
    svixTimestamp?: string;
    svixSignature?: string;
  },
): { eventId: string } {
  const secret = env.clerkWebhookSigningSecret;
  if (!secret) {
    throw new ServiceUnavailableError(
      'Webhook signing secret is not configured',
      'WEBHOOK_NOT_CONFIGURED',
    );
  }

  const svixId = headers.svixId?.trim();
  const svixTimestamp = headers.svixTimestamp?.trim();
  const svixSignature = headers.svixSignature?.trim();

  if (!svixId || !svixTimestamp || !svixSignature) {
    throw new UnauthorizedError('Missing webhook signature headers');
  }

  const tsNum = Number(svixTimestamp);
  if (!Number.isFinite(tsNum)) {
    throw new UnauthorizedError('Invalid webhook timestamp');
  }

  const nowSec = Math.floor(Date.now() / 1000);
  if (Math.abs(nowSec - tsNum) > WEBHOOK_TOLERANCE_SECONDS) {
    throw new UnauthorizedError('Webhook timestamp outside allowed tolerance');
  }

  const secretKey = secret.startsWith('whsec_') ? secret.slice('whsec_'.length) : secret;
  const keyBytes = Buffer.from(secretKey, 'base64');
  const bodyStr = Buffer.isBuffer(rawBody) ? rawBody.toString('utf8') : rawBody;
  const signedContent = `${svixId}.${svixTimestamp}.${bodyStr}`;
  const expectedSig = crypto
    .createHmac('sha256', keyBytes)
    .update(signedContent)
    .digest('base64');
  const expectedBuf = Buffer.from(expectedSig, 'utf8');

  const candidates = svixSignature
    .split(' ')
    .map((part) => part.trim())
    .filter((part) => part.startsWith('v1,'))
    .map((part) => part.slice(3));

  const valid = candidates.some((candidate) => {
    const candBuf = Buffer.from(candidate, 'utf8');
    if (candBuf.length !== expectedBuf.length) return false;
    return crypto.timingSafeEqual(candBuf, expectedBuf);
  });

  if (!valid) {
    throw new UnauthorizedError('Invalid webhook signature');
  }

  return { eventId: svixId };
}
