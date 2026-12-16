import dotenv from 'dotenv';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.resolve(__dirname, '../../../.env') });
dotenv.config({ path: path.resolve(__dirname, '../../.env') });

const isProd = process.env.NODE_ENV === 'production';

export const env = {
  nodeEnv: process.env.NODE_ENV || 'development',
  isProd,
  port: Number(process.env.PORT || 4000),
  clientUrl: process.env.CLIENT_URL || 'http://localhost:5173',
  databaseUrl: process.env.DATABASE_URL || '',
  sessionSecret:
    process.env.SESSION_SECRET ||
    (isProd ? '' : 'zuno-dev-session-secret-change-in-production-32chars'),
  sessionTtlDays: Math.max(1, Number(process.env.SESSION_TTL_DAYS || 14)),
  geminiApiKey: process.env.GEMINI_API_KEY || '',
  geminiModel: process.env.GEMINI_MODEL || 'gemini-2.5-flash-lite',
  geminiModels: (
    process.env.GEMINI_MODELS ||
    'gemini-2.5-flash-lite,gemini-3.1-flash-lite,gemini-3.5-flash-lite'
  )
    .split(',')
    .map((m) => m.trim())
    .filter(Boolean),
  aiMaxOutputTokens: Math.max(512, Number(process.env.AI_MAX_OUTPUT_TOKENS || 4096)),
  aiDailyRequestLimit: Math.max(1, Number(process.env.AI_DAILY_REQUEST_LIMIT || 5)),
  tinyfishApiKey: process.env.TINYFISH_API_KEY || '',
  tinyfishUserLimit: Math.max(1, Number(process.env.TINYFISH_USER_LIMIT || 5)),
  maxRoadmapsPerUser: Math.max(1, Number(process.env.MAX_ROADMAPS_PER_USER || 5)),
  maxResourcesPerUser: Math.max(1, Number(process.env.MAX_RESOURCES_PER_USER || 5)),
};
