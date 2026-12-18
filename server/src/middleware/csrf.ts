import crypto from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';
import { env } from '../config/env.js';
import { ForbiddenError } from '../utils/errors.js';
import { CSRF_COOKIE_NAME, type AuthenticatedRequest } from './auth.js';

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);
const trustedOrigins = new Set(
  [env.clientUrl, env.allowedOrigins]
    .join(',')
    .split(',')
    .map((origin) => origin.trim().replace(/\/+$/, ''))
    .filter(Boolean),
);
if (!env.isProd) {
  trustedOrigins.add('http://localhost:5173');
  trustedOrigins.add('http://127.0.0.1:5173');
}

function getRequestOrigin(req: Request): string | null {
  const rawHost = (req.get('x-forwarded-host') || req.get('host') || '').split(',')[0].trim();
  if (!rawHost) return null;
  const rawProto = (req.get('x-forwarded-proto') || req.protocol || 'https').split(',')[0].trim();
  return `${rawProto}://${rawHost}`;
}

export function requireTrustedOrigin(
  req: Request,
  _res: Response,
  next: NextFunction,
): void {
  const rawOrigin = req.get('origin');
  if (rawOrigin) {
    const origin = rawOrigin.trim().replace(/\/+$/, '');
    const requestOrigin = getRequestOrigin(req);
    const isSameOrigin = requestOrigin !== null && origin === requestOrigin;
    if (!isSameOrigin && !trustedOrigins.has(origin)) {
      next(new ForbiddenError('Request origin is not trusted', 'UNTRUSTED_ORIGIN'));
      return;
    }
  }
  next();
}

function safeEqual(a: string, b: string): boolean {
  const bufA = Buffer.from(a);
  const bufB = Buffer.from(b);
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

/**
 * Verifies the CSRF header matches both the CSRF cookie and the server-side session CSRF token
 * on state-changing requests for authenticated sessions.
 */
export function requireCsrf(
  req: AuthenticatedRequest,
  _res: Response,
  next: NextFunction,
): void {
  if (SAFE_METHODS.has(req.method)) {
    return next();
  }

  const headerToken = req.headers['x-csrf-token'];
  const cookieToken = req.cookies?.[CSRF_COOKIE_NAME];

  if (typeof headerToken !== 'string' || typeof cookieToken !== 'string') {
    return next(new ForbiddenError('Missing CSRF token'));
  }

  if (!safeEqual(headerToken, cookieToken)) {
    return next(new ForbiddenError('Invalid CSRF token'));
  }

  if (req.sessionRecord && !safeEqual(headerToken, req.sessionRecord.csrfToken)) {
    return next(new ForbiddenError('CSRF session mismatch'));
  }

  next();
}
