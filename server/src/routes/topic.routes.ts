import {
  reorderTopicsSchema,
  updateTopicSchema,
  updateTopicStatusSchema,
} from '@roadcode/shared';
import { Router } from 'express';
import { requireAuth, type AuthenticatedRequest } from '../middleware/auth.js';
import { requireCsrf } from '../middleware/csrf.js';
import { paramUuid, validateBody } from '../middleware/validate.js';
import {
  deleteTopic,
  recordTopicRevision,
  reorderTopics,
  toggleTopicBookmark,
  updateTopic,
  updateTopicStatus,
} from '../services/roadmap.service.js';

export const topicRouter = Router();

topicRouter.use(requireAuth, requireCsrf);

topicRouter.patch(
  '/reorder',
  validateBody(reorderTopicsSchema),
  async (req: AuthenticatedRequest, res, next) => {
    try {
      await reorderTopics(req.user!.id, req.body.roadmapId, req.body.items);
      res.json({ success: true, data: { reordered: true } });
    } catch (err) {
      next(err);
    }
  },
);

topicRouter.put(
  '/:id',
  validateBody(updateTopicSchema),
  async (req: AuthenticatedRequest, res, next) => {
    try {
      const topic = await updateTopic(paramUuid(req.params.id), req.user!.id, req.body);
      res.json({ success: true, data: topic });
    } catch (err) {
      next(err);
    }
  },
);

topicRouter.patch(
  '/:id/status',
  validateBody(updateTopicStatusSchema),
  async (req: AuthenticatedRequest, res, next) => {
    try {
      const topic = await updateTopicStatus(
        paramUuid(req.params.id),
        req.user!.id,
        req.body.status,
      );
      res.json({ success: true, data: topic });
    } catch (err) {
      next(err);
    }
  },
);

topicRouter.patch('/:id/bookmark', async (req: AuthenticatedRequest, res, next) => {
  try {
    const topic = await toggleTopicBookmark(paramUuid(req.params.id), req.user!.id);
    res.json({ success: true, data: topic });
  } catch (err) {
    next(err);
  }
});

topicRouter.post('/:id/revision', async (req: AuthenticatedRequest, res, next) => {
  try {
    const topic = await recordTopicRevision(paramUuid(req.params.id), req.user!.id);
    res.json({ success: true, data: topic });
  } catch (err) {
    next(err);
  }
});

topicRouter.delete('/:id', async (req: AuthenticatedRequest, res, next) => {
  try {
    await deleteTopic(paramUuid(req.params.id), req.user!.id);
    res.json({ success: true, data: { deleted: true } });
  } catch (err) {
    next(err);
  }
});
