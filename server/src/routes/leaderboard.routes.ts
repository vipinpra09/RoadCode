import { Router } from 'express';
import { requireAuth, type AuthenticatedRequest } from '../middleware/auth.js';
import { getXpLeaderboard } from '../services/leaderboard.service.js';

export const leaderboardRouter = Router();

leaderboardRouter.use(requireAuth);

leaderboardRouter.get('/', async (req: AuthenticatedRequest, res, next) => {
  try {
    const data = await getXpLeaderboard(req.user!.id, 10);
    res.json({ success: true, data });
  } catch (err) {
    next(err);
  }
});
