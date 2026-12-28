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
import { verifyClerkRequestHeader } from '../services/clerk.service.js';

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
      if (req.body.reauthMethod === 'clerk') {
        const verified = await verifyClerkRequestHeader(req);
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
