import { updateAdminPrivacyRequestSchema } from '@roadcode/shared';
import { Router } from 'express';
import type { AuthenticatedRequest } from '../../middleware/auth.js';
import { paramUuid, validateBody } from '../../middleware/validate.js';
import {
  listAdminPrivacyRequests,
  updateAdminPrivacyRequest,
} from '../../services/admin/privacy.service.js';

export const adminPrivacyRouter = Router();

adminPrivacyRouter.get('/requests', async (req, res, next) => {
  try {
    const data = await listAdminPrivacyRequests({
      page: req.query.page ? Number(req.query.page) : 1,
      limit: req.query.limit ? Number(req.query.limit) : 20,
      status: typeof req.query.status === 'string' ? req.query.status : undefined,
      search: typeof req.query.search === 'string' ? req.query.search : undefined,
    });
    res.json({ success: true, data });
  } catch (err) {
    next(err);
  }
});

adminPrivacyRouter.patch(
  '/requests/:id',
  validateBody(updateAdminPrivacyRequestSchema),
  async (req: AuthenticatedRequest, res, next) => {
    try {
      const data = await updateAdminPrivacyRequest(
        paramUuid(req.params.id),
        req.body,
        req.user!.id,
        req.ip,
      );
      res.json({ success: true, data });
    } catch (err) {
      next(err);
    }
  },
);
