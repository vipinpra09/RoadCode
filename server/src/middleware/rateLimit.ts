import rateLimit from 'express-rate-limit';
import { env } from '../config/env.js';
import { hasUnlimitedUserQuotas } from '../utils/quotas.js';
import type { AuthenticatedRequest } from './auth.js';

const isTest = env.nodeEnv === 'test';

export const globalRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: isTest ? 10000 : 600,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    error: {
      code: 'RATE_LIMITED',
      message: 'Too many requests. Please slow down and try again shortly.',
    },
  },
});

export const authRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: isTest ? 1000 : 20,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    error: {
      code: 'AUTH_RATE_LIMITED',
      message: 'Too many authentication attempts. Please wait 15 minutes before trying again.',
    },
  },
});

export const aiRateLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: isTest ? 1000 : 15,
  skip: (req) => hasUnlimitedUserQuotas((req as AuthenticatedRequest).user),
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    error: {
      code: 'AI_RATE_LIMITED',
      message: 'AI request rate limit reached. Please wait a minute before sending another request.',
    },
  },
});

export const importRateLimiter = rateLimit({
  windowMs: 5 * 60 * 1000,
  max: isTest ? 1000 : 10,
  skip: (req) => hasUnlimitedUserQuotas((req as AuthenticatedRequest).user),
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    error: {
      code: 'IMPORT_RATE_LIMITED',
      message: 'Too many roadmap import requests. Please wait a few minutes before trying again.',
    },
  },
});

export const youtubeRateLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: isTest ? 1000 : 30,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    error: {
      code: 'YOUTUBE_RATE_LIMITED',
      message: 'Too many YouTube playlist lookups. Please wait a minute and try again.',
    },
  },
});

export const downloadCountRateLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: isTest ? 1000 : 30,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    error: {
      code: 'DOWNLOAD_RATE_LIMITED',
      message: 'Too many download requests. Please wait a minute and try again.',
    },
  },
});
