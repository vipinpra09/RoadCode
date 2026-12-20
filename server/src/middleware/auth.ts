import type { NextFunction, Request, Response } from 'express';
import { prisma } from '../db/prisma.js';
import { hashSessionToken } from '../utils/crypto.js';
import { ForbiddenError, UnauthorizedError } from '../utils/errors.js';

export const SESSION_COOKIE_NAME = 'roadcode_session';
export const CSRF_COOKIE_NAME = 'roadcode_csrf';

export interface AuthenticatedRequest extends Request {
  user?: {
    id: string;
    name: string;
    course: string;
    department: string;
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
    let session: {
      id: string;
      csrfToken: string;
      expiresAt: Date;
      revokedAt: Date | null;
      user: {
        id: string;
        name: string;
        course: string;
        department: string;
        username: string;
        role: string;
        status: string;
        createdAt: Date;
        updatedAt: Date;
      };
    } | null = null;

    if (process.env.NODE_ENV !== 'test' && typeof prisma.$queryRaw === 'function') {
      type SessionUserRow = {
        sessionId: string;
        csrfToken: string;
        expiresAt: Date;
        revokedAt: Date | null;
        userId: string;
        name: string;
        course: string;
        department: string;
        username: string;
        role: string;
        status: string;
        createdAt: Date;
        updatedAt: Date;
      };
      const rows = await prisma.$queryRaw<SessionUserRow[]>`
        SELECT
          s."id" AS "sessionId",
          s."csrfToken",
          s."expiresAt",
          s."revokedAt",
          u."id" AS "userId",
          u."name",
          u."course",
          u."department",
          u."username",
          u."role"::text AS "role",
          u."status"::text AS "status",
          u."createdAt",
          u."updatedAt"
        FROM "Session" s
        INNER JOIN "User" u ON u."id" = s."userId"
        WHERE s."tokenHash" = ${tokenHash}
        LIMIT 1
      `;
      const row = rows[0];
      if (row) {
        session = {
          id: row.sessionId,
          csrfToken: row.csrfToken,
          expiresAt: row.expiresAt instanceof Date ? row.expiresAt : new Date(row.expiresAt),
          revokedAt: row.revokedAt
            ? row.revokedAt instanceof Date
              ? row.revokedAt
              : new Date(row.revokedAt)
            : null,
          user: {
            id: row.userId,
            name: row.name,
            course: row.course,
            department: row.department,
            username: row.username,
            role: row.role,
            status: row.status,
            createdAt: row.createdAt instanceof Date ? row.createdAt : new Date(row.createdAt),
            updatedAt: row.updatedAt instanceof Date ? row.updatedAt : new Date(row.updatedAt),
          },
        };
      }
    } else {
      session = await prisma.session.findUnique({
        where: { tokenHash },
        include: {
          user: {
            select: {
              id: true,
              name: true,
              course: true,
              department: true,
              username: true,
              role: true,
              status: true,
              createdAt: true,
              updatedAt: true,
            },
          },
        },
      });
    }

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
      course: session.user.course ?? '',
      department: session.user.department ?? '',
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
