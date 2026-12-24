import { Router } from 'express';
import { paramUuid } from '../middleware/validate.js';
import {
  getPublicNoteDownloadUrl,
  incrementPublicNoteDownloadCount,
  listPublicNotes,
} from '../services/notes.service.js';

export const notesRouter = Router();

// Public unauthenticated list of downloadable PDF notes
notesRouter.get('/public', async (req, res, next) => {
  try {
    const items = await listPublicNotes({
      search: typeof req.query.search === 'string' ? req.query.search : undefined,
      category: typeof req.query.category === 'string' ? req.query.category : undefined,
    });
    res.json({ success: true, data: items });
  } catch (err) {
    next(err);
  }
});

// Increment download count for a public PDF note and return the updated count
notesRouter.post('/public/:id/download', async (req, res, next) => {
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
});

// GET is read-only; the POST endpoint records download counts.
notesRouter.get('/public/:id/download', async (req, res, next) => {
  try {
    const fileUrl = await getPublicNoteDownloadUrl(paramUuid(req.params.id));
    res.redirect(302, fileUrl);
  } catch (err) {
    next(err);
  }
});