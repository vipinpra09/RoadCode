import { Router } from 'express';
import { youtubeRateLimiter } from '../middleware/rateLimit.js';
import { getYouTubePlaylistDetails } from '../services/youtube.service.js';

export const youtubeRouter = Router();

youtubeRouter.get('/playlist/:playlistId', youtubeRateLimiter, async (req, res, next) => {
  try {
    const data = await getYouTubePlaylistDetails(String(req.params.playlistId || '').trim());
    res.json({ success: true, data });
  } catch (err) {
    next(err);
  }
});
