import crypto from 'node:crypto';
import type { NextFunction, Response } from 'express';
import { ForbiddenError } from '../utils/errors.js';
import { CSRF_COOKIE_NAME, type AuthenticatedRequest } from './auth.js';

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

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
