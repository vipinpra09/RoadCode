import { connectActivityProfileSchema } from '@roadcode/shared';
import { Router } from 'express';
import { requireAuth, type AuthenticatedRequest } from '../middleware/auth.js';
import { requireCsrf } from '../middleware/csrf.js';
import { paramUuid, validateBody } from '../middleware/validate.js';
import {
  connectExternalActivityProfile,
  deleteExternalActivityProfile,
  listExternalActivityProfiles,
  syncExternalActivityProfile,
} from '../services/integrations.service.js';

export const integrationsRouter = Router();

integrationsRouter.use(requireAuth, requireCsrf);

integrationsRouter.get('/activity', async (req: AuthenticatedRequest, res, next) => {
  try {
    const profiles = await listExternalActivityProfiles(req.user!.id);
    res.json({ success: true, data: profiles });
  } catch (err) {
    next(err);
  }
});

integrationsRouter.post(
  '/activity/connect',
  validateBody(connectActivityProfileSchema),
  async (req: AuthenticatedRequest, res, next) => {
    try {
      const profile = await connectExternalActivityProfile(
        req.user!.id,
        req.body.url,
      );
      res.status(201).json({ success: true, data: profile });
    } catch (err) {
      next(err);
    }
  },
);

integrationsRouter.post(
  '/activity/:id/sync',
  async (req: AuthenticatedRequest, res, next) => {
    try {
      const profile = await syncExternalActivityProfile(
        paramUuid(req.params.id),
        req.user!.id,
      );
      res.json({ success: true, data: profile });
    } catch (err) {
      next(err);
    }
  },
);

integrationsRouter.delete(
  '/activity/:id',
  async (req: AuthenticatedRequest, res, next) => {
    try {
      await deleteExternalActivityProfile(paramUuid(req.params.id), req.user!.id);
      res.json({ success: true, data: { deleted: true } });
    } catch (err) {
      next(err);
    }
  },
);
