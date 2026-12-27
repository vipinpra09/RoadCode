import type { NextFunction, Request, Response } from 'express';
import { ZodError } from 'zod';
import { logger } from '../config/logger.js';
import { AppError } from '../utils/errors.js';

export function errorHandler(
  err: unknown,
  req: Request,
  res: Response,
  _next: NextFunction,
): void {
  if (res.headersSent) {
    _next(err);
    return;
  }

  const requestId = typeof res.locals?.requestId === 'string' ? res.locals.requestId : undefined;

  if (typeof err === 'object' && err !== null && 'type' in err) {
    const tooLarge = err.type === 'entity.too.large';
    if (tooLarge || err.type === 'entity.parse.failed') {
      res.status(tooLarge ? 413 : 400).json({
        success: false,
        error: {
          code: tooLarge ? 'PAYLOAD_TOO_LARGE' : 'INVALID_JSON',
          message: tooLarge ? 'Request payload is too large' : 'Request contains malformed JSON',
          ...(requestId ? { requestId } : {}),
        },
      });
      return;
    }
  }

  if (err instanceof AppError) {
    res.status(err.statusCode).json({
      success: false,
      error: {
        code: err.code,
        message: err.message,
        ...(err.details ? { details: err.details } : {}),
        ...(requestId ? { requestId } : {}),
      },
    });
    return;
  }

  if (err instanceof ZodError) {
    const issues = err.issues;
    res.status(400).json({
      success: false,
      error: {
        code: 'VALIDATION_ERROR',
        message: issues[0]?.message || 'Validation failed',
        details: issues.map((e) => ({
          path: e.path.join('.'),
          message: e.message,
        })),
      },
    });
    return;
  }

  // Handle Prisma known unique constraint / not found errors safely without leaking internals
  if (
    typeof err === 'object' &&
    err !== null &&
    'code' in err &&
    typeof (err as { code?: unknown }).code === 'string'
  ) {
    const prismaCode = (err as { code: string }).code;
    if (prismaCode === 'P2034') {
      res.status(409).json({
        success: false,
        error: { code: 'CONCURRENT_UPDATE', message: 'Another update occurred. Please retry.' },
      });
      return;
    }
    if (prismaCode === 'P2002') {
      res.status(409).json({
        success: false,
        error: {
          code: 'CONFLICT',
          message: 'A record with this unique value already exists',
        },
      });
      return;
    }
    if (prismaCode === 'P2025') {
      res.status(404).json({
        success: false,
        error: {
          code: 'NOT_FOUND',
          message: 'Requested record was not found',
        },
      });
      return;
    }
    if (prismaCode === 'P2003') {
      res.status(400).json({
        success: false,
        error: {
          code: 'INVALID_REFERENCE',
          message: 'Referenced record does not exist',
        },
      });
      return;
    }
    if (
      prismaCode === 'P1001' ||
      prismaCode === 'P1002' ||
      prismaCode === 'P1008' ||
      prismaCode === 'P1017' ||
      prismaCode === 'P2024' ||
      prismaCode === 'P2028'
    ) {
      logger.error({ prismaCode, path: req.path }, 'Database connectivity error');
      res.status(503).json({
        success: false,
        error: {
          code: 'DATABASE_UNAVAILABLE',
          message: 'Database is temporarily unavailable. Please try again shortly.',
        },
      });
      return;
    }
  }

  if (
    typeof err === 'object' &&
    err !== null &&
    'name' in err &&
    (err as { name?: string }).name === 'PrismaClientInitializationError'
  ) {
    logger.error({ path: req.path }, 'Prisma client initialization error');
    res.status(503).json({
      success: false,
      error: {
        code: 'DATABASE_UNAVAILABLE',
        message: 'Database is temporarily unavailable. Please try again shortly.',
      },
    });
    return;
  }

  logger.error(
    { err, requestId, path: req.path, method: req.method },
    'Unhandled server error',
  );

  res.status(500).json({
    success: false,
    error: {
      code: 'INTERNAL_SERVER_ERROR',
      message: 'An unexpected error occurred. Please try again later.',
      ...(requestId ? { requestId } : {}),
    },
  });
}

export function notFoundHandler(_req: Request, res: Response): void {
  res.status(404).json({
    success: false,
    error: {
      code: 'NOT_FOUND',
      message: 'API endpoint not found',
    },
  });
}
