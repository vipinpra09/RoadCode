import {
  completeStudySessionSchema,
  createStudyPlanSchema,
  createStudySessionSchema,
  updateStudyPlanSchema,
} from '@zuno/shared';
import { Router } from 'express';
import { requireAuth, type AuthenticatedRequest } from '../middleware/auth.js';
import { requireCsrf } from '../middleware/csrf.js';
import { paramUuid, validateBody } from '../middleware/validate.js';
import {
  completeStudySession,
  createStudyPlan,
  createStudySession,
  discardStudySession,
  getActiveStudySession,
  listStudyPlans,
  listStudySessions,
  pauseStudySession,
  resumeStudySession,
  updateStudyPlan,
} from '../services/study.service.js';

export const studySessionsRouter = Router();
studySessionsRouter.use(requireAuth, requireCsrf);

studySessionsRouter.get('/', async (req: AuthenticatedRequest, res, next) => {
  try {
    const data = await listStudySessions(req.user!.id, {
      roadmapId:
        typeof req.query.roadmapId === 'string' ? req.query.roadmapId : undefined,
      topicId: typeof req.query.topicId === 'string' ? req.query.topicId : undefined,
      limit: req.query.limit ? Number(req.query.limit) : 40,
    });
    res.json({ success: true, data });
  } catch (err) {
    next(err);
  }
});

studySessionsRouter.get('/active', async (req: AuthenticatedRequest, res, next) => {
  try {
    const active = await getActiveStudySession(req.user!.id);
    res.json({ success: true, data: active });
  } catch (err) {
    next(err);
  }
});

studySessionsRouter.post(
  '/',
  validateBody(createStudySessionSchema),
  async (req: AuthenticatedRequest, res, next) => {
    try {
      const session = await createStudySession(req.user!.id, req.body);
      res.status(201).json({ success: true, data: session });
    } catch (err) {
      next(err);
    }
  },
);

studySessionsRouter.patch(
  '/:id/pause',
  async (req: AuthenticatedRequest, res, next) => {
    try {
      const session = await pauseStudySession(paramUuid(req.params.id), req.user!.id);
      res.json({ success: true, data: session });
    } catch (err) {
      next(err);
    }
  },
);

studySessionsRouter.patch(
  '/:id/resume',
  async (req: AuthenticatedRequest, res, next) => {
    try {
      const session = await resumeStudySession(paramUuid(req.params.id), req.user!.id);
      res.json({ success: true, data: session });
    } catch (err) {
      next(err);
    }
  },
);

studySessionsRouter.delete('/:id', async (req: AuthenticatedRequest, res, next) => {
  try {
    const result = await discardStudySession(paramUuid(req.params.id), req.user!.id);
    res.json({ success: true, data: result });
  } catch (err) {
    next(err);
  }
});

studySessionsRouter.patch(
  '/:id/complete',
  validateBody(completeStudySessionSchema),
  async (req: AuthenticatedRequest, res, next) => {
    try {
      const session = await completeStudySession(
        paramUuid(req.params.id),
        req.user!.id,
        req.body,
      );
      res.json({ success: true, data: session });
    } catch (err) {
      next(err);
    }
  },
);

export const studyPlansRouter = Router();
studyPlansRouter.use(requireAuth, requireCsrf);

studyPlansRouter.get('/', async (req: AuthenticatedRequest, res, next) => {
  try {
    const plans = await listStudyPlans(req.user!.id);
    res.json({ success: true, data: plans });
  } catch (err) {
    next(err);
  }
});

studyPlansRouter.post(
  '/',
  validateBody(createStudyPlanSchema),
  async (req: AuthenticatedRequest, res, next) => {
    try {
      const plan = await createStudyPlan(req.user!.id, req.body);
      res.status(201).json({ success: true, data: plan });
    } catch (err) {
      next(err);
    }
  },
);

studyPlansRouter.put(
  '/:id',
  validateBody(updateStudyPlanSchema),
  async (req: AuthenticatedRequest, res, next) => {
    try {
      const plan = await updateStudyPlan(paramUuid(req.params.id), req.user!.id, req.body);
      res.json({ success: true, data: plan });
    } catch (err) {
      next(err);
    }
  },
);
