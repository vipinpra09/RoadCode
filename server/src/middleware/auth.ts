import type { NextFunction, Request, Response } from 'express';
import { env } from '../config/env.js';
import { prisma } from '../db/prisma.js';
import { assertActiveClerkSession } from '../services/clerk.service.js';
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
    authProvider: 'LEGACY' | 'LEGACY_LINKED' | 'CLERK';
    clerkLinked: boolean;
    hasPassword: boolean;
    clerkUserId?: string | null;
    createdAt: Date;
    updatedAt: Date;
  };
  sessionRecord?: {
    id: string;
    csrfToken: string;
    expiresAt: Date;
    clerkSessionId?: string | null;
    authMethod?: string;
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
      clerkSessionId?: string | null;
      clerkUserId?: string | null;
      authMethod?: string;
      user: {
        id: string;
        name: string;
        course: string;
        department: string;
        username: string;
        role: string;
        status: string;
        authProvider?: string;
        clerkUserId?: string | null;
        hasPassword?: boolean;
        passwordHash?: string | null;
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
        clerkSessionId: string | null;
        sessionClerkUserId: string | null;
        authMethod: string;
        userId: string;
        name: string;
        course: string;
        department: string;
        username: string;
        role: string;
        status: string;
        authProvider: string;
        clerkUserId: string | null;
        hasPassword: boolean;
        createdAt: Date;
        updatedAt: Date;
      };
      const rows = await prisma.$queryRaw<SessionUserRow[]>`
        SELECT
          s."id" AS "sessionId",
          s."csrfToken",
          s."expiresAt",
          s."revokedAt",
          s."clerkSessionId",
          s."clerkUserId" AS "sessionClerkUserId",
          s."authMethod",
          u."id" AS "userId",
          u."name",
          u."course",
          u."department",
          u."username",
          u."role"::text AS "role",
          u."status"::text AS "status",
          u."authProvider",
          u."clerkUserId",
          (u."passwordHash" IS NOT NULL) AS "hasPassword",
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
          clerkSessionId: row.clerkSessionId,
          clerkUserId: row.sessionClerkUserId,
          authMethod: row.authMethod,
          user: {
            id: row.userId,
            name: row.name,
            course: row.course,
            department: row.department,
            username: row.username,
            role: row.role,
            status: row.status,
            authProvider: row.authProvider,
            clerkUserId: row.clerkUserId,
            hasPassword: Boolean(row.hasPassword),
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
              authProvider: true,
              clerkUserId: true,
              passwordHash: true,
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

    if (
      env.restrictedPasswordLogin &&
      (session.authMethod ?? 'LEGACY') === 'LEGACY' &&
      !env.passwordLoginUserIds.includes(session.user.id)
    ) {
      throw new UnauthorizedError('Sign in with Google or GitHub to continue.');
    }

    if (session.user.status === 'SUSPENDED') {
      throw new ForbiddenError(
        'This account has been suspended by an administrator.',
        'ACCOUNT_SUSPENDED',
      );
    }

    if (session.authMethod === 'CLERK_OAUTH' || session.authMethod === 'LEGACY_CLERK') {
      if (!session.clerkSessionId || !session.clerkUserId || session.clerkUserId !== session.user.clerkUserId) {
        throw new UnauthorizedError('Session expired or invalid');
      }
      // Logout must remain available even if the identity provider is unreachable.
      if (!(req.method === 'POST' && req.path.toLowerCase().replace(/\/+$/, '') === '/logout')) {
        await assertActiveClerkSession(session.clerkSessionId, session.clerkUserId);
      }
    }

    req.user = {
      id: session.user.id,
      name: session.user.name,
      course: session.user.course ?? '',
      department: session.user.department ?? '',
      username: session.user.username,
      role: (session.user.role ?? 'USER') as 'USER' | 'ADMIN',
      status: (session.user.status ?? 'ACTIVE') as 'ACTIVE' | 'SUSPENDED',
      authProvider: (session.user.authProvider ?? 'LEGACY') as
        | 'LEGACY'
        | 'LEGACY_LINKED'
        | 'CLERK',
      clerkLinked: Boolean(session.user.clerkUserId),
      hasPassword:
        session.user.hasPassword !== undefined
          ? Boolean(session.user.hasPassword)
          : Boolean(session.user.passwordHash),
      clerkUserId: session.user.clerkUserId ?? null,
      createdAt: session.user.createdAt,
      updatedAt: session.user.updatedAt,
    };
    req.sessionRecord = {
      id: session.id,
      csrfToken: session.csrfToken,
      expiresAt: session.expiresAt,
      clerkSessionId: session.clerkSessionId ?? null,
      authMethod: session.authMethod ?? 'LEGACY',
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
