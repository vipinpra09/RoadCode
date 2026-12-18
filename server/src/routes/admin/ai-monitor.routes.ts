import { adminDateRangeSchema } from '@roadcode/shared';
import { Router } from 'express';
import { getAdminAiMonitor } from '../../services/admin/ai-monitor.service.js';

export const adminAiMonitorRouter = Router();

adminAiMonitorRouter.get('/', async (req, res, next) => {
  try {
    const parsed = adminDateRangeSchema.safeParse(req.query.range);
    const data = await getAdminAiMonitor({
      range: parsed.success ? parsed.data : '30d',
      feature: typeof req.query.feature === 'string' ? req.query.feature : undefined,
      provider: typeof req.query.provider === 'string' ? req.query.provider : undefined,
      model: typeof req.query.model === 'string' ? req.query.model : undefined,
      success: typeof req.query.success === 'string' ? req.query.success : undefined,
      page: req.query.page ? Number(req.query.page) : 1,
      limit: req.query.limit ? Number(req.query.limit) : 25,
    });
    res.json({ success: true, data });
  } catch (err) {
    next(err);
  }
});
