import {
  createTopicSchema,
  reorderSectionsSchema,
  updateSectionSchema,
} from '@roadcode/shared';
import { Router } from 'express';
import { requireAuth, type AuthenticatedRequest } from '../middleware/auth.js';
import { requireCsrf } from '../middleware/csrf.js';
import { paramUuid, validateBody } from '../middleware/validate.js';
import {
  createTopic,
  deleteSection,
  reorderSections,
  updateSection,
} from '../services/roadmap.service.js';

export const sectionRouter = Router();

sectionRouter.use(requireAuth, requireCsrf);

sectionRouter.patch(
  '/reorder',
  validateBody(reorderSectionsSchema),
  async (req: AuthenticatedRequest, res, next) => {
    try {
      await reorderSections(req.user!.id, req.body.roadmapId, req.body.sectionIds);
      res.json({ success: true, data: { reordered: true } });
    } catch (err) {
      next(err);
    }
  },
);

sectionRouter.put(
  '/:id',
  validateBody(updateSectionSchema),
  async (req: AuthenticatedRequest, res, next) => {
    try {
      const section = await updateSection(paramUuid(req.params.id), req.user!.id, req.body);
      res.json({ success: true, data: section });
    } catch (err) {
      next(err);
    }
  },
);

sectionRouter.delete('/:id', async (req: AuthenticatedRequest, res, next) => {
  try {
    await deleteSection(paramUuid(req.params.id), req.user!.id);
    res.json({ success: true, data: { deleted: true } });
  } catch (err) {
    next(err);
  }
});

sectionRouter.post(
  '/:id/topics',
  validateBody(createTopicSchema),
  async (req: AuthenticatedRequest, res, next) => {
    try {
      const topic = await createTopic(paramUuid(req.params.id), req.user!.id, req.body);
      res.status(201).json({ success: true, data: topic });
    } catch (err) {
      next(err);
    }
  },
);
