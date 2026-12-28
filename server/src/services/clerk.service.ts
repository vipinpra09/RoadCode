import crypto from 'node:crypto';
import { createClerkClient, verifyToken } from '@clerk/backend';
import type { Request } from 'express';
import { env } from '../config/env.js';
import { ServiceUnavailableError, UnauthorizedError } from '../utils/errors.js';

export interface VerifiedClerkToken {
  clerkUserId: string;
  clerkSessionId: string;
  issuer: string;
}

export function isClerkAuthEnabled(): boolean {
  return env.clerkAuthEnabled;
}

export function isClerkConfigured(): boolean {
  return Boolean(
    env.clerkPublishableKey && (env.clerkSecretKey || env.clerkJwtKey),
  );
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

    return { clerkUserId: sub, clerkSessionId: sid, issuer };
  } catch (err) {
    if (err instanceof UnauthorizedError || err instanceof ServiceUnavailableError) {
      throw err;
    }
    throw new UnauthorizedError('Clerk session verification failed or token expired');
  }
}

export async function verifyClerkRequestHeader(req: Request): Promise<VerifiedClerkToken> {
  const token = extractBearerToken(req);
  if (!token) {
    throw new UnauthorizedError('Missing Clerk authorization token');
  }
  const verified = await verifyClerkSessionToken(token);
  await assertActiveClerkSession(verified.clerkSessionId, verified.clerkUserId);
  return verified;
}

const activeSessions = new Map<string, number>();

export async function assertActiveClerkSession(sessionId: string, userId: string): Promise<void> {
  // JWT-key-only installs use signed lifecycle webhooks for local session revocation.
  if (!env.clerkSecretKey) return;

  const cacheKey = `${getClerkIssuer()}:${sessionId}:${userId}`;
  const now = Date.now();
  if ((activeSessions.get(cacheKey) ?? 0) > now) return;

  const client = createClerkClient({ secretKey: env.clerkSecretKey });
  const session = await client.sessions.getSession(sessionId).catch((err: unknown) => {
    if (typeof err === 'object' && err !== null && 'status' in err && err.status === 404) {
      throw new UnauthorizedError('Clerk session has ended');
    }
    throw new ServiceUnavailableError('Could not contact Clerk. Please try again.', 'CLERK_UNAVAILABLE');
  });
  if (session.status !== 'active' || session.userId !== userId) {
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
