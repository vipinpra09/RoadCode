import { createResourceSchema, updateResourceSchema } from '@roadcode/shared';
import { Router } from 'express';
import { requireAuth, type AuthenticatedRequest } from '../middleware/auth.js';
import { requireCsrf } from '../middleware/csrf.js';
import { optionalQueryUuid, paramUuid, validateBody } from '../middleware/validate.js';
import {
  clonePublicResource,
  createResource,
  deleteResource,
  listResources,
  updateResource,
} from '../services/resource.service.js';

export const resourceRouter = Router();

// Public unauthenticated catalog of community-shared resources
resourceRouter.get('/public', async (req, res, next) => {
  try {
    const items = await listResources('', {
      scope: 'public',
      search: typeof req.query.search === 'string' ? req.query.search : undefined,
      type: typeof req.query.type === 'string' ? req.query.type : undefined,
      page: req.query.page ? Number(req.query.page) : 1,
      limit: req.query.limit ? Number(req.query.limit) : 100,
    });
    res.setHeader('Cache-Control', 'public, max-age=30, s-maxage=120, stale-while-revalidate=300');
    res.json({ success: true, data: items });
  } catch (err) {
    next(err);
  }
});

resourceRouter.use(requireAuth, requireCsrf);

resourceRouter.get('/', async (req: AuthenticatedRequest, res, next) => {
  try {
    const items = await listResources(req.user!.id, {
      scope: req.query.scope === 'public' ? 'public' : 'mine',
      search: typeof req.query.search === 'string' ? req.query.search : undefined,
      type: typeof req.query.type === 'string' ? req.query.type : undefined,
      roadmapId: optionalQueryUuid(req.query.roadmapId),
      topicId: optionalQueryUuid(req.query.topicId),
      page: req.query.page ? Number(req.query.page) : 1,
      limit: req.query.limit ? Number(req.query.limit) : 100,
    });
    res.json({ success: true, data: items });
  } catch (err) {
    next(err);
  }
});

resourceRouter.post(
  '/',
  validateBody(createResourceSchema),
  async (req: AuthenticatedRequest, res, next) => {
    try {
      const resource = await createResource(req.user!.id, req.body);
      res.status(201).json({ success: true, data: resource });
    } catch (err) {
      next(err);
    }
  },
);

resourceRouter.put(
  '/:id',
  validateBody(updateResourceSchema),
  async (req: AuthenticatedRequest, res, next) => {
    try {
      const resource = await updateResource(paramUuid(req.params.id), req.user!.id, req.body);
      res.json({ success: true, data: resource });
    } catch (err) {
      next(err);
    }
  },
);

resourceRouter.delete('/:id', async (req: AuthenticatedRequest, res, next) => {
  try {
    await deleteResource(paramUuid(req.params.id), req.user!.id);
    res.json({ success: true, data: { deleted: true } });
  } catch (err) {
    next(err);
  }
});

resourceRouter.post('/:id/clone', async (req: AuthenticatedRequest, res, next) => {
  try {
    const cloned = await clonePublicResource(paramUuid(req.params.id), req.user!.id);
    res.status(201).json({ success: true, data: cloned });
  } catch (err) {
    next(err);
  }
});
