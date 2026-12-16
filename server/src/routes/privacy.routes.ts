import {
  createGrievanceSchema,
  eraseAccountSchema,
  parentalConsentRequestSchema,
  updateConsentSchema,
  upsertNomineeSchema,
} from '@zuno/shared';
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
  createGrievance,
  deleteNominee,
  eraseUserAccount,
  exportUserData,
  getConsentSummary,
  getNominee,
  issueParentalConsentToken,
  listGrievances,
  updateConsentPreference,
  upsertNominee,
} from '../services/privacy.service.js';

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

privacyRouter.post(
  '/parental-consent',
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

privacyRouter.delete(
  '/account',
  authRateLimiter,
  validateBody(eraseAccountSchema),
  async (req: AuthenticatedRequest, res, next) => {
    try {
      const result = await eraseUserAccount(req.user!.id, req.body);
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
