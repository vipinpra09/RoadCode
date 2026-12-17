import type { NextFunction, Request, Response } from 'express';
import { z, type ZodSchema } from 'zod';
import { AppError } from '../utils/errors.js';

const uuidSchema = z.string().uuid('Invalid resource ID format');

export function paramUuid(value: string | string[] | undefined): string {
  const raw = Array.isArray(value) ? value[0] : value;
  const parsed = uuidSchema.safeParse(raw);
  if (!parsed.success) {
    throw new AppError('Invalid ID format', 400, 'INVALID_ID');
  }
  return parsed.data;
}

export function optionalQueryUuid(value: unknown): string | undefined {
  if (typeof value !== 'string') return undefined;
  const trimmed = value.trim();
  if (!trimmed) return undefined;
  const parsed = uuidSchema.safeParse(trimmed);
  if (!parsed.success) {
    throw new AppError('Invalid ID format', 400, 'INVALID_ID');
  }
  return parsed.data;
}

export function validateBody<T>(schema: ZodSchema<T>) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    try {
      req.body = schema.parse(req.body);
      next();
    } catch (err) {
      next(err);
    }
  };
}
