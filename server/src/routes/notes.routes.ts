import { CURATED_PUBLIC_SHEETS } from '../services/curated-resources.js';
import { Router } from 'express';
import { downloadCountRateLimiter } from '../middleware/rateLimit.js';
import { paramUuid } from '../middleware/validate.js';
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
    res.setHeader('Cache-Control', 'private, no-store');
    res.json({ success: true, data: items });
  } catch (err) {
    next(err);
  }
});

notesRouter.get('/public/:id/download', downloadCountRateLimiter, async (req, res, next) => {
  try {
    const id = paramUuid(req.params.id);
    const curated = CURATED_PUBLIC_SHEETS.find((sheet) => sheet.id === id);
    if (curated) {
      res.redirect(302, curated.fileUrl);
      return;
    }
    const file = await getNoteDownload(id);
    await streamStoredDownload(req, res, file, () => recordPublicNoteDownload(id));
  } catch (err) {
    next(err);
  }
});
