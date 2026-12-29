import { Router } from 'express';
import { requireAuth } from '../middleware/auth.js';
import { downloadCountRateLimiter } from '../middleware/rateLimit.js';
import { paramUuid } from '../middleware/validate.js';
import {
  listPublicCompanies,
  getCompanyPackDownload,
  recordPublicCompanyPackDownload,
  listPublicCompanyPacks,
} from '../services/companyPacks.service.js';
import { streamStoredDownload } from '../utils/storageDownload.js';

export const companyPacksRouter = Router();

companyPacksRouter.get('/public/companies', async (_req, res, next) => {
  try {
    res.setHeader('Cache-Control', 'public, max-age=30, s-maxage=60, stale-while-revalidate=120');
    res.json({ success: true, data: await listPublicCompanies() });
  } catch (err) {
    next(err);
  }
});

// Public unauthenticated list of downloadable company-wise interview question PDFs
companyPacksRouter.get('/public', async (req, res, next) => {
  try {
    const items = await listPublicCompanyPacks({
      page: Number(req.query.page),
      limit: Number(req.query.limit),
      search: typeof req.query.search === 'string' ? req.query.search : undefined,
      company: typeof req.query.company === 'string' ? req.query.company : undefined,
      companyGroup: typeof req.query.companyGroup === 'string' ? req.query.companyGroup : undefined,
      role: typeof req.query.role === 'string' ? req.query.role : undefined,
      timeframe: typeof req.query.timeframe === 'string' ? req.query.timeframe : undefined,
      difficulty: typeof req.query.difficulty === 'string' ? req.query.difficulty : undefined,
    });
    res.setHeader('Cache-Control', 'public, max-age=30, s-maxage=60, stale-while-revalidate=120');
    res.json({ success: true, data: items });
  } catch (err) {
    next(err);
  }
});

companyPacksRouter.get('/public/:id/download', requireAuth, downloadCountRateLimiter, async (req, res, next) => {
  try {
    const id = paramUuid(req.params.id);
    const file = await getCompanyPackDownload(id);
    await streamStoredDownload(req, res, file, () => recordPublicCompanyPackDownload(id));
  } catch (err) {
    next(err);
  }
});
