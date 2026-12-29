import {
  changePasswordSchema,
  clerkLinkExistingSchema,
  clerkOnboardingSchema,
  clerkUnlinkSchema,
  loginSchema,
  reauthChallengeSchema,
  recoverAccountSchema,
  registerSchema,
} from '@roadcode/shared';
import { Router, type RequestHandler, type Response } from 'express';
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
  verifyLegacyCredentials,
} from '../services/auth.service.js';
import {
  assertClerkReady,
  isClerkAuthEnabled,
  isClerkConfigured,
  verifyClerkRequestHeader,
  verifyClerkWebhookSignature,
} from '../services/clerk.service.js';
import {
  PREAUTH_BIND_COOKIE_NAME,
  PREAUTH_COOKIE_NAME,
  cancelPreAuthChallenge,
  completeClerkOnboarding,
  createPreAuthChallenge,
  createSensitiveReauthChallenge,
  linkExistingAccountWithClerk,
  loginWithClerkSession,
  processClerkWebhookEvent,
  unlinkClerkAccount,
  verifyLegacyChallengeAndIssueSession,
} from '../services/clerkAuth.service.js';
import { AppError, ForbiddenError, NotFoundError } from '../utils/errors.js';
import {
  assertPasswordSignInAvailableForUnlink,
  getRestrictedPasswordAccountIds,
} from '../utils/passwordLoginPolicy.js';

export const authRouter = Router();

const requirePublicPasswordFlow: RequestHandler = (_req, _res, next) => {
  if (env.restrictedPasswordLogin) {
    next(new ForbiddenError('Sign in with Google or GitHub to continue.', 'CLERK_SIGN_IN_REQUIRED'));
    return;
  }
  next();
};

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

function setPreAuthCookies(
  res: Response,
  rawChallenge: string,
  browserNonce: string,
  expiresAt: Date,
): void {
  res.cookie(PREAUTH_COOKIE_NAME, rawChallenge, {
    httpOnly: true,
    secure: env.isProd,
    sameSite: 'lax',
    path: '/api/v1/auth',
    expires: expiresAt,
  });
  res.cookie(PREAUTH_BIND_COOKIE_NAME, browserNonce, {
    httpOnly: true,
    secure: env.isProd,
    sameSite: 'lax',
    path: '/api/v1/auth',
    expires: expiresAt,
  });
}

function clearPreAuthCookies(res: Response): void {
  res.clearCookie(PREAUTH_COOKIE_NAME, {
    httpOnly: true,
    secure: env.isProd,
    sameSite: 'lax',
    path: '/api/v1/auth',
  });
  res.clearCookie(PREAUTH_BIND_COOKIE_NAME, {
    httpOnly: true,
    secure: env.isProd,
    sameSite: 'lax',
    path: '/api/v1/auth',
  });
}

function maskUsername(username: string): string {
  if (username.length <= 2) return `${username[0] ?? '*'}*`;
  return `${username.slice(0, 2)}${'*'.repeat(Math.max(2, username.length - 3))}${username.slice(-1)}`;
}

authRouter.get('/config', (_req, res) => {
  const enabled = isClerkAuthEnabled();
  const configured = isClerkConfigured();
  res.json({
    success: true,
    data: {
      clerkAuthEnabled: enabled,
      clerkConfigured: configured,
      ...(env.restrictedPasswordLogin ? { restrictedPasswordLogin: true } : {}),
      // Publishable keys (pk_*) are intentionally public; secret keys are never exposed here.
      clerkPublishableKey:
        enabled && configured && env.clerkPublishableKey.startsWith('pk_')
          ? env.clerkPublishableKey
          : null,
    },
  });
});

