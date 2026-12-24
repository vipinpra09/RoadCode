import { Router } from 'express';
import { paramUuid } from '../middleware/validate.js';
import {
  getPublicCompanyPackDownloadUrl,
  incrementPublicCompanyPackDownloadCount,
  listPublicCompanyPacks,
} from '../services/companyPacks.service.js';

export const companyPacksRouter = Router();

// Public unauthenticated list of downloadable company-wise interview question PDFs
companyPacksRouter.get('/public', async (req, res, next) => {
  try {
    const items = await listPublicCompanyPacks({
      search: typeof req.query.search === 'string' ? req.query.search : undefined,
      company: typeof req.query.company === 'string' ? req.query.company : undefined,
      role: typeof req.query.role === 'string' ? req.query.role : undefined,
      timeframe: typeof req.query.timeframe === 'string' ? req.query.timeframe : undefined,
      difficulty: typeof req.query.difficulty === 'string' ? req.query.difficulty : undefined,
    });
    res.json({ success: true, data: items });
  } catch (err) {
    next(err);
  }
});

// Increment download count and return updated total
companyPacksRouter.post('/public/:id/download', async (req, res, next) => {
  try {
    const result = await incrementPublicCompanyPackDownloadCount(paramUuid(req.params.id));
    res.json({
      success: true,
      data: {
        id: result.id,
        downloadCount: result.downloadCount,
      },
    });
  } catch (err) {
    next(err);
  }
});

// GET is read-only; the POST endpoint records download counts.
companyPacksRouter.get('/public/:id/download', async (req, res, next) => {
  try {
    const fileUrl = await getPublicCompanyPackDownloadUrl(paramUuid(req.params.id));
    res.redirect(302, fileUrl);
  } catch (err) {
    next(err);
  }
});
