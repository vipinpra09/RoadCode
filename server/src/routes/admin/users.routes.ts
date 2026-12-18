import { updateUserRoleSchema, updateUserStatusSchema } from '@roadcode/shared';
import { Router } from 'express';
import type { AuthenticatedRequest } from '../../middleware/auth.js';
import { paramUuid, validateBody } from '../../middleware/validate.js';
import {
  deleteAdminUser,
  getAdminUserDetail,
  listAdminUsers,
  updateAdminUserRole,
  updateAdminUserStatus,
} from '../../services/admin/users.service.js';

export const adminUsersRouter = Router();

adminUsersRouter.get('/', async (req, res, next) => {
  try {
    const data = await listAdminUsers({
      page: req.query.page ? Number(req.query.page) : 1,
      limit: req.query.limit ? Number(req.query.limit) : 20,
      search: typeof req.query.search === 'string' ? req.query.search : undefined,
      role: typeof req.query.role === 'string' ? req.query.role : undefined,
      status: typeof req.query.status === 'string' ? req.query.status : undefined,
      from: typeof req.query.from === 'string' ? req.query.from : undefined,
      to: typeof req.query.to === 'string' ? req.query.to : undefined,
      sortBy: typeof req.query.sortBy === 'string' ? req.query.sortBy : undefined,
      sortDir: req.query.sortDir === 'asc' ? 'asc' : 'desc',
    });
    res.json({ success: true, data });
  } catch (err) {
    next(err);
  }
});

adminUsersRouter.get('/:id', async (req, res, next) => {
  try {
    const data = await getAdminUserDetail(paramUuid(req.params.id));
    res.json({ success: true, data });
  } catch (err) {
    next(err);
  }
});

adminUsersRouter.patch(
  '/:id/role',
  validateBody(updateUserRoleSchema),
  async (req: AuthenticatedRequest, res, next) => {
    try {
      const data = await updateAdminUserRole(
        paramUuid(req.params.id),
        req.body.role,
        req.user!.id,
        req.body.reason ?? '',
        req.ip,
      );
      res.json({ success: true, data });
    } catch (err) {
      next(err);
    }
  },
);

adminUsersRouter.patch(
  '/:id/status',
  validateBody(updateUserStatusSchema),
  async (req: AuthenticatedRequest, res, next) => {
    try {
      const data = await updateAdminUserStatus(
        paramUuid(req.params.id),
        req.body.status,
        req.user!.id,
        req.body.reason ?? '',
        req.ip,
      );
      res.json({ success: true, data });
    } catch (err) {
      next(err);
    }
  },
);

adminUsersRouter.delete('/:id', async (req: AuthenticatedRequest, res, next) => {
  try {
    const data = await deleteAdminUser(paramUuid(req.params.id), req.user!.id, req.ip);
    res.json({ success: true, data });
  } catch (err) {
    next(err);
  }
});
