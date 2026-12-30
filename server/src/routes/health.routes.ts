import { Router, type Request, type Response } from 'express';
import { checkDatabaseConnection } from '../db/prisma.js';

export const healthRouter = Router();

export function livenessHandler(_req: Request, res: Response) {
  res.json({
    success: true,
    data: {
      service: 'roadcode-api',
      status: 'alive',
      uptimeSeconds: Math.floor(process.uptime()),
      timestamp: new Date().toISOString(),
    },
  });
}

export async function readinessHandler(_req: Request, res: Response) {
  const timestamp = new Date().toISOString();
  try {
    await checkDatabaseConnection();
    res.json({
      success: true,
      data: {
        service: 'roadcode-api',
        status: 'ready',
        database: 'connected',
        timestamp,
      },
    });
  } catch {
    res.status(503).json({
      success: false,
      error: {
        code: 'SERVICE_UNAVAILABLE',
        message: 'Database connectivity check failed',
      },
      data: {
        service: 'roadcode-api',
        status: 'not_ready',
        database: 'disconnected',
        timestamp,
      },
    });
  }
}

healthRouter.get('/live', livenessHandler);
healthRouter.get('/ready', readinessHandler);
healthRouter.get('/', readinessHandler);
