import { Router } from 'express';
import type { JobSource } from '@roadcode/shared';
import { listTechJobs } from '../services/jobs.service.js';

export const jobsRouter = Router();

const VALID_SOURCES = new Set<JobSource | 'all'>(['all', 'himalayas', 'arbeitnow', 'remoteok']);

jobsRouter.get('/', async (req, res, next) => {
  try {
    const search = typeof req.query.search === 'string' ? req.query.search : undefined;
    const rawSource = typeof req.query.source === 'string' ? req.query.source : 'all';
    const source = VALID_SOURCES.has(rawSource as JobSource | 'all')
      ? (rawSource as JobSource | 'all')
      : 'all';
    const remote =
      req.query.remote === 'true' ? true : req.query.remote === 'false' ? false : undefined;
    const rawLimit = typeof req.query.limit === 'string' ? Number(req.query.limit) : undefined;
    const limit = rawLimit && Number.isFinite(rawLimit) ? rawLimit : undefined;

    const data = await listTechJobs({ search, source, remote, limit });
    res.json({ success: true, data });
  } catch (err) {
    next(err);
  }
});
