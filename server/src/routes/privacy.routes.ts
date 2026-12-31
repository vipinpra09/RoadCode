import {
  confirmAdultAgeSchema,
  createGrievanceSchema,
  eraseAccountSchema,
  parentalConsentRequestSchema,
  updateConsentSchema,
  upsertNomineeSchema,
} from '@roadcode/shared';
import { Router } from 'express';
import { env } from '../config/env.js';
import {
  CSRF_COOKIE_NAME,
  SESSION_COOKIE_NAME,
  requireAuth,
  type AuthenticatedRequest,
} from '../middleware/auth.js';
import { requireCsrf } from '../middleware/csrf.js';
import { authRateLimiter } from '../middleware/rateLimit.js';
import { validateBody } from '../middleware/validate.js';
import {
  confirmAdultAge,
  createGrievance,
  deleteNominee,
  eraseUserAccount,
  exportUserData,
  getConsentSummary,
  getNominee,
  issueParentalConsentToken,
  revokeParentalConsentTokens,
  listGrievances,
  updateConsentPreference,
  upsertNominee,
} from '../services/privacy.service.js';
import { verifyClerkReauthentication } from '../services/clerk.service.js';
import { consumeSensitiveReauthChallenge } from '../services/clerkAuth.service.js';

export const privacyRouter = Router();

privacyRouter.use(requireAuth, requireCsrf);

privacyRouter.get('/consent', async (req: AuthenticatedRequest, res, next) => {
  try {
    const summary = await getConsentSummary(req.user!.id);
    res.json({ success: true, data: summary });
  } catch (err) {
    next(err);
  }
});

privacyRouter.post('/age-confirmation', validateBody(confirmAdultAgeSchema), async (req: AuthenticatedRequest, res, next) => {
  try {
    res.json({ success: true, data: await confirmAdultAge(req.user!.id) });
  } catch (err) {
    next(err);
  }
});

privacyRouter.put(
  '/consent',
  validateBody(updateConsentSchema),
  async (req: AuthenticatedRequest, res, next) => {
    try {
      const summary = await updateConsentPreference(req.user!.id, req.body, {
        ipAddress: req.ip,
        userAgent: req.get('user-agent'),
      });
      res.json({ success: true, data: summary });
    } catch (err) {
      next(err);
    }
  },
);

privacyRouter.get('/export', async (req: AuthenticatedRequest, res, next) => {
  try {
    const payload = await exportUserData(req.user!.id);
    res.json({ success: true, data: payload });
  } catch (err) {
    next(err);
  }
});

privacyRouter.get('/nominee', async (req: AuthenticatedRequest, res, next) => {
  try {
    const nominee = await getNominee(req.user!.id);
    res.json({ success: true, data: { nominee } });
  } catch (err) {
    next(err);
  }
});

privacyRouter.put(
  '/nominee',
  validateBody(upsertNomineeSchema),
  async (req: AuthenticatedRequest, res, next) => {
    try {
      const nominee = await upsertNominee(req.user!.id, req.body);
      res.json({ success: true, data: { nominee } });
    } catch (err) {
      next(err);
    }
  },
);

privacyRouter.post(
  '/parental-consent',
  authRateLimiter,
  validateBody(parentalConsentRequestSchema),
  async (req: AuthenticatedRequest, res, next) => {
    try {
      const result = await issueParentalConsentToken(
        req.user!.id,
        req.body.minorUsername,
      );
      res.status(201).json({ success: true, data: result });
    } catch (err) {
      next(err);
    }
  },
);

privacyRouter.delete('/parental-consent', async (req: AuthenticatedRequest, res, next) => {
  try {
    await revokeParentalConsentTokens(req.user!.id);
    res.json({ success: true, data: { revoked: true } });
  } catch (err) {
    next(err);
  }
});

privacyRouter.delete('/nominee', async (req: AuthenticatedRequest, res, next) => {
  try {
    const result = await deleteNominee(req.user!.id);
    res.json({ success: true, data: result });
  } catch (err) {
    next(err);
  }
});

privacyRouter.get('/grievances', async (req: AuthenticatedRequest, res, next) => {
  try {
    const data = await listGrievances(req.user!.id);
    res.json({ success: true, data });
  } catch (err) {
    next(err);
  }
});

privacyRouter.post(
  '/grievances',
  validateBody(createGrievanceSchema),
  async (req: AuthenticatedRequest, res, next) => {
    try {
      const result = await createGrievance(req.user!.id, req.body);
      res.status(201).json({ success: true, data: result });
    } catch (err) {
      next(err);
    }
  },
);

privacyRouter.delete(
  '/account',
  authRateLimiter,
  validateBody(eraseAccountSchema),
  async (req: AuthenticatedRequest, res, next) => {
    try {
      let verifiedClerkUserId: string | null = null;
      if (req.body.reauthMethod === 'clerk' || !req.user!.hasPassword) {
        const verified = await verifyClerkReauthentication(req, {
          clerkUserId: req.user!.clerkUserId,
          clerkSessionId: req.sessionRecord?.clerkSessionId,
          action: 'ERASE_ACCOUNT',
        });
        await consumeSensitiveReauthChallenge({
          userId: req.user!.id,
          clerkUserId: verified.clerkUserId,
          sessionId: req.sessionRecord!.id,
          action: 'ERASE_ACCOUNT',
          rawChallenge: req.body.reauthChallenge,
        });
        verifiedClerkUserId = verified.clerkUserId;
      }
      const result = await eraseUserAccount(req.user!.id, req.body, verifiedClerkUserId);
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
      res.json({ success: true, data: result });
    } catch (err) {
      next(err);
    }
  },
);
