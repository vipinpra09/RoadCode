import { Router } from 'express';
import { isUploadThingUrl } from '@roadcode/shared';
import { requireTrustedOrigin } from '../middleware/csrf.js';
import { downloadCountRateLimiter } from '../middleware/rateLimit.js';
import { paramUuid } from '../middleware/validate.js';
import {
  getPublicNoteDownloadUrl,
  incrementPublicNoteDownloadCount,
  listPublicNotes,
} from '../services/notes.service.js';
import { AppError } from '../utils/errors.js';

export const notesRouter = Router();

function isAllowedDownloadRedirect(rawUrl: string): boolean {
  const trimmed = rawUrl.trim();
  if (!trimmed) return false;
  if (trimmed.startsWith('/resources/') && !trimmed.startsWith('//') && !trimmed.includes('\\')) {
    return true;
  }
  return isUploadThingUrl(trimmed);
}

// Public unauthenticated list of downloadable PDF notes
notesRouter.get('/public', async (req, res, next) => {
  try {
    const items = await listPublicNotes({
      search: typeof req.query.search === 'string' ? req.query.search : undefined,
      category: typeof req.query.category === 'string' ? req.query.category : undefined,
    });
    res.setHeader('Cache-Control', 'public, max-age=30, s-maxage=120, stale-while-revalidate=300');
    res.json({ success: true, data: items });
  } catch (err) {
    next(err);
  }
});

// Increment download count for a public PDF note and return the updated count
notesRouter.post(
  '/public/:id/download',
  requireTrustedOrigin,
  downloadCountRateLimiter,
  async (req, res, next) => {
    try {
      const result = await incrementPublicNoteDownloadCount(paramUuid(req.params.id));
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
  },
);

// GET is read-only; the POST endpoint records download counts.
notesRouter.get('/public/:id/download', async (req, res, next) => {
  try {
    const fileUrl = await getPublicNoteDownloadUrl(paramUuid(req.params.id));
    if (!isAllowedDownloadRedirect(fileUrl)) {
      throw new AppError('Download URL is not permitted.', 502, 'INVALID_DOWNLOAD_URL');
    }
    res.redirect(302, fileUrl);
  } catch (err) {
    next(err);
  }
});