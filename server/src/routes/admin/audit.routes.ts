import { Router } from 'express';
import { optionalQueryUuid } from '../../middleware/validate.js';
import { listAuditLogs } from '../../services/admin/audit.service.js';

export const adminAuditRouter = Router();

// Append-only audit logs: read-only via API; no PUT/PATCH/DELETE endpoints exist.
adminAuditRouter.get('/', async (req, res, next) => {
  try {
    const data = await listAuditLogs({
      page: req.query.page ? Number(req.query.page) : 1,
      limit: req.query.limit ? Number(req.query.limit) : 25,
      search: typeof req.query.search === 'string' ? req.query.search : undefined,
      actorId: optionalQueryUuid(req.query.actorId),
      action: typeof req.query.action === 'string' ? req.query.action : undefined,
      from: typeof req.query.from === 'string' ? req.query.from : undefined,
      to: typeof req.query.to === 'string' ? req.query.to : undefined,
    });
    res.json({ success: true, data });
  } catch (err) {
    next(err);
  }
});
