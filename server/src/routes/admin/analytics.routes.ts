import { adminDateRangeSchema } from '@roadcode/shared';
import { Router } from 'express';
import { getAdminPlatformAnalytics } from '../../services/admin/analytics.service.js';

export const adminAnalyticsRouter = Router();

adminAnalyticsRouter.get('/', async (req, res, next) => {
  try {
    const parsed = adminDateRangeSchema.safeParse(req.query.range);
    const data = await getAdminPlatformAnalytics(parsed.success ? parsed.data : '30d');
    res.json({ success: true, data });
  } catch (err) {
    next(err);
  }
});
