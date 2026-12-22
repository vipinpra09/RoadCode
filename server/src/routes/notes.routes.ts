import { Router } from 'express';
import { listPublicNotes } from '../services/notes.service.js';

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
