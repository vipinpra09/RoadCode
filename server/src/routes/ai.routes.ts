import {
  aiChatRequestSchema,
  analyzeProgressRequestSchema,
  createAiStudyPlanRequestSchema,
  findResourcesRequestSchema,
  generatedRoadmapSchema,
  generateQuizRequestSchema,
  generateRoadmapRequestSchema,
  improveRoadmapRequestSchema,
  submitQuizSchema,
} from '@roadcode/shared';
import { Router } from 'express';
import { requireAuth, type AuthenticatedRequest } from '../middleware/auth.js';
import { requireCsrf } from '../middleware/csrf.js';
import { aiRateLimiter } from '../middleware/rateLimit.js';
import { paramUuid, validateBody } from '../middleware/validate.js';
import {
  analyzeProgressWithAi,
  chatWithAi,
  createAiStudyPlan,
  deleteConversation,
  findResourcesWithAi,
  generateQuizWithAi,
  generateRoadmapWithAi,
  getAiStatus,
  getConversation,
  improveRoadmapWithAi,
  listConversations,
  listUserQuizzes,
  saveGeneratedRoadmap,
  submitQuizAttempt,
} from '../services/ai.service.js';

export const aiRouter = Router();

aiRouter.use(requireAuth, requireCsrf);

aiRouter.get('/status', async (req: AuthenticatedRequest, res, next) => {
  try {
    const status = await getAiStatus(req.user!.id);
    res.json({ success: true, data: status });
  } catch (err) {
    next(err);
  }
});

aiRouter.post(
  '/generate-roadmap',
  aiRateLimiter,
  validateBody(generateRoadmapRequestSchema),
  async (req: AuthenticatedRequest, res, next) => {
    try {
      const data = await generateRoadmapWithAi(req.user!.id, req.body);
      res.json({ success: true, data });
    } catch (err) {
      next(err);
    }
  },
);

aiRouter.post(
  '/save-roadmap',
  validateBody(generatedRoadmapSchema),
  async (req: AuthenticatedRequest, res, next) => {
    try {
      const roadmap = await saveGeneratedRoadmap(req.user!.id, req.body);
      res.status(201).json({ success: true, data: roadmap });
    } catch (err) {
      next(err);
    }
  },
);

aiRouter.post(
  '/improve-roadmap',
  aiRateLimiter,
  validateBody(improveRoadmapRequestSchema),
  async (req: AuthenticatedRequest, res, next) => {
    try {
      const data = await improveRoadmapWithAi(req.user!.id, req.body);
      res.json({ success: true, data });
    } catch (err) {
      next(err);
    }
  },
);

aiRouter.post(
  '/analyze-progress',
  aiRateLimiter,
  validateBody(analyzeProgressRequestSchema),
  async (req: AuthenticatedRequest, res, next) => {
    try {
      const data = await analyzeProgressWithAi(req.user!.id, req.body);
      res.json({ success: true, data });
    } catch (err) {
      next(err);
    }
  },
);

aiRouter.post(
  '/create-study-plan',
  aiRateLimiter,
  validateBody(createAiStudyPlanRequestSchema),
  async (req: AuthenticatedRequest, res, next) => {
    try {
      const data = await createAiStudyPlan(req.user!.id, req.body);
      res.json({ success: true, data });
    } catch (err) {
      next(err);
    }
  },
);

aiRouter.post(
  '/generate-quiz',
  aiRateLimiter,
  validateBody(generateQuizRequestSchema),
  async (req: AuthenticatedRequest, res, next) => {
    try {
      const data = await generateQuizWithAi(req.user!.id, req.body);
      res.status(201).json({ success: true, data });
    } catch (err) {
      next(err);
    }
  },
);

aiRouter.get('/quizzes', async (req: AuthenticatedRequest, res, next) => {
  try {
    const quizzes = await listUserQuizzes(req.user!.id);
    res.json({ success: true, data: quizzes });
  } catch (err) {
    next(err);
  }
});

aiRouter.post(
  '/quizzes/:id/submit',
  validateBody(submitQuizSchema),
  async (req: AuthenticatedRequest, res, next) => {
    try {
      const result = await submitQuizAttempt(
        paramUuid(req.params.id),
        req.user!.id,
        req.body.answers,
      );
      res.json({ success: true, data: result });
    } catch (err) {
      next(err);
    }
  },
);

aiRouter.post(
  '/chat',
  aiRateLimiter,
  validateBody(aiChatRequestSchema),
  async (req: AuthenticatedRequest, res, next) => {
    try {
      const data = await chatWithAi(req.user!.id, req.body);
      res.json({ success: true, data });
    } catch (err) {
      next(err);
    }
  },
);

aiRouter.get('/conversations', async (req: AuthenticatedRequest, res, next) => {
  try {
    const conversations = await listConversations(req.user!.id);
    res.json({ success: true, data: conversations });
  } catch (err) {
    next(err);
  }
});

aiRouter.get('/conversations/:id', async (req: AuthenticatedRequest, res, next) => {
  try {
    const conversation = await getConversation(paramUuid(req.params.id), req.user!.id);
    res.json({ success: true, data: conversation });
  } catch (err) {
    next(err);
  }
});

aiRouter.delete('/conversations/:id', async (req: AuthenticatedRequest, res, next) => {
  try {
    await deleteConversation(paramUuid(req.params.id), req.user!.id);
    res.json({ success: true, data: { deleted: true } });
  } catch (err) {
    next(err);
  }
});

aiRouter.post(
  '/find-resources',
  aiRateLimiter,
  validateBody(findResourcesRequestSchema),
  async (req: AuthenticatedRequest, res, next) => {
    try {
      const data = await findResourcesWithAi(req.user!.id, req.body);
      res.json({ success: true, data });
    } catch (err) {
      next(err);
    }
  },
);
