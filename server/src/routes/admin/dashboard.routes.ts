import { adminDateRangeSchema } from '@roadcode/shared';
import { Router } from 'express';
import { getAdminDashboardOverview } from '../../services/admin/dashboard.service.js';

export const adminDashboardRouter = Router();

adminDashboardRouter.get('/', async (req, res, next) => {
  try {
    const parsed = adminDateRangeSchema.safeParse(req.query.range);
    const range = parsed.success ? parsed.data : '30d';
    const data = await getAdminDashboardOverview(range);
    res.json({ success: true, data });
  } catch (err) {
    next(err);
  }
});
