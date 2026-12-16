import type { NextFunction, Request, Response } from 'express';
import { prisma } from '../db/prisma.js';
import { hashSessionToken } from '../utils/crypto.js';
import { UnauthorizedError } from '../utils/errors.js';

export const SESSION_COOKIE_NAME = 'zuno_session';
export const CSRF_COOKIE_NAME = 'zuno_csrf';

export interface AuthenticatedRequest extends Request {
  user?: {
    id: string;
    name: string;
    username: string;
    createdAt: Date;
    updatedAt: Date;
  };
  sessionRecord?: {
    id: string;
    csrfToken: string;
    expiresAt: Date;
  };
}

export async function requireAuth(
  req: AuthenticatedRequest,
  _res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const rawToken = req.cookies?.[SESSION_COOKIE_NAME];
    if (!rawToken || typeof rawToken !== 'string') {
      throw new UnauthorizedError('Authentication required');
    }

    const tokenHash = hashSessionToken(rawToken);
    const session = await prisma.session.findUnique({
      where: { tokenHash },
      include: {
        user: {
          select: {
            id: true,
            name: true,
            username: true,
            createdAt: true,
            updatedAt: true,
          },
        },
      },
    });

    if (!session || session.revokedAt || session.expiresAt <= new Date()) {
      throw new UnauthorizedError('Session expired or invalid');
    }

    req.user = session.user;
    req.sessionRecord = {
      id: session.id,
      csrfToken: session.csrfToken,
      expiresAt: session.expiresAt,
    };

    next();
  } catch (err) {
    next(err);
  }
}

export async function optionalAuth(
  req: AuthenticatedRequest,
  _res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const rawToken = req.cookies?.[SESSION_COOKIE_NAME];
    if (!rawToken || typeof rawToken !== 'string') {
      return next();
    }

    const tokenHash = hashSessionToken(rawToken);
    const session = await prisma.session.findUnique({
      where: { tokenHash },
      include: {
        user: {
          select: {
            id: true,
            name: true,
            username: true,
            createdAt: true,
            updatedAt: true,
          },
        },
      },
    });

    if (session && !session.revokedAt && session.expiresAt > new Date()) {
      req.user = session.user;
      req.sessionRecord = {
        id: session.id,
        csrfToken: session.csrfToken,
        expiresAt: session.expiresAt,
      };
    }
    next();
  } catch {
    next();
  }
}
