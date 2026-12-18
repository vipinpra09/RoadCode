import { platformSettingsSchema } from '@roadcode/shared';
import { Router } from 'express';
import type { AuthenticatedRequest } from '../../middleware/auth.js';
import { validateBody } from '../../middleware/validate.js';
import {
  getPlatformSettings,
  updatePlatformSettings,
} from '../../services/admin/settings.service.js';

export const adminSettingsRouter = Router();

adminSettingsRouter.get('/', async (_req, res, next) => {
  try {
    const data = await getPlatformSettings();
    res.json({ success: true, data });
  } catch (err) {
    next(err);
  }
});

adminSettingsRouter.patch(
  '/',
  validateBody(platformSettingsSchema),
  async (req: AuthenticatedRequest, res, next) => {
    try {
      const data = await updatePlatformSettings(req.body, req.user!.id, req.ip);
      res.json({ success: true, data });
    } catch (err) {
      next(err);
    }
  },
);
