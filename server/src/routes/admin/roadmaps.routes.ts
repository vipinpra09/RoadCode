import {
  adminAiApplyRoadmapEditSchema,
  adminAiEditRoadmapSchema,
  adminAiGenerateRoadmapSchema,
  adminAiSaveRoadmapSchema,
  createAdminRoadmapSchema,
  moderateRoadmapSchema,
} from '@zuno/shared';
import { Router } from 'express';
import type { AuthenticatedRequest } from '../../middleware/auth.js';
import { paramUuid, validateBody } from '../../middleware/validate.js';
import {
  applyAdminRoadmapAiEdit,
  createAdminRoadmap,
  generateAdminRoadmapWithAi,
  getAdminRoadmapDetail,
  listAdminRoadmaps,
  moderateAdminRoadmap,
  proposeAdminRoadmapEditWithAi,
  saveAdminAiRoadmap,
} from '../../services/admin/roadmaps.service.js';

export const adminRoadmapsRouter = Router();

adminRoadmapsRouter.get('/', async (req, res, next) => {
  try {
    const data = await listAdminRoadmaps({
      page: req.query.page ? Number(req.query.page) : 1,
      limit: req.query.limit ? Number(req.query.limit) : 20,
      search: typeof req.query.search === 'string' ? req.query.search : undefined,
      visibility: typeof req.query.visibility === 'string' ? req.query.visibility : undefined,
      moderationStatus:
        typeof req.query.moderationStatus === 'string' ? req.query.moderationStatus : undefined,
      category: typeof req.query.category === 'string' ? req.query.category : undefined,
    });
    res.json({ success: true, data });
  } catch (err) {
    next(err);
  }
});

adminRoadmapsRouter.post(
  '/ai/generate',
  validateBody(adminAiGenerateRoadmapSchema),
  async (req: AuthenticatedRequest, res, next) => {
    try {
      const data = await generateAdminRoadmapWithAi(req.user!.id, req.body);
      res.json({ success: true, data });
    } catch (err) {
      next(err);
    }
  },
);

adminRoadmapsRouter.post(
  '/ai/save',
  validateBody(adminAiSaveRoadmapSchema),
  async (req: AuthenticatedRequest, res, next) => {
    try {
      const data = await saveAdminAiRoadmap(req.user!.id, req.body, req.ip);
      res.status(201).json({ success: true, data });
    } catch (err) {
      next(err);
    }
  },
);

adminRoadmapsRouter.post(
  '/:id/ai-edit',
  validateBody(adminAiEditRoadmapSchema),
  async (req: AuthenticatedRequest, res, next) => {
    try {
      const data = await proposeAdminRoadmapEditWithAi(
        paramUuid(req.params.id),
        req.user!.id,
        req.body,
      );
      res.json({ success: true, data });
    } catch (err) {
      next(err);
    }
  },
);

adminRoadmapsRouter.put(
  '/:id/ai-edit',
  validateBody(adminAiApplyRoadmapEditSchema),
  async (req: AuthenticatedRequest, res, next) => {
    try {
      const data = await applyAdminRoadmapAiEdit(
        paramUuid(req.params.id),
        req.user!.id,
        req.body.proposedRoadmap,
        req.ip,
      );
      res.json({ success: true, data });
    } catch (err) {
      next(err);
    }
  },
);

adminRoadmapsRouter.get('/:id', async (req, res, next) => {
  try {
    const data = await getAdminRoadmapDetail(paramUuid(req.params.id));
    res.json({ success: true, data });
  } catch (err) {
    next(err);
  }
});

adminRoadmapsRouter.post(
  '/',
  validateBody(createAdminRoadmapSchema),
  async (req: AuthenticatedRequest, res, next) => {
    try {
      const data = await createAdminRoadmap(req.body, req.user!.id, req.ip);
      res.status(201).json({ success: true, data });
    } catch (err) {
      next(err);
    }
  },
);

adminRoadmapsRouter.patch(
  '/:id/moderation',
  validateBody(moderateRoadmapSchema),
  async (req: AuthenticatedRequest, res, next) => {
    try {
      const data = await moderateAdminRoadmap(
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