authRouter.post(
  '/register',
  requireTrustedOrigin,
  authRateLimiter,
  requirePublicPasswordFlow,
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
  requirePublicPasswordFlow,
  validateBody(loginSchema),
  async (req, res, next) => {
    try {
      // When Clerk dual-auth is enabled, password validation alone NEVER issues a RoadCode session.
      // Fail closed if Clerk is enabled without server keys.
      if (isClerkAuthEnabled()) {
        assertClerkReady();
        const user = await verifyLegacyCredentials({
          username: req.body.username,
          password: req.body.password,
        });

        const challenge = await createPreAuthChallenge({
          userId: user.id,
          purpose: 'LEGACY_CLERK_VERIFY',
          userAgent: req.get('user-agent'),
          ipAddress: req.ip,
        });

        setPreAuthCookies(res, challenge.rawChallenge, challenge.browserNonce, challenge.expiresAt);

        res.json({
          success: true,
          data: {
            status: 'CLERK_VERIFICATION_REQUIRED',
            challengeExpiresAt: challenge.expiresAt.toISOString(),
            maskedUsername: maskUsername(user.username),
            alreadyLinked: Boolean(user.clerkUserId),
          },
        });
        return;
      }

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

authRouter.post(
  '/admin/login',
  requireTrustedOrigin,
  authRateLimiter,
  validateBody(loginSchema),
  async (req, res, next) => {
    try {
      if (!env.restrictedPasswordLogin) throw new NotFoundError();
      const result = await loginUser({
        username: req.body.username,
        password: req.body.password,
        allowedUserIds: getRestrictedPasswordAccountIds(),
        userAgent: req.get('user-agent'),
        ipAddress: req.ip,
      });
      clearPreAuthCookies(res);
      setAuthCookies(res, result.rawToken, result.csrfToken, result.expiresAt);
      res.json({ success: true, data: { user: result.user, csrfToken: result.csrfToken } });
    } catch (error) {
      next(error);
    }
  },
);

authRouter.post(
  '/clerk/verify-challenge',
  requireTrustedOrigin,
  authRateLimiter,
  requirePublicPasswordFlow,
  async (req, res, next) => {
    try {
      const verifiedClerk = await verifyClerkRequestHeader(req, { skipCache: true });
      const result = await verifyLegacyChallengeAndIssueSession({
        rawChallenge: req.cookies?.[PREAUTH_COOKIE_NAME],
        browserNonce: req.cookies?.[PREAUTH_BIND_COOKIE_NAME],
        verifiedClerk,
        ipAddress: req.ip,
        userAgent: req.get('user-agent'),
      });

      clearPreAuthCookies(res);
      setAuthCookies(res, result.rawToken, result.csrfToken, result.expiresAt);

      res.json({
        success: true,
        data: {
          user: result.user,
          linkedNow: result.linkedNow,
          csrfToken: result.csrfToken,
        },
      });
    } catch (err) {
      next(err);
    }
  },
);

authRouter.post(
  '/clerk/cancel-challenge',
  requireTrustedOrigin,
  authRateLimiter,
  async (req, res, next) => {
    try {
      await cancelPreAuthChallenge(req.cookies?.[PREAUTH_COOKIE_NAME]);
      clearPreAuthCookies(res);
      res.json({ success: true, data: { cancelled: true } });
    } catch (err) {
      next(err);
    }
  },
);

authRouter.post(
  '/clerk/session',
  requireTrustedOrigin,
  authRateLimiter,
  async (req, res, next) => {
    try {
      const verifiedClerk = await verifyClerkRequestHeader(req, { skipCache: true });
      const result = await loginWithClerkSession({
        verifiedClerk,
        existingRawToken: req.cookies?.[SESSION_COOKIE_NAME],
        ipAddress: req.ip,
        userAgent: req.get('user-agent'),
      });

      if (result.status === 'ONBOARDING_REQUIRED') {
        res.json({
          success: true,
          data: { status: 'ONBOARDING_REQUIRED' },
        });
        return;
      }

      setAuthCookies(res, result.rawToken, result.csrfToken, result.expiresAt);
      res.json({
        success: true,
        data: {
          status: 'AUTHENTICATED',
          user: result.user,
          csrfToken: result.csrfToken,
        },
      });
    } catch (err) {
      next(err);
    }
  },
);

authRouter.post(
  '/clerk/link-existing',
  requireTrustedOrigin,
  authRateLimiter,
  requirePublicPasswordFlow,
  validateBody(clerkLinkExistingSchema),
  async (req, res, next) => {
    try {
      const verifiedClerk = await verifyClerkRequestHeader(req, { skipCache: true });
      const result = await linkExistingAccountWithClerk({
        verifiedClerk,
        username: req.body.username,
        password: req.body.password,
        ipAddress: req.ip,
        userAgent: req.get('user-agent'),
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

authRouter.post(
  '/clerk/onboarding',
  requireTrustedOrigin,
  authRateLimiter,
  validateBody(clerkOnboardingSchema),
  async (req, res, next) => {
    try {
      const verifiedClerk = await verifyClerkRequestHeader(req, { skipCache: true });
      const result = await completeClerkOnboarding({
        verifiedClerk,
        existingRawToken: req.cookies?.[SESSION_COOKIE_NAME],
        data: env.restrictedPasswordLogin ? { ...req.body, name: '', course: '', department: '' } : req.body,
        ipAddress: req.ip,
        userAgent: req.get('user-agent'),
      });

      setAuthCookies(res, result.rawToken, result.csrfToken, result.expiresAt);
      res.status(result.created ? 201 : 200).json({
        success: true,
        data: {
          user: result.user,
          created: result.created,
          csrfToken: result.csrfToken,
        },
      });
    } catch (err) {
      next(err);
    }
  },
);

authRouter.post(
  '/reauth/challenge',
  requireTrustedOrigin,
  authRateLimiter,
  requireAuth,
  requireCsrf,
  validateBody(reauthChallengeSchema),
  async (req: AuthenticatedRequest, res, next) => {
    try {
      if (!req.user!.clerkLinked || !req.user!.clerkUserId) {
        throw new AppError(
          'Clerk reauthentication is only available for Clerk-linked accounts.',
          400,
          'CLERK_NOT_LINKED',
        );
      }
      const challenge = await createSensitiveReauthChallenge({
        userId: req.user!.id,
        clerkUserId: req.user!.clerkUserId,
        sessionId: req.sessionRecord!.id,
        action: req.body.action,
        ipAddress: req.ip,
        userAgent: req.get('user-agent'),
      });
      res.status(201).json({ success: true, data: challenge });
    } catch (err) {
      next(err);
    }
  },
);

authRouter.get('/clerk/unlink-policy', requireAuth, (req: AuthenticatedRequest, res, next) => {
  try {
    if (!req.user!.clerkLinked || !req.user!.hasPassword) {
      res.json({
        success: true,
        data: { allowed: false, reason: 'No alternative RoadCode password sign-in is available.' },
      });
      return;
    }
    const loginPath = assertPasswordSignInAvailableForUnlink(req.user!.id);
    res.json({ success: true, data: { allowed: true, loginPath } });
  } catch (err) {
    if (
      err instanceof AppError &&
      ['CLERK_UNLINK_WOULD_LOCK_ACCOUNT', 'PASSWORD_LOGIN_UNAVAILABLE'].includes(err.code)
    ) {
      res.json({ success: true, data: { allowed: false, reason: err.message } });
      return;
    }
    next(err);
  }
});

authRouter.post(
  '/clerk/unlink',
  requireTrustedOrigin,
  authRateLimiter,
  requireAuth,
  requireCsrf,
  validateBody(clerkUnlinkSchema),
  async (req: AuthenticatedRequest, res, next) => {
    try {
      const loginPath = await unlinkClerkAccount({
        userId: req.user!.id,
        currentPassword: req.body.currentPassword,
        ipAddress: req.ip,
        userAgent: req.get('user-agent'),
      });
      clearAuthCookies(res);
      res.json({
        success: true,
        data: { unlinked: true, loginPath },
      });
    } catch (err) {
      next(err);
    }
  },
);

authRouter.post('/clerk/webhook', async (req, res, next) => {
  try {
    const rawBody = (req as unknown as { rawBody?: Buffer }).rawBody ?? '';
    const { eventId } = verifyClerkWebhookSignature(rawBody, {
      svixId: req.get('svix-id'),
      svixTimestamp: req.get('svix-timestamp'),
      svixSignature: req.get('svix-signature'),
    });

    const payload = (req.body ?? {}) as { type?: unknown; data?: Record<string, unknown> };
    const eventType = typeof payload.type === 'string' ? payload.type : '';
    const data = payload.data && typeof payload.data === 'object' ? payload.data : {};

    const result = await processClerkWebhookEvent({
      eventId,
      eventType,
      data,
    });

    res.json({ success: true, data: result });
  } catch (err) {
    next(err);
  }
});

function finishLogout(res: Response) {
  clearAuthCookies(res);
  clearPreAuthCookies(res);
  res.json({ success: true, data: { message: 'Logged out successfully' } });
}

authRouter.post(
  '/logout',
  requireTrustedOrigin,
  (req, res, next) =>
    requireAuth(req, res, (error) => {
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
        authProvider: req.user!.authProvider ?? 'LEGACY',
        clerkLinked: Boolean(req.user!.clerkLinked),
        hasPassword: Boolean(req.user!.hasPassword),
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
      if (env.restrictedPasswordLogin && !env.passwordLoginUserIds.includes(req.user!.id)) {
        throw new ForbiddenError('This account signs in through Clerk.', 'CLERK_SIGN_IN_REQUIRED');
      }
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
        requireClerkVerification: env.restrictedPasswordLogin || isClerkAuthEnabled(),
        allowedUserIds: env.restrictedPasswordLogin ? getRestrictedPasswordAccountIds() : undefined,
      });

      clearPreAuthCookies(res);
      if (result.session) {
        setAuthCookies(res, result.session.rawToken, result.session.csrfToken, result.session.expiresAt);
      } else {
        clearAuthCookies(res);
      }

      res.json({
        success: true,
        data: {
          newRecoveryCode: result.newRecoveryCode,
          ...(result.session
            ? { user: result.user, csrfToken: result.session.csrfToken }
            : { status: 'SIGN_IN_REQUIRED' }),
        },
      });
    } catch (err) {
      next(err);
    }
  },
);
