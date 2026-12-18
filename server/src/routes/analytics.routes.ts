import { analyticsRangeSchema } from '@roadcode/shared';
import { Router } from 'express';
import { requireAuth, type AuthenticatedRequest } from '../middleware/auth.js';
import {
  getAnalyticsActivity,
  getAnalyticsOverview,
  getAnalyticsRoadmaps,
  getAnalyticsStudyTime,
} from '../services/analytics.service.js';

export const analyticsRouter = Router();

analyticsRouter.use(requireAuth);

analyticsRouter.get('/overview', async (req: AuthenticatedRequest, res, next) => {
  try {
    const tz = typeof req.query.tz === 'string' ? req.query.tz : undefined;
    const data = await getAnalyticsOverview(req.user!.id, tz);
    res.json({ success: true, data });
  } catch (err) {
    next(err);
  }
});

analyticsRouter.get('/activity', async (req: AuthenticatedRequest, res, next) => {
  try {
    const range = analyticsRangeSchema.parse(req.query.range);
    const tz = typeof req.query.tz === 'string' ? req.query.tz : undefined;
    const data = await getAnalyticsActivity(req.user!.id, range, tz);
    res.json({ success: true, data });
  } catch (err) {
    next(err);
  }
});

analyticsRouter.get('/roadmaps', async (req: AuthenticatedRequest, res, next) => {
  try {
    const data = await getAnalyticsRoadmaps(req.user!.id);
    res.json({ success: true, data });
  } catch (err) {
    next(err);
  }
});

analyticsRouter.get('/study-time', async (req: AuthenticatedRequest, res, next) => {
  try {
    const range = analyticsRangeSchema.parse(req.query.range);
    const tz = typeof req.query.tz === 'string' ? req.query.tz : undefined;
    const data = await getAnalyticsStudyTime(req.user!.id, range, tz);
    res.json({ success: true, data });
  } catch (err) {
    next(err);
  }
});
