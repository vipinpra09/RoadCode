import { Router } from 'express';
import { getYouTubePlaylistDetails } from '../services/youtube.service.js';

export const youtubeRouter = Router();

youtubeRouter.get('/playlist/:playlistId', async (req, res, next) => {
  try {
    const data = await getYouTubePlaylistDetails(String(req.params.playlistId || '').trim());
    res.setHeader('Cache-Control', 'public, max-age=600');
    res.json({ success: true, data });
  } catch (err) {
    next(err);
  }
});
