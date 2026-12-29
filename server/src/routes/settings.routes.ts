import {
  updatePreferencesSchema,
  updateProfileSchema,
  updateUsernameSchema,
} from '@roadcode/shared';
import { Router } from 'express';
import { requireAuth, type AuthenticatedRequest } from '../middleware/auth.js';
import { requireCsrf } from '../middleware/csrf.js';
import { validateBody } from '../middleware/validate.js';
import {
  getUserPreferences,
  updateUserProfile,
  updateUsername,
  updateUserPreferences,
} from '../services/settings.service.js';
import { verifyClerkReauthentication } from '../services/clerk.service.js';
import { consumeSensitiveReauthChallenge } from '../services/clerkAuth.service.js';

export const settingsRouter = Router();

settingsRouter.use(requireAuth, requireCsrf);

settingsRouter.get('/preferences', async (req: AuthenticatedRequest, res, next) => {
  try {
    const prefs = await getUserPreferences(req.user!.id);
    res.json({ success: true, data: prefs });
  } catch (err) {
    next(err);
  }
});

settingsRouter.put(
  '/preferences',
  validateBody(updatePreferencesSchema),
  async (req: AuthenticatedRequest, res, next) => {
    try {
      const prefs = await updateUserPreferences(req.user!.id, req.body);
      res.json({ success: true, data: prefs });
    } catch (err) {
      next(err);
    }
  },
);

settingsRouter.put(
  '/username',
  validateBody(updateUsernameSchema),
  async (req: AuthenticatedRequest, res, next) => {
    try {
      let verifiedClerkUserId: string | null = null;
      if (req.body.reauthMethod === 'clerk' || !req.user!.hasPassword) {
        const verified = await verifyClerkReauthentication(req, {
          clerkUserId: req.user!.clerkUserId,
          clerkSessionId: req.sessionRecord?.clerkSessionId,
          action: 'UPDATE_USERNAME',
        });
        await consumeSensitiveReauthChallenge({
          userId: req.user!.id,
          clerkUserId: verified.clerkUserId,
          sessionId: req.sessionRecord!.id,
          action: 'UPDATE_USERNAME',
          rawChallenge: req.body.reauthChallenge,
        });
        verifiedClerkUserId = verified.clerkUserId;
      }
      const user = await updateUsername(req.user!.id, req.body, verifiedClerkUserId);
      res.json({ success: true, data: { user } });
    } catch (err) {
      next(err);
    }
  },
);

settingsRouter.put(
  '/profile',
  validateBody(updateProfileSchema),
  async (req: AuthenticatedRequest, res, next) => {
    try {
      const user = await updateUserProfile(req.user!.id, req.body);
      res.json({ success: true, data: { user } });
    } catch (err) {
      next(err);
    }
  },
);
