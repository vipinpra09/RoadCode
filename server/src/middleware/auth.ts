import type { NextFunction, Request, Response } from 'express';
import { prisma } from '../db/prisma.js';
import { hashSessionToken } from '../utils/crypto.js';
import { ForbiddenError, UnauthorizedError } from '../utils/errors.js';

export const SESSION_COOKIE_NAME = 'zuno_session';
export const CSRF_COOKIE_NAME = 'zuno_csrf';

export interface AuthenticatedRequest extends Request {
  user?: {
    id: string;
    name: string;
    username: string;
    role: 'USER' | 'ADMIN';
    status: 'ACTIVE' | 'SUSPENDED';
    createdAt: Date;
    updatedAt: Date;
  };
  sessionRecord?: {
    id: string;
    csrfToken: string;
    expiresAt: Date;
  };
}

const LAST_ACTIVE_TOUCH_MS = 5 * 60 * 1000;
const recentActivityTouch = new Map<string, number>();

function touchUserActivity(userId: string) {
  const now = Date.now();
  const prev = recentActivityTouch.get(userId) ?? 0;
  if (now - prev < LAST_ACTIVE_TOUCH_MS) return;
  recentActivityTouch.set(userId, now);
  if (recentActivityTouch.size > 2000) {
    const firstKey = recentActivityTouch.keys().next().value;
    if (firstKey) recentActivityTouch.delete(firstKey);
  }
  void prisma.user
    .update({
      where: { id: userId },
      data: { lastActiveAt: new Date(now) },
    })
    .catch(() => {});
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
            role: true,
            status: true,
            createdAt: true,
            updatedAt: true,
          },
        },
      },
    });

    if (!session || session.revokedAt || session.expiresAt <= new Date()) {
      throw new UnauthorizedError('Session expired or invalid');
    }

    if (session.user.status === 'SUSPENDED') {
      throw new ForbiddenError(
        'This account has been suspended by an administrator.',
        'ACCOUNT_SUSPENDED',
      );
    }

    req.user = {
      ...session.user,
      role: (session.user.role ?? 'USER') as 'USER' | 'ADMIN',
      status: (session.user.status ?? 'ACTIVE') as 'ACTIVE' | 'SUSPENDED',
    };
    req.sessionRecord = {
      id: session.id,
      csrfToken: session.csrfToken,
      expiresAt: session.expiresAt,
    };

    touchUserActivity(session.user.id);
    next();
  } catch (err) {
    next(err);
  }
}

export const authenticateUser = requireAuth;

export function requireAdmin(
  req: AuthenticatedRequest,
  _res: Response,
  next: NextFunction,
): void {
  if (!req.user) {
    next(new UnauthorizedError('Authentication required'));
    return;
  }
  if (req.user.role !== 'ADMIN') {
    next(new ForbiddenError('Administrator privileges are required', 'ADMIN_REQUIRED'));
    return;
  }
  next();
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
            role: true,
            status: true,
            createdAt: true,
            updatedAt: true,
          },
        },
      },
    });

    if (
      session &&
      !session.revokedAt &&
      session.expiresAt > new Date() &&
      session.user.status !== 'SUSPENDED'
    ) {
      req.user = {
        ...session.user,
        role: (session.user.role ?? 'USER') as 'USER' | 'ADMIN',
        status: (session.user.status ?? 'ACTIVE') as 'ACTIVE' | 'SUSPENDED',
      };
      req.sessionRecord = {
        id: session.id,
        csrfToken: session.csrfToken,
        expiresAt: session.expiresAt,
      };
    }

    next();
  } catch (err) {
    next(err);
  }
}
