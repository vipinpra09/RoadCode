import dotenv from 'dotenv';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

if (typeof import.meta.url === 'string' && import.meta.url.startsWith('file:')) {
  const __dirname = path.dirname(fileURLToPath(import.meta.url));
  dotenv.config({ path: path.resolve(__dirname, '../../../.env') });
  dotenv.config({ path: path.resolve(__dirname, '../../.env') });
}

const isProd = process.env.NODE_ENV === 'production';
const rawSessionSecret =
  process.env.SESSION_SECRET ||
  (isProd ? '' : 'roadcode-dev-session-secret-change-in-production-32chars');

if (isProd && rawSessionSecret.length < 32) {
  throw new Error(
    'FATAL: SESSION_SECRET must be set and at least 32 characters in production.',
  );
}

export const env = {
  nodeEnv: process.env.NODE_ENV || 'development',
  isProd,
  port: Number(process.env.PORT || 4000),
  clientUrl: process.env.CLIENT_URL || 'http://localhost:5173',
  allowedOrigins: process.env.ALLOWED_ORIGINS || '',
  databaseUrl: process.env.DATABASE_URL || '',
  sessionSecret: rawSessionSecret,
  sessionTtlDays: Math.max(1, Number(process.env.SESSION_TTL_DAYS || 14)),
  geminiApiKey: process.env.GEMINI_API_KEY || '',
  geminiModel: process.env.GEMINI_MODEL || 'gemini-3.5-flash-lite',
  geminiModels: (
    process.env.GEMINI_MODELS ||
    'gemini-3.5-flash-lite,gemini-3.1-flash-lite,gemini-4-hydrogen,gemma-4-26b-a4b-it,gemma-4-31b-it'
  )
    .split(',')
    .map((m) => m.trim())
    .filter(Boolean),
  aiMaxOutputTokens: Math.max(512, Number(process.env.AI_MAX_OUTPUT_TOKENS || 8192)),
  aiDailyRequestLimit: Math.max(1, Number(process.env.AI_DAILY_REQUEST_LIMIT || 5)),
  tinyfishApiKey: process.env.TINYFISH_API_KEY || '',
  tinyfishUserLimit: Math.max(1, Number(process.env.TINYFISH_USER_LIMIT || 5)),
  youtubeApiKey: process.env.YOUTUBE_API_KEY || '',
  uploadthingToken: process.env.UPLOADTHING_TOKEN || '',
  maxRoadmapsPerUser: Math.max(1, Number(process.env.MAX_ROADMAPS_PER_USER || 5)),
  maxResourcesPerUser: Math.max(1, Number(process.env.MAX_RESOURCES_PER_USER || 5)),
  restrictedPasswordLogin: process.env.RESTRICTED_PASSWORD_LOGIN === 'true',
  passwordLoginUserIds: (process.env.PASSWORD_LOGIN_USER_IDS || '').split(',').map((id) => id.trim()).filter(Boolean),
  clerkAuthEnabled: process.env.CLERK_AUTH_ENABLED === 'true',
  clerkPublishableKey: process.env.CLERK_PUBLISHABLE_KEY || '',
  clerkSecretKey: process.env.CLERK_SECRET_KEY || '',
  clerkJwtKey: process.env.CLERK_JWT_KEY || '',
  clerkIssuer: process.env.CLERK_ISSUER || '',
  clerkAuthorizedParties: process.env.CLERK_AUTHORIZED_PARTIES || '',
  clerkWebhookSigningSecret: process.env.CLERK_WEBHOOK_SIGNING_SECRET || '',
};
