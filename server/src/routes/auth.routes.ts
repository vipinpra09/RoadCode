import {
  changePasswordSchema,
  loginSchema,
  recoverAccountSchema,
  registerSchema,
} from '@roadcode/shared';
import { Router, type Response } from 'express';
import { env } from '../config/env.js';
import {
  CSRF_COOKIE_NAME,
  SESSION_COOKIE_NAME,
  requireAuth,
  type AuthenticatedRequest,
} from '../middleware/auth.js';
import { requireCsrf, requireTrustedOrigin } from '../middleware/csrf.js';
import { authRateLimiter } from '../middleware/rateLimit.js';
import { validateBody } from '../middleware/validate.js';
import {
  changePassword,
  loginUser,
  logoutSession,
  recoverAccount,
  registerUser,
} from '../services/auth.service.js';

import { AppError } from '../utils/errors.js';

export const authRouter = Router();

function setAuthCookies(
  res: Response,
  rawToken: string,
  csrfToken: string,
  expiresAt: Date,
): void {
  res.cookie(SESSION_COOKIE_NAME, rawToken, {
    httpOnly: true,
    secure: env.isProd,
    sameSite: 'lax',
    path: '/',
    expires: expiresAt,
  });

  res.cookie(CSRF_COOKIE_NAME, csrfToken, {
    httpOnly: false,
    secure: env.isProd,
    sameSite: 'lax',
    path: '/',
    expires: expiresAt,
  });
}

function clearAuthCookies(res: Response): void {
  res.clearCookie(SESSION_COOKIE_NAME, {
    httpOnly: true,
    secure: env.isProd,
    sameSite: 'lax',
    path: '/',
  });
  res.clearCookie(CSRF_COOKIE_NAME, {
    httpOnly: false,
    secure: env.isProd,
    sameSite: 'lax',
    path: '/',
  });
}

authRouter.post(
  '/register',
  requireTrustedOrigin,
  authRateLimiter,
  validateBody(registerSchema),
  async (req, res, next) => {
    try {
      const result = await registerUser({
        name: req.body.name,
        course: req.body.course,
        department: req.body.department,
        username: req.body.username,
        password: req.body.password,
        userAgent: req.get('user-agent'),
        ipAddress: req.ip,
        consentAccepted: req.body.consentAccepted,
        aiConsent: req.body.aiConsent,
        isAdultConfirmed: req.body.isAdultConfirmed,
        parentalConsentToken: req.body.parentalConsentToken,
      });

      setAuthCookies(res, result.rawToken, result.csrfToken, result.expiresAt);

      res.status(201).json({
        success: true,
        data: {
          user: result.user,
          recoveryCode: result.recoveryCode,
          csrfToken: result.csrfToken,
        },
      });
    } catch (err) {
      next(err);
    }
  },
);

authRouter.post(
  '/login',
  requireTrustedOrigin,
  authRateLimiter,
  validateBody(loginSchema),
  async (req, res, next) => {
    try {
      const result = await loginUser({
        username: req.body.username,
        password: req.body.password,
        userAgent: req.get('user-agent'),
        ipAddress: req.ip,
      });

      setAuthCookies(res, result.rawToken, result.csrfToken, result.expiresAt);

      res.json({
        success: true,
        data: {
          user: result.user,
          csrfToken: result.csrfToken,
        },
      });
    } catch (err) {
      next(err);
    }
  },
);

function finishLogout(res: Response) {
  clearAuthCookies(res);
  res.json({ success: true, data: { message: 'Logged out successfully' } });
}

authRouter.post(
  '/logout',
  requireTrustedOrigin,
  (req, res, next) => requireAuth(req, res, (error) => {
    if (error instanceof AppError && error.code === 'UNAUTHORIZED') {
      finishLogout(res);
      return;
    }
    next(error);
  }),
  requireCsrf,
  async (req: AuthenticatedRequest, res, next) => {
    try {
      if (req.sessionRecord) {
        await logoutSession(req.sessionRecord.id, {
          actorId: req.user?.id,
          role: req.user?.role,
          ipAddress: req.ip,
        });
      }
      finishLogout(res);
    } catch (err) {
      next(err);
    }
  },
);

authRouter.get('/me', requireAuth, (req: AuthenticatedRequest, res) => {
  if (req.sessionRecord) {
    res.cookie(CSRF_COOKIE_NAME, req.sessionRecord.csrfToken, {
      httpOnly: false,
      secure: env.isProd,
      sameSite: 'lax',
      path: '/',
      expires: req.sessionRecord.expiresAt,
    });
  }

  res.json({
    success: true,
    data: {
      user: {
        id: req.user!.id,
        name: req.user!.name ?? '',
        course: req.user!.course ?? '',
        department: req.user!.department ?? '',
        username: req.user!.username,
        role: req.user!.role ?? 'USER',
        status: req.user!.status ?? 'ACTIVE',
        createdAt: req.user!.createdAt.toISOString(),
        updatedAt: req.user!.updatedAt.toISOString(),
      },
      csrfToken: req.sessionRecord?.csrfToken,
    },
  });
});

authRouter.post(
  '/change-password',
  requireTrustedOrigin,
  authRateLimiter,
  requireAuth,
  requireCsrf,
  validateBody(changePasswordSchema),
  async (req: AuthenticatedRequest, res, next) => {
    try {
      await changePassword({
        userId: req.user!.id,
        currentSessionId: req.sessionRecord!.id,
        currentPassword: req.body.currentPassword,
        newPassword: req.body.newPassword,
      });

      res.json({
        success: true,
        data: { message: 'Password updated successfully' },
      });
    } catch (err) {
      next(err);
    }
  },
);

authRouter.post(
  '/recover',
  requireTrustedOrigin,
  authRateLimiter,
  validateBody(recoverAccountSchema),
  async (req, res, next) => {
    try {
      const result = await recoverAccount({
        username: req.body.username,
        recoveryCode: req.body.recoveryCode,
        newPassword: req.body.newPassword,
        userAgent: req.get('user-agent'),
        ipAddress: req.ip,
      });

      setAuthCookies(res, result.rawToken, result.csrfToken, result.expiresAt);

      res.json({
        success: true,
        data: {
          user: result.user,
          newRecoveryCode: result.newRecoveryCode,
          csrfToken: result.csrfToken,
        },
      });
    } catch (err) {
      next(err);
    }
  },
);
