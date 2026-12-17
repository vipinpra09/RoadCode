import {
  bulkDeleteAdminResourcesSchema,
  createAdminResourceSchema,
  moderateResourceSchema,
  updateAdminResourceSchema,
} from '@zuno/shared';
import { Router } from 'express';
import type { AuthenticatedRequest } from '../../middleware/auth.js';
import { paramUuid, validateBody } from '../../middleware/validate.js';
import {
  bulkDeleteAdminResources,
  createAdminResource,
  deleteAdminResource,
  listAdminResources,
  moderateAdminResource,
  updateAdminResource,
} from '../../services/admin/resources.service.js';

export const adminResourcesRouter = Router();

adminResourcesRouter.get('/', async (req, res, next) => {
  try {
    const data = await listAdminResources({
      page: req.query.page ? Number(req.query.page) : 1,
      limit: req.query.limit ? Number(req.query.limit) : 20,
      search: typeof req.query.search === 'string' ? req.query.search : undefined,
      type: typeof req.query.type === 'string' ? req.query.type : undefined,
      visibility: typeof req.query.visibility === 'string' ? req.query.visibility : undefined,
      moderationStatus:
        typeof req.query.moderationStatus === 'string' ? req.query.moderationStatus : undefined,
    });
    res.json({ success: true, data });
  } catch (err) {
    next(err);
  }
});

adminResourcesRouter.post(
  '/',
  validateBody(createAdminResourceSchema),
  async (req: AuthenticatedRequest, res, next) => {
    try {
      const data = await createAdminResource(req.body, req.user!.id, req.ip);
      res.status(201).json({ success: true, data });
    } catch (err) {
      next(err);
    }
  },
);

adminResourcesRouter.patch(
  '/:id',
  validateBody(updateAdminResourceSchema),
  async (req: AuthenticatedRequest, res, next) => {
    try {
      const data = await updateAdminResource(
        paramUuid(req.params.id),
        req.body,
        req.user!.id,
        req.ip,
      );
      res.json({ success: true, data });
    } catch (err) {
      next(err);
    }
  },
);

adminResourcesRouter.post(
  '/',
  validateBody(createAdminResourceSchema),
  async (req: AuthenticatedRequest, res, next) => {
    try {
      const data = await createAdminResource(req.body, req.user!.id, req.ip);
      res.status(201).json({ success: true, data });
    } catch (err) {
      next(err);
    }
  },
);

adminResourcesRouter.patch(
  '/:id/moderation',
  validateBody(moderateResourceSchema),
  async (req: AuthenticatedRequest, res, next) => {
    try {
      const data = await moderateAdminResource(
        paramUuid(req.params.id),
        req.body,
        req.user!.id,
        req.ip,
      );
      res.json({ success: true, data });
    } catch (err) {
      next(err);
    }
  },
);

adminResourcesRouter.post(
  '/bulk-delete',
  validateBody(bulkDeleteAdminResourcesSchema),
  async (req: AuthenticatedRequest, res, next) => {
    try {
      const data = await bulkDeleteAdminResources(req.body.ids, req.user!.id, req.ip);
      res.json({ success: true, data });
    } catch (err) {
      next(err);
    }
  },
);

adminResourcesRouter.delete('/:id', async (req: AuthenticatedRequest, res, next) => {
  try {
    const data = await deleteAdminResource(paramUuid(req.params.id), req.user!.id, req.ip);
    res.json({ success: true, data });
  } catch (err) {
    next(err);
  }
});
