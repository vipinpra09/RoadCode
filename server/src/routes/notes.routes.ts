import { Router } from 'express';
import { requireAuth } from '../middleware/auth.js';
import { downloadCountRateLimiter } from '../middleware/rateLimit.js';
import { paramUuid } from '../middleware/validate.js';
import { CURATED_PUBLIC_SHEETS } from '../services/curated-resources.js';
import { CURATED_RESOURCE_FILES } from '../services/curatedResourceFiles.js';
import {
  listPublicNoteCategories,
  getNoteDownload,
  recordPublicNoteDownload,
  listPublicNotes,
} from '../services/notes.service.js';
import { streamStoredDownload } from '../utils/storageDownload.js';

export const notesRouter = Router();

notesRouter.get('/public/categories', async (_req, res, next) => {
  try {
    res.setHeader('Cache-Control', 'public, max-age=30, s-maxage=60, stale-while-revalidate=120');
    res.json({ success: true, data: await listPublicNoteCategories() });
  } catch (err) {
    next(err);
  }
});

// Public unauthenticated list of downloadable PDF notes
notesRouter.get('/public', async (req, res, next) => {
  try {
    const items = await listPublicNotes({
      page: Number(req.query.page),
      limit: Number(req.query.limit),
      search: typeof req.query.search === 'string' ? req.query.search : undefined,
      category: typeof req.query.category === 'string' ? req.query.category : undefined,
    });
    res.setHeader('Cache-Control', 'public, max-age=30, s-maxage=60, stale-while-revalidate=120');
    res.json({ success: true, data: items });
  } catch (err) {
    next(err);
  }
});

notesRouter.get('/public/:id/download', requireAuth, downloadCountRateLimiter, async (req, res, next) => {
  try {
    const id = paramUuid(req.params.id);
    const curated = CURATED_PUBLIC_SHEETS.find((sheet) => sheet.id === id);
    if (curated) {
      const embedded = CURATED_RESOURCE_FILES[curated.fileName];
      if (!embedded) {
        res.status(404).json({
          success: false,
          error: { code: 'NOT_FOUND', message: 'File not found' },
        });
        return;
      }
      const bytes = Buffer.from(embedded.base64, 'base64');
      res.setHeader('Content-Type', embedded.mimeType);
      res.setHeader('Content-Length', String(bytes.length));
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader('Cache-Control', 'private, no-store');
      res.attachment(embedded.fileName);
      res.send(bytes);
      return;
    }
    const file = await getNoteDownload(id);
    await streamStoredDownload(req, res, file, () => recordPublicNoteDownload(id));
  } catch (err) {
    next(err);
  }
});
