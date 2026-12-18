import {
  createRoadmapFromGraphSchema,
  createRoadmapSchema,
  createSectionSchema,
  updateRoadmapGraphSchema,
  updateRoadmapSchema,
} from '@roadcode/shared';
import { Router } from 'express';
import { requireAuth, type AuthenticatedRequest } from '../middleware/auth.js';
import { requireCsrf } from '../middleware/csrf.js';
import { paramUuid, validateBody } from '../middleware/validate.js';
import {
  clonePublicRoadmap,
  createRoadmap,
  createRoadmapFromGraph,
  createSection,
  deleteRoadmap,
  exportRoadmapData,
  getRoadmapById,
  listRoadmaps,
  updateRoadmap,
  updateRoadmapGraph,
} from '../services/roadmap.service.js';

export const roadmapRouter = Router();

// Public unauthenticated catalog for Landing Page & preview discovery
roadmapRouter.get('/public', async (req, res, next) => {
  try {
    const data = await listRoadmaps('', {
      scope: 'public',
      search: typeof req.query.search === 'string' ? req.query.search : undefined,
      category: typeof req.query.category === 'string' ? req.query.category : undefined,
      page: req.query.page ? Number(req.query.page) : 1,
      limit: req.query.limit ? Number(req.query.limit) : 30,
    });
    res.json({ success: true, data });
  } catch (err) {
    next(err);
  }
});

// Public unauthenticated single-roadmap detail for visual chart preview
roadmapRouter.get('/public/:id', async (req, res, next) => {
  try {
    const roadmap = await getRoadmapById(paramUuid(req.params.id), '');
    res.json({ success: true, data: roadmap });
  } catch (err) {
    next(err);
  }
});

roadmapRouter.use(requireAuth, requireCsrf);

roadmapRouter.get('/', async (req: AuthenticatedRequest, res, next) => {
  try {
    const data = await listRoadmaps(req.user!.id, {
      scope: req.query.scope === 'public' ? 'public' : 'mine',
      search: typeof req.query.search === 'string' ? req.query.search : undefined,
      category: typeof req.query.category === 'string' ? req.query.category : undefined,
      status: typeof req.query.status === 'string' ? req.query.status : undefined,
      page: req.query.page ? Number(req.query.page) : 1,
      limit: req.query.limit ? Number(req.query.limit) : 20,
    });
    res.json({ success: true, data });
  } catch (err) {
    next(err);
  }
});

roadmapRouter.post(
  '/',
  validateBody(createRoadmapSchema),
  async (req: AuthenticatedRequest, res, next) => {
    try {
      const roadmap = await createRoadmap(req.user!.id, req.body);
      res.status(201).json({ success: true, data: roadmap });
    } catch (err) {
      next(err);
    }
  },
);

roadmapRouter.post(
  '/from-graph',
  validateBody(createRoadmapFromGraphSchema),
  async (req: AuthenticatedRequest, res, next) => {
    try {
      const roadmap = await createRoadmapFromGraph(req.user!.id, req.body);
      res.status(201).json({ success: true, data: roadmap });
    } catch (err) {
      next(err);
    }
  },
);

roadmapRouter.put(
  '/:id/graph',
  validateBody(updateRoadmapGraphSchema),
  async (req: AuthenticatedRequest, res, next) => {
    try {
      const roadmap = await updateRoadmapGraph(
        paramUuid(req.params.id),
        req.user!.id,
        req.body,
      );
      res.json({ success: true, data: roadmap });
    } catch (err) {
      next(err);
    }
  },
);

roadmapRouter.get('/:id/export', async (req: AuthenticatedRequest, res, next) => {
  try {
    const data = await exportRoadmapData(paramUuid(req.params.id), req.user!.id);
    res.json({ success: true, data });
  } catch (err) {
    next(err);
  }
});

roadmapRouter.get('/:id', async (req: AuthenticatedRequest, res, next) => {
  try {
    const roadmap = await getRoadmapById(paramUuid(req.params.id), req.user!.id);
    res.json({ success: true, data: roadmap });
  } catch (err) {
    next(err);
  }
});

roadmapRouter.put(
  '/:id',
  validateBody(updateRoadmapSchema),
  async (req: AuthenticatedRequest, res, next) => {
    try {
      const roadmap = await updateRoadmap(paramUuid(req.params.id), req.user!.id, req.body);
      res.json({ success: true, data: roadmap });
    } catch (err) {
      next(err);
    }
  },
);

roadmapRouter.delete('/:id', async (req: AuthenticatedRequest, res, next) => {
  try {
    await deleteRoadmap(paramUuid(req.params.id), req.user!.id);
    res.json({ success: true, data: { deleted: true } });
  } catch (err) {
    next(err);
  }
});

roadmapRouter.post('/:id/clone', async (req: AuthenticatedRequest, res, next) => {
  try {
    const cloned = await clonePublicRoadmap(paramUuid(req.params.id), req.user!.id);
    res.status(201).json({ success: true, data: cloned });
  } catch (err) {
    next(err);
  }
});

roadmapRouter.post(
  '/:id/sections',
  validateBody(createSectionSchema),
  async (req: AuthenticatedRequest, res, next) => {
    try {
      const section = await createSection(paramUuid(req.params.id), req.user!.id, req.body);
      res.status(201).json({ success: true, data: section });
    } catch (err) {
      next(err);
    }
  },
);
