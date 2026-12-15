import { Router } from 'express';
import { prisma } from '../db/prisma.js';

export const healthRouter = Router();

healthRouter.get('/', async (_req, res) => {
  let database = 'unknown';
  try {
    await prisma.$queryRaw`SELECT 1`;
    database = 'connected';
  } catch {
    database = 'disconnected';
  }

  res.json({
    success: true,
    data: {
      service: 'zuno-api',
      status: 'ok',
      database,
      timestamp: new Date().toISOString(),
    },
  });
});
