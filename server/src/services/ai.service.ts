import { assertNotMinor } from './privacy.service.js';
import crypto from 'node:crypto';
import {
  foundResourcesResponseSchema,
  generatedQuizSchema,
  generatedRoadmapSchema,
  generatedStudyPlanSchema,
  improvedRoadmapResponseSchema,
  isSafeResourceUrl,
  progressAnalysisResponseSchema,
  type GeneratedRoadmap,
} from '@roadcode/shared';
import { Prisma } from '@prisma/client';
import type { z } from 'zod';
import { env } from '../config/env.js';
import { logger } from '../config/logger.js';
import { prisma } from '../db/prisma.js';
import { hasUnlimitedUserQuotas } from '../utils/quotas.js';
import {
  AppError,
  ForbiddenError,
  NotFoundError,
  ServiceUnavailableError,
} from '../utils/errors.js';
import { calculateRoadmapProgress } from '../utils/progress.js';
import { maskIndianPii } from '../utils/piiMasker.js';
import {
  getAnalyticsActivity,
  getAnalyticsOverview,
  getAnalyticsRoadmaps,
} from './analytics.service.js';
import { assertRoadmapLimitNotReached, lockUserQuotaRow } from './roadmap.service.js';
import { getPlatformSettings } from './admin/settings.service.js';

interface CacheEntry<T> {
  value: T;
  expiresAt: number;
}

const aiResponseCache = new Map<string, CacheEntry<unknown>>();
const inFlightAiRequests = new Map<string, Promise<unknown>>();
const CACHE_TTL_MS = 10 * 60 * 1000;

export function clearAiResponseCache(): void {
  aiResponseCache.clear();
  inFlightAiRequests.clear();
}

function getCached<T>(key: string): T | null {
  const entry = aiResponseCache.get(key);
  if (!entry) return null;
  if (Date.now() > entry.expiresAt) {
    aiResponseCache.delete(key);
    return null;
  }
  return structuredClone(entry.value) as T;
}

function setCached<T>(key: string, value: T): void {
  if (aiResponseCache.size > 200) {
    const firstKey = aiResponseCache.keys().next().value;
    if (firstKey) aiResponseCache.delete(firstKey);
  }
  aiResponseCache.set(key, { value: structuredClone(value), expiresAt: Date.now() + CACHE_TTL_MS });
}

function stableStringify(value: unknown): string {
  if (value === null || typeof value !== 'object') {
    return JSON.stringify(value);
  }
  if (Array.isArray(value)) {
    return `[${value.map((item) => stableStringify(item)).join(',')}]`;
  }
  const obj = value as Record<string, unknown>;
  const keys = Object.keys(obj)
    .filter((k) => obj[k] !== undefined)
    .sort();
  return `{${keys.map((k) => `${JSON.stringify(k)}:${stableStringify(obj[k])}`).join(',')}}`;
}

const MODEL_LABELS: Record<string, string> = {
  'gemini-2.5-flash-lite': 'Gemini 2.5 Flash Lite',
  'gemini-3.1-flash-lite': 'Gemini 3.1 Flash Lite',
  'gemini-3.5-flash-lite': 'Gemini 3.5 Flash Lite',
  'gemini-4-hydrogen': 'Gemini 4 Hydrogen',
  'gemma-4-26b-a4b-it': 'Gemma 4 26B A4B',
  'gemma-4-31b-it': 'Gemma 4 31B',
};

function formatModelLabel(modelId: string): string {
  if (MODEL_LABELS[modelId]) return MODEL_LABELS[modelId];
  return modelId
    .split('-')
    .map((part) => (part ? part[0].toUpperCase() + part.slice(1) : ''))
    .join(' ');
}

function resolveModel(requestedModel?: string): string {
  const allowed = env.geminiModels.length > 0 ? env.geminiModels : [env.geminiModel];
  if (!requestedModel || !requestedModel.trim()) {
    return allowed.includes(env.geminiModel) ? env.geminiModel : allowed[0];
  }
  const normalized = requestedModel.trim();
  if (!allowed.includes(normalized)) {
    throw new AppError(
      `Model "${normalized}" is not enabled. Allowed models: ${allowed.join(', ')}`,
      400,
      'UNSUPPORTED_AI_MODEL',
    );
  }
  return normalized;
}

function makeCacheKey(userId: string, operation: string, model: string, payload: unknown): string {
  return crypto
    .createHash('sha256')
    .update(stableStringify({ userId, operation, model, payload }))
    .digest('hex');
}

const QUOTA_WINDOW_MS = 60 * 60 * 1000; // 1 hour

function isWithinQuotaWindow(resetAt: Date | string | null | undefined, now: Date): boolean {
  if (!resetAt) return false;
  const resetMs = new Date(resetAt).getTime();
  if (Number.isNaN(resetMs)) return false;
  return now.getTime() - resetMs < QUOTA_WINDOW_MS;
}

export async function assertAiConsentGranted(userId: string): Promise<void> {
  await assertNotMinor(userId);
  const latest = await prisma.consentRecord.findFirst({
    where: { userId, purpose: 'AI_PROCESSING' },
    orderBy: { createdAt: 'desc' },
    select: { granted: true },
  });
  if (!latest || !latest.granted) {
    throw new ForbiddenError(
      'AI processing consent is required. Enable AI consent in Settings -> Privacy & DPDP Rights.',
      'AI_CONSENT_REQUIRED',
    );
  }
}

async function isAdminUser(userId: string): Promise<boolean> {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { role: true, username: true },
  });
  return hasUnlimitedUserQuotas(user);
}

export interface AiQuotaSnapshot {
  remaining: number | null;
  limit: number | null;
  unlimited: boolean;
}

async function getCurrentAiQuota(userId: string): Promise<AiQuotaSnapshot> {
  if (await isAdminUser(userId)) {
    return { remaining: null, limit: null, unlimited: true };
  }
  const now = new Date();
  const limit = env.aiDailyRequestLimit;
  const prefs = await prisma.userPreferences.findUnique({
    where: { userId },
    select: { aiRequestsToday: true, aiRequestsResetAt: true },
  });
  const used =
    prefs && isWithinQuotaWindow(prefs.aiRequestsResetAt, now) ? prefs.aiRequestsToday : 0;
  return {
    remaining: Math.max(0, limit - used),
    limit,
    unlimited: false,
  };
}

async function getCurrentTinyfishQuota(userId: string): Promise<AiQuotaSnapshot> {
  if (await isAdminUser(userId)) {
    return { remaining: null, limit: null, unlimited: true };
  }
  const now = new Date();
  const limit = env.tinyfishUserLimit;
  const prefs = await prisma.userPreferences.findUnique({
    where: { userId },
    select: { tinyfishRequestsUsed: true, tinyfishRequestsResetAt: true },
  });
  const used =
    prefs && isWithinQuotaWindow(prefs.tinyfishRequestsResetAt, now)
      ? (prefs.tinyfishRequestsUsed ?? 0)
      : 0;
  return {
    remaining: Math.max(0, limit - used),
    limit,
    unlimited: false,
  };
}

async function reserveAiQuota(userId: string): Promise<AiQuotaSnapshot & { window?: Date }> {
  if (await isAdminUser(userId)) {
    return {
      remaining: null,
      limit: null,
      unlimited: true,
    };
  }

  const now = new Date();
  const limit = env.aiDailyRequestLimit;
  const windowBoundary = new Date(now.getTime() - QUOTA_WINDOW_MS);

  await prisma.userPreferences.upsert({
    where: { userId },
    create: {
      userId,
      aiRequestsToday: 0,
      aiRequestsResetAt: now,
    },
    update: {},
  });

  const resetRes = await prisma.userPreferences.updateMany({
    where: {
      userId,
      aiRequestsResetAt: { lte: windowBoundary },
    },
    data: {
      aiRequestsToday: 1,
      aiRequestsResetAt: now,
    },
  });

  if (resetRes.count === 1) {
    return {
      remaining: Math.max(0, limit - 1),
      window: now,
      limit,
      unlimited: false,
    };
  }

  const current = await prisma.userPreferences.findUnique({
    where: { userId },
    select: { aiRequestsResetAt: true },
  });
  const incRes = await prisma.userPreferences.updateMany({
    where: {
      userId,
      aiRequestsResetAt: { equals: current?.aiRequestsResetAt ?? now, gt: windowBoundary },
      aiRequestsToday: { lt: limit },
    },
    data: {
      aiRequestsToday: { increment: 1 },
    },
  });

  if (incRes.count !== 1) {
    throw new AppError(
      `Hourly Zuno AI limit (${limit} requests per hour) reached. Please try again later.`,
      429,
      'AI_DAILY_LIMIT_REACHED',
    );
  }

  const updated = await prisma.userPreferences.findUnique({
    where: { userId },
    select: { aiRequestsToday: true },
  });
  const used = updated?.aiRequestsToday ?? limit;
  return {
    remaining: Math.max(0, limit - used),
    window: current?.aiRequestsResetAt ?? now,
    limit,
    unlimited: false,
  };
}

async function consumeTinyfishQuota(
  userId: string,
): Promise<AiQuotaSnapshot & { window?: Date }> {
  if (await isAdminUser(userId)) {
    return { remaining: null, limit: null, unlimited: true };
  }

  const now = new Date();
  const limit = env.tinyfishUserLimit;
  const windowBoundary = new Date(now.getTime() - QUOTA_WINDOW_MS);

  await prisma.userPreferences.upsert({
    where: { userId },
    create: {
      userId,
      tinyfishRequestsUsed: 0,
      tinyfishRequestsResetAt: now,
    },
    update: {},
  });

  const resetRes = await prisma.userPreferences.updateMany({
    where: {
      userId,
      tinyfishRequestsResetAt: { lte: windowBoundary },
    },
    data: {
      tinyfishRequestsUsed: 1,
      tinyfishRequestsResetAt: now,
    },
  });

  if (resetRes.count === 1) {
    return { remaining: Math.max(0, limit - 1), limit, unlimited: false, window: now };
  }

  const current = await prisma.userPreferences.findUnique({
    where: { userId },
    select: { tinyfishRequestsResetAt: true },
  });
  const window = current?.tinyfishRequestsResetAt ?? now;

  const incRes = await prisma.userPreferences.updateMany({
    where: {
      userId,
      tinyfishRequestsResetAt: { equals: window, gt: windowBoundary },
      tinyfishRequestsUsed: { lt: limit },
    },
    data: {
      tinyfishRequestsUsed: { increment: 1 },
    },
  });

  if (incRes.count !== 1) {
    throw new AppError(
      `Hourly TinyFish Resource Finder limit (${limit} searches per hour) reached. Please try again later.`,
      429,
      'TINYFISH_LIMIT_REACHED',
    );
  }

  const updated = await prisma.userPreferences.findUnique({
    where: { userId },
    select: { tinyfishRequestsUsed: true },
  });
  const used = updated?.tinyfishRequestsUsed ?? limit;
  return { remaining: Math.max(0, limit - used), limit, unlimited: false, window };
}

function ensureGeminiConfigured(): string {
  if (!env.geminiApiKey || !env.geminiApiKey.trim()) {
    throw new ServiceUnavailableError(
      'Zuno AI requires a server-side GEMINI_API_KEY. Set GEMINI_API_KEY in your .env file and restart the backend.',
      'AI_NOT_CONFIGURED',
    );
  }
  return env.geminiApiKey.trim();
}

function extractJsonText(rawText: string): string {
  const trimmed = rawText.trim();
  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)\s*```/i);
  const candidate = fenced?.[1] ? fenced[1].trim() : trimmed;
  const firstBrace = candidate.indexOf('{');
  const lastBrace = candidate.lastIndexOf('}');
  if (firstBrace !== -1 && lastBrace > firstBrace) {
    return candidate.slice(firstBrace, lastBrace + 1);
  }
  return candidate;
}

function parseAiJson(rawText: string): unknown {
  const extracted = extractJsonText(rawText);
  try {
    return JSON.parse(extracted);
  } catch {
    // Recover from trailing commas before closing braces/brackets
    const withoutTrailingCommas = extracted.replace(/,\s*([}\]])/g, '$1');
    return JSON.parse(withoutTrailingCommas);
  }
}

function sleepWithJitter(attempt: number): Promise<void> {
  if (env.nodeEnv === 'test') {
    return Promise.resolve();
  }
  const baseMs = Math.min(4000, 300 * 2 ** attempt);
  const jitterMs = Math.floor(Math.random() * 200);
  return new Promise((resolve) => setTimeout(resolve, baseMs + jitterMs));
}

export async function withAiQuota<T>(userId: string, request: () => Promise<T>) {
  const { window, ...quota } = await reserveAiQuota(userId);
  try {
    const result = await request();
    return { result, quota };
  } catch (error) {
    if (window) {
      await prisma.userPreferences.updateMany({
        where: { userId, aiRequestsResetAt: window, aiRequestsToday: { gt: 0 } },
        data: { aiRequestsToday: { decrement: 1 } },
      }).catch((refundError) => logger.error({ refundError }, 'Could not refund AI request quota'));
    }
    throw error;
  }
}

export async function recordAiUsageLog(entry: {
  userId?: string | null;
  feature: string;
  model: string;
  success: boolean;
  latencyMs: number;
  promptTokens?: number | null;
  completionTokens?: number | null;
  totalTokens?: number | null;
  errorCode?: string | null;
  errorMessage?: string | null;
}): Promise<void> {
  const aiUsageModel = (prisma as unknown as { aIUsageLog?: typeof prisma.aIUsageLog }).aIUsageLog;
  if (!aiUsageModel || typeof aiUsageModel.create !== 'function') return;
  try {
    await aiUsageModel.create({
      data: {
        id: crypto.randomUUID(),
        userId: entry.userId ?? null,
        feature: entry.feature.slice(0, 60),
        provider: 'google-gemini',
        model: entry.model.slice(0, 80),
        success: entry.success,
        latencyMs: Math.max(0, Math.round(entry.latencyMs)),
        promptTokens: entry.promptTokens ?? null,
        completionTokens: entry.completionTokens ?? null,
        totalTokens: entry.totalTokens ?? null,
        errorCode: entry.errorCode ? entry.errorCode.slice(0, 80) : null,
        errorMessage: entry.errorMessage ? entry.errorMessage.slice(0, 500) : null,
      },
    });
  } catch {
    // Non-blocking instrumentation
  }
}

export async function callGemini(opts: {
  systemInstruction: string;
  userPrompt: string;
  expectJson: boolean;
  temperature?: number;
  maxOutputTokens?: number;
  model?: string;
  userId?: string;
  feature?: string;
  signal?: AbortSignal;
}): Promise<string> {
  const { settings: platformSettings } = await getPlatformSettings();
  if (!platformSettings.aiAssistantEnabled) {
    throw new ServiceUnavailableError(
      'Zuno AI is temporarily disabled by an administrator.',
      'AI_DISABLED_BY_ADMIN',
    );
  }
  const featureName = opts.feature || 'ai_assistant';
  const apiKey = ensureGeminiConfigured();
  const primaryModel = resolveModel(opts.model);
  const allowed = env.geminiModels.length > 0 ? env.geminiModels : [env.geminiModel];
  const fallbackChain = [primaryModel, ...allowed.filter((m) => m !== primaryModel)];

  const { maskedText: safeSystemInstruction, redactedTypes: sysRedacted } = maskIndianPii(
    opts.systemInstruction,
  );
  const { maskedText: safeUserPrompt, redactedTypes: userRedacted } = maskIndianPii(
    opts.userPrompt,
  );
  const redactedTypes = Array.from(new Set([...sysRedacted, ...userRedacted]));
  if (redactedTypes.length > 0 && env.nodeEnv !== 'test') {
    logger.info({ redactedTypes }, 'dpdp_pii_masked_before_ai_call');
  }

  let currentMaxOutputTokens = opts.maxOutputTokens ?? env.aiMaxOutputTokens;
  const buildRequestBody = (maxTokens: number) => ({
    systemInstruction: {
      parts: [{ text: safeSystemInstruction }],
    },
    contents: [
      {
        role: 'user',
        parts: [{ text: safeUserPrompt }],
      },
    ],
    generationConfig: {
      temperature: opts.temperature ?? 0.4,
      maxOutputTokens: maxTokens,
      ...(opts.expectJson ? { responseMimeType: 'application/json' } : {}),
    },
  });

  let lastError: AppError | null = null;
  const deadline = opts.signal ?? AbortSignal.timeout(50_000);
  let attemptsRemaining = 4;

  models: for (const activeModel of fallbackChain) {
    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
      activeModel,
    )}:generateContent`;

    for (let attempt = 0; attempt < 2; attempt++) {
      if (deadline.aborted || attemptsRemaining-- <= 0) break models;
      const startedAt = Date.now();
      let response: Response;
      try {
        response = await fetch(endpoint, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'x-goog-api-key': apiKey,
          },
          body: JSON.stringify(buildRequestBody(currentMaxOutputTokens)),
          signal: AbortSignal.any([deadline, AbortSignal.timeout(18_000)]),
        });
      } catch (err) {
        logger.warn(
          {
            model: activeModel,
            attempt,
            err: err instanceof Error ? err.message : 'network_error',
          },
          'Gemini network error',
        );
        lastError = new ServiceUnavailableError(
          'Unable to reach Gemini AI service right now. Please try again shortly.',
          'AI_PROVIDER_UNREACHABLE',
        );
        if (attempt < 1) {
          await sleepWithJitter(attempt);
          continue;
        }
        break;
      }

      if (!response.ok) {
        if (response.status === 401 || response.status === 403) {
          await recordAiUsageLog({
            userId: opts.userId,
            feature: featureName,
            model: activeModel,
            success: false,
            latencyMs: Date.now() - startedAt,
            errorCode: 'AI_AUTH_FAILED',
            errorMessage: `Provider returned status ${response.status}`,
          });
          throw new ServiceUnavailableError(
            'Gemini API key was rejected by the provider. Verify GEMINI_API_KEY in server configuration.',
            'AI_AUTH_FAILED',
          );
        }

        if (response.status === 404) {
          logger.warn(
            { activeModel },
            'Gemini model returned 404; trying next configured fallback model',
          );
          lastError = new ServiceUnavailableError(
            `Gemini model ${activeModel} was unavailable (404).`,
            'AI_MODEL_UNAVAILABLE',
          );
          break;
        }

        const isTransient = response.status === 429 || response.status >= 500;
        logger.warn(
          { status: response.status, model: activeModel, attempt },
          'Gemini API error response',
        );

        if (response.status === 429) {
          lastError = new AppError(
            'Gemini AI provider rate limit reached. Please wait a moment and try again.',
            429,
            'AI_PROVIDER_RATE_LIMIT',
          );
        } else {
          lastError = new ServiceUnavailableError(
            `Gemini AI returned status ${response.status}. Please try again.`,
            'AI_PROVIDER_ERROR',
          );
        }

        if (isTransient && attempt < 1) {
          await sleepWithJitter(attempt);
          continue;
        }
        break;
      }

      let json: {
        candidates?: Array<{
          finishReason?: string;
          content?: { parts?: Array<{ text?: string; thought?: boolean }> };
        }>;
        usageMetadata?: {
          promptTokenCount?: number;
          candidatesTokenCount?: number;
        };
      };
      try {
        json = (await response.json()) as typeof json;
      } catch {
        throw new ServiceUnavailableError(
          'Gemini AI returned an unreadable response. Please try again shortly.',
          'AI_PROVIDER_ERROR',
        );
      }

      const candidate = json.candidates?.[0];
      const parts = candidate?.content?.parts ?? [];
      const text = parts
        .filter((p) => !p.thought && typeof p.text === 'string')
        .map((p) => p.text!)
        .join('')
        .trim();
      if (!text) {
        lastError = new ServiceUnavailableError(
          'Gemini AI returned an empty response. Please refine your prompt and retry.',
          'AI_EMPTY_RESPONSE',
        );
        break;
      }

      if (opts.expectJson && candidate?.finishReason === 'MAX_TOKENS') {
        const nextMaxTokens = Math.min(32768, Math.max(currentMaxOutputTokens * 2, 16384));
        if (nextMaxTokens > currentMaxOutputTokens && attempt < 1) {
          logger.warn(
            { model: activeModel, currentMaxOutputTokens, nextMaxTokens },
            'Gemini JSON output hit MAX_TOKENS; retrying with higher token limit',
          );
          currentMaxOutputTokens = nextMaxTokens;
          continue;
        }
      }

      const latencyMs = Date.now() - startedAt;
      const actualPromptTokens = json.usageMetadata?.promptTokenCount ?? null;
      const actualCompletionTokens = json.usageMetadata?.candidatesTokenCount ?? null;
      const actualTotalTokens =
        actualPromptTokens !== null && actualCompletionTokens !== null
          ? actualPromptTokens + actualCompletionTokens
          : null;

      await recordAiUsageLog({
        userId: opts.userId,
        feature: featureName,
        model: activeModel,
        success: true,
        latencyMs,
        promptTokens: actualPromptTokens,
        completionTokens: actualCompletionTokens,
        totalTokens: actualTotalTokens,
      });

      const inputTokens =
        actualPromptTokens ?? Math.ceil((safeSystemInstruction.length + safeUserPrompt.length) / 4);
      const outputTokens = actualCompletionTokens ?? Math.ceil(text.length / 4);
      const estimatedCostUsd = Number(
        ((inputTokens * 0.075 + outputTokens * 0.3) / 1_000_000).toFixed(6),
      );

      if (env.nodeEnv !== 'test') {
        logger.info(
          {
            model: activeModel,
            latencyMs,
            inputTokens,
            outputTokens,
            estimatedCostUsd,
          },
          'ai_call_completed',
        );
      }

      return text;
    }
  }

  const finalError =
    (deadline.aborted ? new AppError('AI took too long. Try a shorter request or another model.', 504, 'AI_TIMEOUT') : lastError) ??
    new ServiceUnavailableError(
      'All configured Gemini AI models failed to respond. Please try again shortly.',
      'AI_PROVIDER_ERROR',
    );

  await recordAiUsageLog({
    userId: opts.userId,
    feature: featureName,
    model: primaryModel,
    success: false,
    latencyMs: 0,
    errorCode: finalError.code,
    errorMessage: finalError.message,
  });

  throw finalError;
}

export async function callGeminiStructured<T>(
  schema: z.ZodSchema<T>,
  opts: {
    systemInstruction: string;
    userPrompt: string;
    temperature?: number;
    maxOutputTokens?: number;
    model?: string;
    userId?: string;
    feature?: string;
    signal?: AbortSignal;
  },
): Promise<T> {
  const signal = opts.signal ?? AbortSignal.timeout(50_000);
  const maxOutputTokens = opts.maxOutputTokens ?? Math.max(env.aiMaxOutputTokens, 16384);
  const raw = await callGemini({
    ...opts,
    signal,
    maxOutputTokens,
    expectJson: true,
    feature: opts.feature || 'ai_structured_generation',
  });

  let parsedJson: unknown;
  try {
    parsedJson = parseAiJson(raw);
  } catch {
    logger.warn(
      { feature: opts.feature, length: raw.length },
      'AI returned malformed JSON on initial attempt; retrying with strict JSON prompt',
    );
    const retryRaw = await callGemini({
      ...opts,
    signal,
      systemInstruction: `${opts.systemInstruction}\n\nCRITICAL: Output ONLY a single complete, valid, minified JSON object with no markdown fences, no trailing commas, and no extra text.`,
      temperature: 0.1,
      maxOutputTokens: Math.min(32768, Math.max(maxOutputTokens, 16384)),
      expectJson: true,
      feature: opts.feature || 'ai_structured_generation',
    });
    try {
      parsedJson = parseAiJson(retryRaw);
    } catch {
      throw new AppError(
        'Zuno AI returned malformed JSON. Please try generating again.',
        502,
        'AI_INVALID_JSON',
      );
    }
  }

  const validated = schema.safeParse(parsedJson);
  if (!validated.success) {
    logger.warn({ issues: validated.error.issues }, 'AI output failed Zod validation');
    throw new AppError(
      'Zuno AI output did not match the required structured schema. Please try again.',
      502,
      'AI_SCHEMA_MISMATCH',
      validated.error.issues,
    );
  }

  return validated.data;
}

export async function getAiStatus(userId: string) {
  const allowed = env.geminiModels.length > 0 ? env.geminiModels : [env.geminiModel];
  const defaultModel = allowed.includes(env.geminiModel) ? env.geminiModel : allowed[0];

  const isAdmin = await isAdminUser(userId);
  const now = new Date();
  const prefs = await prisma.userPreferences.findUnique({
    where: { userId },
    select: {
      aiRequestsToday: true,
      aiRequestsResetAt: true,
      tinyfishRequestsUsed: true,
      tinyfishRequestsResetAt: true,
    },
  });

  let usedToday = 0;
  let tinyfishUsed = 0;
  if (prefs) {
    usedToday = isWithinQuotaWindow(prefs.aiRequestsResetAt, now) ? prefs.aiRequestsToday : 0;
    tinyfishUsed = isWithinQuotaWindow(prefs.tinyfishRequestsResetAt, now)
      ? (prefs.tinyfishRequestsUsed ?? 0)
      : 0;
  }

  return {
    configured: Boolean(env.geminiApiKey && env.geminiApiKey.trim()),
    model: defaultModel,
    availableModels: allowed.map((id) => ({
      id,
      label: formatModelLabel(id),
    })),
    dailyLimit: isAdmin ? null : env.aiDailyRequestLimit,
    usedToday,
    remainingToday: isAdmin ? null : Math.max(0, env.aiDailyRequestLimit - usedToday),
    unlimited: isAdmin,
    windowMinutes: 60,
    maxOutputTokens: env.aiMaxOutputTokens,
    tinyfish: {
      configured: Boolean(env.tinyfishApiKey && env.tinyfishApiKey.trim()),
      model: 'TinyFish Web Search',
      limit: isAdmin ? null : env.tinyfishUserLimit,
      used: tinyfishUsed,
      remaining: isAdmin ? null : Math.max(0, env.tinyfishUserLimit - tinyfishUsed),
      unlimited: isAdmin,
      windowMinutes: 60,
    },
  };
}

export async function generateRoadmapWithAi(
  userId: string,
  input: {
    prompt: string;
    subject?: string;
    currentLevel?: string;
    learningGoal?: string;
    dailyStudyMinutes?: number;
    targetDurationDays?: number;
    preferredTechnologies?: string;
    learningPreferences?: string;
    model?: string;
  },
) {
  await assertAiConsentGranted(userId);
  const model = resolveModel(input.model);
  const cacheKey = makeCacheKey(userId, 'generate-roadmap', model, input);
  const cached = getCached<{ draft: GeneratedRoadmap }>(cacheKey);
  if (cached) {
    // Quota policy: cached identical responses from the same user's 10-minute cache
    // do not decrement quota because no outbound LLM call is executed, but return
    // the exact same { draft, cached, quota } response contract.
    const quota = await getCurrentAiQuota(userId);
    return { draft: cached.draft, cached: true, quota };
  }

  const existingInFlight = inFlightAiRequests.get(cacheKey) as
    | Promise<{ draft: GeneratedRoadmap; cached: boolean; quota: AiQuotaSnapshot }>
    | undefined;
  if (existingInFlight) {
    const res = await existingInFlight;
    const quota = await getCurrentAiQuota(userId);
    return { draft: structuredClone(res.draft), cached: true, quota };
  }

  const task = (async () => {
    const systemInstruction = `You are Zuno AI, an expert curriculum architect.
Return ONLY valid JSON matching this exact structure:
{
  "title": "string (concise roadmap title)",
  "description": "string (clear overview)",
  "category": "string (e.g. Machine Learning, Web Development, Systems Engineering)",
  "difficulty": "BEGINNER" | "INTERMEDIATE" | "ADVANCED" | "EXPERT",
  "targetDurationDays": number,
  "dailyStudyMinutes": number,
  "sections": [
    {
      "title": "string",
      "phaseLabel": "string (e.g. Phase 1: Foundations)",
      "description": "string",
      "topics": [
        {
          "title": "string",
          "description": "string",
          "difficulty": "BEGINNER" | "INTERMEDIATE" | "ADVANCED" | "EXPERT",
          "priority": "LOW" | "MEDIUM" | "HIGH" | "CRITICAL",
          "estimatedMinutes": number (between 15 and 600),
          "prerequisites": ["string"],
          "learningObjectives": ["string"],
          "subtopics": ["string"],
          "recommendedResources": [
            {
              "title": "string",
              "type": "DOCUMENTATION" | "YOUTUBE" | "COURSE" | "ARTICLE" | "GITHUB" | "BOOK" | "OTHER",
              "url": null,
              "description": "string",
              "verified": false
            }
          ]
        }
      ]
    }
  ]
}
CRITICAL RULE: Do NOT fabricate URLs. Set "url" to null unless it is a universally known canonical official homepage (e.g. https://react.dev or https://docs.python.org) and ALWAYS set "verified": false.`;

    const userPrompt = `Design a comprehensive, practical learning roadmap for this request:
Prompt: ${input.prompt}
Subject: ${input.subject || 'Infer from prompt'}
Current Skill Level: ${input.currentLevel || 'BEGINNER'}
Learning Goal: ${input.learningGoal || 'Master the subject thoroughly'}
Daily Study Time (minutes): ${input.dailyStudyMinutes || 90}
Target Duration (days): ${input.targetDurationDays || 60}
Preferred Technologies: ${input.preferredTechnologies || 'Standard modern stack'}
Learning Preferences: ${input.learningPreferences || 'Balanced theory and projects'}

Include 3 to 6 well-structured learning phases (sections), each with 3 to 6 concrete topics, subtopics, prerequisites, and clear learning objectives.`;

    const { result: rawDraft, quota } = await withAiQuota(userId, () =>
      callGeminiStructured(generatedRoadmapSchema, {
        systemInstruction,
        userPrompt,
        temperature: 0.45,
        model,
        userId,
        feature: 'generate_roadmap',
      }),
    );

    const draft: GeneratedRoadmap = {
      ...rawDraft,
      sections: rawDraft.sections.map((section) => ({
        ...section,
        topics: section.topics.map((topic) => ({
          ...topic,
          recommendedResources: (topic.recommendedResources ?? []).map((resource) => ({
            ...resource,
            verified: false,
          })),
        })),
      })),
    };

    setCached(cacheKey, { draft });
    return { draft, cached: false, quota };
  })();

  inFlightAiRequests.set(cacheKey, task);
  try {
    return await task;
  } finally {
    inFlightAiRequests.delete(cacheKey);
  }
}

export async function saveGeneratedRoadmap(userId: string, draft: GeneratedRoadmap) {
  const resourceCount = draft.sections.reduce((sum, section) => sum + section.topics.reduce((n, topic) => n + (topic.recommendedResources?.length ?? 0), 0), 0);
  const { settings } = await getPlatformSettings();
  if (resourceCount > 0 && !settings.allowResourceSubmissions) throw new AppError('Resource submissions are disabled. Remove recommended resources before saving.', 403, 'RESOURCE_SUBMISSIONS_DISABLED');
  return prisma.$transaction(
    async (tx) => {
      await lockUserQuotaRow(tx, userId);
      const user = await (tx.user ?? prisma.user).findUnique({
        where: { id: userId },
        select: { role: true, username: true },
      });
      const unlimited = hasUnlimitedUserQuotas(user);
      await assertRoadmapLimitNotReached(userId, tx, unlimited);

      const existingResourceCount = await tx.resource.count({ where: { userId } });
      let remainingResourceSlots = unlimited
        ? Number.MAX_SAFE_INTEGER
        : Math.max(0, env.maxResourcesPerUser - existingResourceCount);

      if (resourceCount > remainingResourceSlots) throw new AppError(`This draft contains ${resourceCount} recommended resources, but only ${remainingResourceSlots} resource slots are available. Remove resources or free capacity before saving.`, 400, 'RESOURCE_LIMIT_REACHED');

      const roadmap = await tx.roadmap.create({
        data: {
          userId,
          title: draft.title,
          description: draft.description,
          category: draft.category,
          difficulty: draft.difficulty,
          targetDurationDays: draft.targetDurationDays,
          dailyStudyMinutes: draft.dailyStudyMinutes,
          visibility: 'PRIVATE',
          status: 'ACTIVE',
        },
      });

      for (let sIdx = 0; sIdx < draft.sections.length; sIdx++) {
        const sec = draft.sections[sIdx];
        const createdSection = await tx.section.create({
          data: {
            roadmapId: roadmap.id,
            title: sec.title,
            phaseLabel: sec.phaseLabel ?? `Phase ${sIdx + 1}`,
            description: sec.description ?? '',
            orderIndex: sIdx,
          },
        });

        for (let tIdx = 0; tIdx < sec.topics.length; tIdx++) {
          const top = sec.topics[tIdx];
          const createdTopic = await tx.topic.create({
            data: {
              sectionId: createdSection.id,
              roadmapId: roadmap.id,
              userId,
              title: top.title,
              description: top.description ?? '',
              learningObjectives: top.learningObjectives ?? [],
              subtopics: (top.subtopics ?? []).map((st, idx) => ({
                id: `st-${sIdx}-${tIdx}-${idx}-${crypto.randomBytes(3).toString('hex')}`,
                title: st,
                completed: false,
              })),
              prerequisites: top.prerequisites ?? [],
              difficulty: top.difficulty,
              priority: top.priority,
              estimatedMinutes: top.estimatedMinutes,
              status: 'NOT_STARTED',
              orderIndex: tIdx,
            },
          });

          for (const res of top.recommendedResources ?? []) {
            if (remainingResourceSlots <= 0) break;
            remainingResourceSlots -= 1;
            await tx.resource.create({
              data: {
                userId,
                roadmapId: roadmap.id,
                topicId: createdTopic.id,
                title: res.title,
                url: res.url || null,
                description: res.description ?? '',
                type: res.type,
                verified: false,
              },
            });
          }
        }
      }

      return roadmap;
    },
    {
      timeout: 60000,
      maxWait: 15000,
      // lockUserQuotaRow serializes this user's quota-sensitive saves. ReadCommitted
      // then gives each post-lock quota count a fresh snapshot instead of raising
      // a serialization failure when a concurrent save was waiting on that row.
      isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted,
    },
  );
}

export async function improveRoadmapWithAi(
  userId: string,
  input: { roadmapId: string; instruction: string; preset: string; model?: string },
) {
  await assertAiConsentGranted(userId);
  const model = resolveModel(input.model);
  const roadmap = await prisma.roadmap.findUnique({
    where: { id: input.roadmapId },
    include: {
      sections: {
        orderBy: { orderIndex: 'asc' },
        include: {
          topics: { orderBy: { orderIndex: 'asc' } },
        },
      },
    },
  });

  if (!roadmap) throw new NotFoundError('Roadmap not found');
  if (roadmap.userId !== userId) throw new ForbiddenError('Access denied');

  const compactRoadmap = {
    title: roadmap.title,
    description: roadmap.description,
    category: roadmap.category,
    difficulty: roadmap.difficulty,
    targetDurationDays: roadmap.targetDurationDays ?? 60,
    dailyStudyMinutes: roadmap.dailyStudyMinutes ?? 90,
    sections: roadmap.sections.map((s) => ({
      title: s.title,
      phaseLabel: s.phaseLabel || 'Phase',
      description: s.description,
      topics: s.topics.map((t) => ({
        title: t.title,
        description: t.description,
        difficulty: t.difficulty,
        priority: t.priority,
        estimatedMinutes: t.estimatedMinutes,
        prerequisites: t.prerequisites,
        learningObjectives: t.learningObjectives,
        subtopics: Array.isArray(t.subtopics)
          ? (t.subtopics as Array<{ title?: string } | string>).map((st) =>
              typeof st === 'string' ? st : st.title || '',
            )
          : [],
      })),
    })),
  };

  const systemInstruction = `You are Zuno AI, a learning roadmap optimizer.
Given an existing roadmap JSON and an improvement goal, return ONLY valid JSON matching this exact schema (no markdown fences, no commentary):
{
  "summary": "string (high-level summary of improvements)",
  "rationale": ["string (bullet points explaining changes)"],
  "proposedRoadmap": {
    "title": "string (2-140 chars)",
    "description": "string",
    "category": "string (1-60 chars)",
    "difficulty": "BEGINNER" | "INTERMEDIATE" | "ADVANCED" | "EXPERT",
    "targetDurationDays": integer (1 to 1825),
    "dailyStudyMinutes": integer (15 to 720),
    "sections": [
      {
        "title": "string (1-140 chars)",
        "phaseLabel": "string",
        "description": "string",
        "topics": [
          {
            "title": "string (1-180 chars)",
            "description": "string",
            "difficulty": "BEGINNER" | "INTERMEDIATE" | "ADVANCED" | "EXPERT",
            "priority": "LOW" | "MEDIUM" | "HIGH" | "CRITICAL",
            "estimatedMinutes": integer (10 to 2400),
            "prerequisites": ["string"],
            "learningObjectives": ["string"],
            "subtopics": ["string"],
            "recommendedResources": []
          }
        ]
      }
    ]
  }
}
Never fabricate URLs; set recommendedResources to [] unless exact official URLs were provided.`;

  const userPrompt = `Improvement Preset: ${input.preset}
User Instruction: ${input.instruction}

Current Roadmap JSON:
${JSON.stringify(compactRoadmap)}`;

  const { result: rawProposal, quota } = await withAiQuota(userId, () =>
    callGeminiStructured(improvedRoadmapResponseSchema, {
      systemInstruction,
      userPrompt,
      temperature: 0.4,
      model,
      userId,
      feature: 'improve_roadmap',
    }),
  );

  const proposal = {
    ...rawProposal,
    proposedRoadmap: {
      ...rawProposal.proposedRoadmap,
      sections: rawProposal.proposedRoadmap.sections.map((section) => ({
        ...section,
        topics: section.topics.map((topic) => ({
          ...topic,
          recommendedResources: (topic.recommendedResources ?? []).map((resource) => ({
            ...resource,
            verified: false,
          })),
        })),
      })),
    },
  };

  return { proposal, quota };
}

export async function analyzeProgressWithAi(
  userId: string,
  input: { roadmapId?: string; days: number; model?: string },
) {
  await assertAiConsentGranted(userId);
  const model = resolveModel(input.model);
  const [overview, activity, roadmaps] = await Promise.all([
    getAnalyticsOverview(userId),
    getAnalyticsActivity(userId, input.days <= 7 ? '7d' : input.days <= 30 ? '30d' : '90d'),
    getAnalyticsRoadmaps(userId),
  ]);

  const filteredRoadmaps = input.roadmapId
    ? roadmaps.filter((r) => r.id === input.roadmapId)
    : roadmaps;
  if (input.roadmapId && filteredRoadmaps.length === 0) {
    throw new NotFoundError('Roadmap not found');
  }

  const realStatsPayload = {
    overview: {
      totalRoadmaps: overview.totalRoadmaps,
      activeRoadmaps: overview.activeRoadmaps,
      completedTopics: overview.completedTopics,
      inProgressTopics: overview.inProgressTopics,
      notStartedTopics: overview.notStartedTopics,
      onHoldTopics: overview.onHoldTopics,
      overallPercentage: overview.overallPercentage,
      totalLearningHours: overview.totalLearningHours,
      totalSessions: overview.totalSessions,
      currentStreakDays: overview.currentStreakDays,
      longestStreakDays: overview.longestStreakDays,
      quizAveragePercentage: overview.quizAveragePercentage,
    },
    windowDays: activity.totalDays,
    activeDaysInWindow: activity.activeDays,
    consistencyPercentage: activity.consistencyPercentage,
    roadmaps: filteredRoadmaps.map((r) => ({
      title: r.title,
      category: r.category,
      status: r.status,
      lastActivityAt: r.lastActivityAt,
      progressPercentage: r.progress.percentage,
      completedTopics: r.progress.completedTopics,
      totalTopics: r.progress.totalTopics,
    })),
  };

  const systemInstruction = `You are Zuno AI, an analytical learning coach.
Analyze ONLY the real user metrics provided below. NEVER invent statistics, sessions, or topics that are not in the data.
Return ONLY valid JSON:
{
  "headline": "string",
  "consistencyScore": number (0-100),
  "summary": "string",
  "strengths": ["string"],
  "delayedOrWeakAreas": ["string"],
  "inactiveRoadmaps": ["string"],
  "recommendations": [{ "title": "string", "action": "string", "priority": "LOW" | "MEDIUM" | "HIGH" | "CRITICAL" }],
  "weeklySummary": "string"
}`;

  const { result: analysis, quota } = await withAiQuota(userId, () =>
    callGeminiStructured(progressAnalysisResponseSchema, {
      systemInstruction,
      userPrompt: `Real user learning telemetry:\n${JSON.stringify(realStatsPayload, null, 2)}`,
      temperature: 0.3,
      model,
      userId,
      feature: 'analyze_progress',
    }),
  );

  return {
    analysis,
    snapshot: realStatsPayload,
    quota,
  };
}

export async function createAiStudyPlan(
  userId: string,
  input: {
    roadmapId?: string;
    days: number;
    dailyStudyMinutes: number;
    startDate?: string;
    focusNotes?: string;
    model?: string;
  },
) {
  await assertAiConsentGranted(userId);
  const model = resolveModel(input.model);
  const topics = await prisma.topic.findMany({
    where: {
      userId,
      ...(input.roadmapId ? { roadmapId: input.roadmapId } : {}),
      status: { in: ['IN_PROGRESS', 'NOT_STARTED', 'ON_HOLD'] },
    },
    orderBy: [{ status: 'asc' }, { orderIndex: 'asc' }],
    take: 40,
    select: {
      id: true,
      title: true,
      status: true,
      difficulty: true,
      priority: true,
      estimatedMinutes: true,
      actualMinutes: true,
      prerequisites: true,
      roadmap: { select: { title: true, targetCompletionDate: true } },
    },
  });

  if (topics.length === 0) {
    throw new AppError(
      'You have no pending or in-progress topics to schedule. Create or add topics to a roadmap first.',
      400,
      'NO_PENDING_TOPICS',
    );
  }

  const systemInstruction = `You are Zuno AI, a precision study planner.
Given pending topics with IDs, durations, difficulties, and prerequisites, build a realistic ${input.days}-day study schedule respecting the user's ${input.dailyStudyMinutes} minutes/day budget.
Return ONLY valid JSON:
{
  "title": "string",
  "strategySummary": "string",
  "items": [
    {
      "dayOffset": integer (0 to ${input.days - 1}),
      "topicId": "uuid string from the input topics or null",
      "topicTitle": "string",
      "plannedMinutes": integer (15 to 480),
      "focusNotes": "string"
    }
  ]
}`;

  const { result: draft, quota } = await withAiQuota(userId, async () => {
    const generated = await callGeminiStructured(generatedStudyPlanSchema, {
      systemInstruction,
      userPrompt: `Focus notes: ${input.focusNotes || 'Balanced steady progress'}
  Pending Topics:
  ${JSON.stringify(topics)}`,
      temperature: 0.35,
      model,
      userId,
      feature: 'create_study_plan',
    });
    const authorizedTopics = new Set(topics.map((topic) => topic.id));
    const dailyTotals = new Map<number, number>();
    for (const item of generated.items) {
      if (item.dayOffset >= input.days || (item.topicId && !authorizedTopics.has(item.topicId))) {
        throw new AppError('AI generated an invalid schedule. Please regenerate it.', 502, 'INVALID_AI_SCHEDULE');
      }
      const total = (dailyTotals.get(item.dayOffset) ?? 0) + item.plannedMinutes;
      if (total > input.dailyStudyMinutes) throw new AppError('AI generated a schedule exceeding your daily limit. Please regenerate it.', 502, 'INVALID_AI_SCHEDULE');
      dailyTotals.set(item.dayOffset, total);
    }
    return generated;
  });

  return {
    draft,
    startDate: input.startDate || new Date().toISOString(),
    quota,
  };
}

export async function generateQuizWithAi(
  userId: string,
  input: {
    roadmapId?: string;
    topicId?: string;
    topicTitle?: string;
    difficulty: 'BEGINNER' | 'INTERMEDIATE' | 'ADVANCED' | 'EXPERT';
    questionCount: number;
    model?: string;
  },
) {
  await assertAiConsentGranted(userId);
  const model = resolveModel(input.model);
  let topicContext = input.topicTitle || '';
  let resolvedRoadmapId = input.roadmapId ?? null;
  const resolvedTopicId = input.topicId ?? null;

  if (input.topicId) {
    const topic = await prisma.topic.findUnique({
      where: { id: input.topicId },
      select: {
        id: true,
        userId: true,
        roadmapId: true,
        title: true,
        description: true,
        learningObjectives: true,
      },
    });
    if (!topic) throw new NotFoundError('Topic not found');
    if (topic.userId !== userId) throw new ForbiddenError('Access denied');
    resolvedRoadmapId = topic.roadmapId;
    topicContext = `${topic.title}\nDescription: ${topic.description}\nObjectives: ${JSON.stringify(topic.learningObjectives)}`;
  } else if (input.roadmapId) {
    const rm = await prisma.roadmap.findUnique({
      where: { id: input.roadmapId },
      include: { topics: { select: { title: true }, take: 20 } },
    });
    if (!rm) throw new NotFoundError('Roadmap not found');
    if (rm.userId !== userId) throw new ForbiddenError('Access denied');
    topicContext = `${rm.title} — Topics: ${rm.topics.map((t) => t.title).join(', ')}`;
  }

  if (!topicContext.trim()) {
    throw new AppError('Provide a topic, roadmap, or topic title for the quiz', 400);
  }

  const systemInstruction = `You are Zuno AI, a rigorous technical assessor.
Generate a ${input.questionCount}-question quiz at ${input.difficulty} difficulty mixing MULTIPLE_CHOICE, TRUE_FALSE, and SHORT_ANSWER questions.
Return ONLY valid JSON:
{
  "title": "string",
  "questions": [
    {
      "questionType": "MULTIPLE_CHOICE" | "TRUE_FALSE" | "SHORT_ANSWER",
      "prompt": "string",
      "options": ["string"] (4 options for MULTIPLE_CHOICE, ["True", "False"] for TRUE_FALSE, [] for SHORT_ANSWER),
      "correctAnswer": "string (must exactly match one option for MULTIPLE_CHOICE/TRUE_FALSE, or concise expected answer for SHORT_ANSWER)",
      "explanation": "string",
      "conceptTag": "string"
    }
  ]
}`;

  const quizSchema = generatedQuizSchema.refine(
    (quiz) => quiz.questions.length === input.questionCount,
    { message: `Expected ${input.questionCount} quiz questions.`, path: ['questions'] },
  );
  const { result: generated, quota } = await withAiQuota(userId, () =>
    callGeminiStructured(quizSchema, {
      systemInstruction,
      userPrompt: `Create a quiz covering:\n${topicContext}`,
      temperature: 0.4,
      model,
      userId,
      feature: 'generate_quiz',
    }),
  );

  const savedQuiz = await prisma.quiz.create({
    data: {
      userId,
      roadmapId: resolvedRoadmapId,
      topicId: resolvedTopicId,
      title: generated.title,
      difficulty: input.difficulty,
      questions: {
        create: generated.questions.map((q, idx) => ({
          questionType: q.questionType,
          prompt: q.prompt,
          options: q.options,
          correctAnswer: q.correctAnswer,
          explanation: q.explanation,
          conceptTag: q.conceptTag,
          orderIndex: idx,
        })),
      },
    },
    include: {
      questions: {
        orderBy: { orderIndex: 'asc' },
        select: { id: true, prompt: true, options: true, questionType: true, conceptTag: true, orderIndex: true },
      },
      attempts: { orderBy: { completedAt: 'desc' }, take: 5, omit: { answers: true } },
    },
  });

  return { quiz: savedQuiz, quota };
}

export async function listUserQuizzes(userId: string) {
  return prisma.quiz.findMany({
    where: { userId },
    orderBy: { createdAt: 'desc' },
    include: {
      roadmap: { select: { id: true, title: true } },
      topic: { select: { id: true, title: true } },
      questions: {
        orderBy: { orderIndex: 'asc' },
        select: { id: true, prompt: true, options: true, questionType: true, conceptTag: true, orderIndex: true },
      },
      attempts: { orderBy: { completedAt: 'desc' }, take: 5, omit: { answers: true } },
    },
  });
}

export async function submitQuizAttempt(
  quizId: string,
  userId: string,
  answers: Array<{ questionId: string; answer: string }>,
) {
  const quiz = await prisma.quiz.findUnique({
    where: { id: quizId },
    include: { questions: { orderBy: { orderIndex: 'asc' } } },
  });

  if (!quiz) throw new NotFoundError('Quiz not found');
  if (quiz.userId !== userId) throw new ForbiddenError('Access denied');

  const answerMap = new Map(answers.map((a) => [a.questionId, a.answer.trim()]));
  let score = 0;
  const weakAreaSet = new Set<string>();

  const evaluated = quiz.questions.map((q) => {
    const userAnswer = answerMap.get(q.id) ?? '';
    const normalize = (value: string) => value.normalize('NFKC').trim().replace(/\s+/g, ' ').toLowerCase();
    const actual = normalize(userAnswer);
    const isCorrect = actual.length > 0 && actual === normalize(q.correctAnswer);

    if (isCorrect) {
      score += 1;
    } else {
      weakAreaSet.add(q.conceptTag || 'Core Concept');
    }

    return {
      questionId: q.id,
      prompt: q.prompt,
      userAnswer,
      correctAnswer: q.correctAnswer,
      isCorrect,
      explanation: q.explanation,
      conceptTag: q.conceptTag,
    };
  });

  const totalQuestions = quiz.questions.length;
  const percentage = totalQuestions === 0 ? 0 : Math.round((score / totalQuestions) * 100);
  const weakAreas = Array.from(weakAreaSet);

  const attempt = await prisma.quizAttempt.create({
    data: {
      quizId,
      userId,
      score,
      totalQuestions,
      percentage,
      answers: evaluated,
      weakAreas,
    },
  });

  return {
    attempt,
    evaluated,
    weakAreas,
  };
}

export async function chatWithAi(
  userId: string,
  input: {
    conversationId?: string;
    roadmapId?: string | null;
    message: string;
    model?: string;
  },
) {
  await assertAiConsentGranted(userId);
  const model = resolveModel(input.model);
  let conversation = input.conversationId
    ? await prisma.chatConversation.findUnique({
        where: { id: input.conversationId },
        include: {
          messages: { orderBy: [{ createdAt: 'desc' }, { id: 'desc' }], take: 20 },
        },
      })
    : null;

  if (conversation && conversation.userId !== userId) {
    throw new ForbiddenError('Access denied to conversation');
  }

  const targetRoadmapId = input.roadmapId ?? conversation?.roadmapId ?? null;
  let roadmapContext: string;

  if (targetRoadmapId) {
    const rm = await prisma.roadmap.findUnique({
      where: { id: targetRoadmapId },
      include: {
        sections: {
          orderBy: { orderIndex: 'asc' },
          include: {
            topics: {
              orderBy: { orderIndex: 'asc' },
              select: { title: true, status: true, difficulty: true },
            },
          },
        },
      },
    });
    if (!rm) {
      throw new NotFoundError('Referenced roadmap not found');
    }
    if (rm.userId !== userId) {
      throw new ForbiddenError('Access denied to referenced roadmap');
    }
    const topics = rm.sections.flatMap((s) => s.topics);
    const prog = calculateRoadmapProgress(
      topics.map((t) => ({ status: t.status, estimatedMinutes: 0, actualMinutes: 0 })),
    );
    roadmapContext = `Active Roadmap: "${rm.title}" (${rm.category}, ${prog.percentage}% complete: ${prog.completedTopics}/${prog.totalTopics} topics completed).
Sections & Topics:
${rm.sections
  .map((s) => `- ${s.title}: ${s.topics.map((t) => `${t.title} [${t.status}]`).join(', ')}`)
  .join('\n')}`;
  } else {
    const overview = await getAnalyticsOverview(userId);
    roadmapContext = `User Learning Snapshot: ${overview.totalRoadmaps} roadmaps, ${overview.completedTopics}/${overview.totalTopics} topics completed (${overview.overallPercentage}%), ${overview.totalLearningHours}h studied, ${overview.currentStreakDays}-day streak.`;
  }

  const [prefs, recentAttempts] = await Promise.all([
    prisma.userPreferences.findUnique({
      where: { userId },
      select: {
        dailyGoalMinutes: true,
        preferredDifficulty: true,
        learningStyle: true,
      },
    }),
    prisma.quizAttempt.findMany({
      where: { userId },
      orderBy: { completedAt: 'desc' },
      take: 3,
      select: { weakAreas: true },
    }),
  ]);

  const recentWeakAreas = Array.from(
    new Set(
      recentAttempts.flatMap((a) => (Array.isArray(a.weakAreas) ? (a.weakAreas as string[]) : [])),
    ),
  ).slice(0, 6);

  const learnerProfileContext = [
    prefs
      ? `Learner Profile: preferred difficulty ${prefs.preferredDifficulty}, daily goal ${prefs.dailyGoalMinutes} mins/day, learning style "${prefs.learningStyle}".`
      : null,
    recentWeakAreas.length > 0 ? `Recent Quiz Weak Areas: ${recentWeakAreas.join(', ')}.` : null,
  ]
    .filter(Boolean)
    .join('\n');

  const historyText = conversation?.messages
    .slice()
    .reverse()
    .map((m) => `${m.role}: ${m.content}`)
    .join('\n\n');

  const systemInstruction = `You are Zuno AI, an intelligent, concise, supportive learning mentor inside the ROADCODE platform.
Help the learner understand concepts, decide what to study next, debug misconceptions, and stay consistent.
Response guidelines:
- Tailor explanations to the learner's profile, active roadmap, and recent weak areas when relevant.
- Structure longer answers with clear markdown headings, bullet points, and runnable/concrete examples in fenced code blocks.
- End conceptual or planning answers with a brief, actionable **Next Step** aligned with their current progress.
- Never fabricate study metrics, quiz scores, or URLs.

Context:
${roadmapContext}${learnerProfileContext ? `\n${learnerProfileContext}` : ''}`;

  const userPrompt = historyText
    ? `Conversation so far:\n${historyText}\n\nUSER: ${input.message}`
    : input.message;

  const { result: reply, quota } = await withAiQuota(userId, () =>
    callGemini({
      systemInstruction,
      userPrompt,
      expectJson: false,
      temperature: 0.5,
      model,
      userId,
      feature: 'ai_learning_mentor',
    }),
  );

  if (!conversation) {
    conversation = await prisma.chatConversation.create({
      data: {
        userId,
        roadmapId: targetRoadmapId,
        title: input.message.slice(0, 70),
      },
      include: { messages: true },
    });
  }

  const [userMsg, assistantMsg] = await prisma.$transaction([
    prisma.chatMessage.create({
      data: {
        conversationId: conversation.id,
        role: 'USER',
        content: input.message,
      },
    }),
    prisma.chatMessage.create({
      data: {
        conversationId: conversation.id,
        role: 'ASSISTANT',
        content: reply,
      },
    }),
    prisma.chatConversation.update({
      where: { id: conversation.id },
      data: { updatedAt: new Date() },
    }),
  ]);

  await pruneOldConversations(userId);

  return {
    conversationId: conversation.id,
    userMessage: userMsg,
    assistantMessage: assistantMsg,
    quota,
  };
}

const MAX_CONVERSATIONS_PER_USER = 5;

async function pruneOldConversations(userId: string): Promise<void> {
  const stale = await prisma.chatConversation.findMany({
    where: { userId },
    orderBy: [{ updatedAt: 'desc' }, { createdAt: 'desc' }],
    skip: MAX_CONVERSATIONS_PER_USER,
    select: { id: true },
  });

  if (stale.length === 0) return;

  await prisma.chatConversation.deleteMany({
    where: {
      userId,
      id: { in: stale.map((c) => c.id) },
    },
  });
}

export async function listConversations(userId: string) {
  await pruneOldConversations(userId);
  return prisma.chatConversation.findMany({
    where: { userId },
    orderBy: { updatedAt: 'desc' },
    include: {
      roadmap: { select: { id: true, title: true } },
      messages: { orderBy: { createdAt: 'desc' }, take: 1 },
    },
  });
}

export async function getConversation(conversationId: string, userId: string) {
  const conv = await prisma.chatConversation.findUnique({
    where: { id: conversationId },
    include: {
      roadmap: { select: { id: true, title: true } },
      messages: { orderBy: { createdAt: 'asc' } },
    },
  });
  if (!conv) throw new NotFoundError('Conversation not found');
  if (conv.userId !== userId) throw new ForbiddenError('Access denied');
  return conv;
}

export async function deleteConversation(conversationId: string, userId: string) {
  const conv = await prisma.chatConversation.findUnique({
    where: { id: conversationId },
    select: { userId: true },
  });
  if (!conv) throw new NotFoundError('Conversation not found');
  if (conv.userId !== userId) throw new ForbiddenError('Access denied');
  await prisma.chatConversation.delete({ where: { id: conversationId } });
}

type FoundResourceType =
  'DOCUMENTATION' | 'YOUTUBE' | 'COURSE' | 'ARTICLE' | 'GITHUB' | 'BOOK' | 'OTHER';

function inferResourceType(url: string, siteName?: string, title?: string): FoundResourceType {
  const target = `${url} ${siteName || ''} ${title || ''}`.toLowerCase();
  if (target.includes('youtube.com') || target.includes('youtu.be')) return 'YOUTUBE';
  if (target.includes('github.com')) return 'GITHUB';
  if (
    target.includes('coursera.org') ||
    target.includes('udemy.com') ||
    target.includes('edx.org') ||
    target.includes('freecodecamp.org') ||
    target.includes('khanacademy.org') ||
    target.includes('mit.edu')
  ) {
    return 'COURSE';
  }
  if (
    target.includes('docs.') ||
    target.includes('/docs') ||
    target.includes('developer.mozilla.org') ||
    target.includes('documentation') ||
    target.includes('reference') ||
    target.includes('manual')
  ) {
    return 'DOCUMENTATION';
  }
  if (target.includes('book') || target.includes('oreilly.com') || target.includes('goodreads')) {
    return 'BOOK';
  }
  return 'ARTICLE';
}

interface TinyFishSearchResult {
  position?: number;
  site_name?: string;
  title?: string;
  snippet?: string;
  url?: string;
}

async function searchTinyFishResources(
  query: string,
  preferredTypes?: string[],
): Promise<z.infer<typeof foundResourcesResponseSchema> | null> {
  if (!env.tinyfishApiKey) return null;

  const params = new URLSearchParams({
    query: `${query} tutorial documentation`,
    purpose: `Find high-quality learning resources (${preferredTypes?.join(', ') || 'documentation, tutorials, courses, GitHub repos'}) for a student studying ${query}`,
  });

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 10_000);

  try {
    const response = await fetch(`https://api.search.tinyfish.ai?${params.toString()}`, {
      method: 'GET',
      headers: {
        'X-API-Key': env.tinyfishApiKey,
        Accept: 'application/json',
      },
      signal: controller.signal,
    });

    if (!response.ok) {
      logger.warn({ status: response.status }, 'TinyFish Search API returned non-OK status');
      return null;
    }

    const data = (await response.json()) as { results?: TinyFishSearchResult[] };
    const rawResults = (data.results || []).filter(
      (r) => typeof r.title === 'string' && r.title.trim().length > 0,
    );
    if (rawResults.length === 0) return null;

    const resources = rawResults.slice(0, 8).map((r) => {
      const trimmedUrl = typeof r.url === 'string' ? r.url.trim() : '';
      const url =
        trimmedUrl.length > 0 && trimmedUrl.length <= 1000 && isSafeResourceUrl(trimmedUrl, false)
          ? trimmedUrl
          : null;
      const rawTitle = r.title!.trim();
      const title = rawTitle.length > 200 ? `${rawTitle.slice(0, 197).trimEnd()}...` : rawTitle;
      const type = inferResourceType(url ?? '', r.site_name, title);
      const rawDesc =
        r.snippet || `Search result from ${r.site_name || url || 'TinyFish web search'}`;
      const verificationStatus = url ? ('SEARCH_RETRIEVED' as const) : ('UNVERIFIED' as const);
      return {
        title,
        type,
        url,
        searchHint: (r.site_name ? `${r.site_name} — ${query}` : query).slice(0, 160),
        description: rawDesc.slice(0, 1800),
        whyUseful: (url
          ? `Search result from ${r.site_name || 'TinyFish web search'} matching "${query}". Link has not been independently verified.`
          : `Search result from ${r.site_name || 'TinyFish web search'} matching "${query}". URL was missing or rejected; use the search hint instead.`
        ).slice(0, 1000),
        verified: false,
        provider: 'tinyfish' as const,
        verificationStatus,
      };
    });

    const hasSearchRetrievedUrl = resources.some((r) => r.verificationStatus === 'SEARCH_RETRIEVED');
    return {
      topic: query,
      provider: 'tinyfish',
      verificationNotice: hasSearchRetrievedUrl
        ? 'Links retrieved via TinyFish Search API. Search-retrieved links are not independently verified—review before relying on them.'
        : 'TinyFish returned results, but no links passed URL validation. Use the search hints instead.',
      resources,
    };
  } catch (err) {
    logger.warn({ err }, 'TinyFish Search API request failed; falling back to Gemini');
    return null;
  } finally {
    clearTimeout(timer);
  }
}

export async function findResourcesWithAi(
  userId: string,
  input: { query: string; preferredTypes?: string[]; model?: string },
) {
  await assertAiConsentGranted(userId);
  const model = resolveModel(input.model);
  const cacheKey = makeCacheKey(userId, 'find-resources', model, input);
  const cached = getCached<z.infer<typeof foundResourcesResponseSchema>>(cacheKey);
  if (cached) {
    const [quota, tinyfishQuota] = await Promise.all([
      getCurrentAiQuota(userId),
      getCurrentTinyfishQuota(userId),
    ]);
    return {
      result: cached,
      cached: true,
      quota,
      tinyfishRemaining: tinyfishQuota.remaining,
    };
  }

  const existingInFlight = inFlightAiRequests.get(cacheKey) as
    | Promise<{
        result: z.infer<typeof foundResourcesResponseSchema>;
        cached: boolean;
        quota: AiQuotaSnapshot;
        tinyfishRemaining: number | null;
      }>
    | undefined;
  if (existingInFlight) {
    const res = await existingInFlight;
    const [quota, tinyfishQuota] = await Promise.all([
      getCurrentAiQuota(userId),
      getCurrentTinyfishQuota(userId),
    ]);
    return {
      result: structuredClone(res.result),
      cached: true,
      quota,
      tinyfishRemaining: tinyfishQuota.remaining,
    };
  }

  const task = (async () => {
    let tinyfishRemaining: number | null = null;
    if (env.tinyfishApiKey) {
      const tinyfishQuota = await consumeTinyfishQuota(userId);
      tinyfishRemaining = tinyfishQuota.remaining;
      const tinyFishResult = await searchTinyFishResources(maskIndianPii(input.query).maskedText, input.preferredTypes);
      if (tinyFishResult) {
        setCached(cacheKey, tinyFishResult);
        const quota = await getCurrentAiQuota(userId);
        return {
          result: tinyFishResult,
          cached: false,
          quota,
          tinyfishRemaining,
        };
      }
      if (tinyfishQuota.window) {
        const refund = await prisma.userPreferences.updateMany({
          where: {
            userId,
            tinyfishRequestsResetAt: tinyfishQuota.window,
            tinyfishRequestsUsed: { gt: 0 },
          },
          data: { tinyfishRequestsUsed: { decrement: 1 } },
        }).catch((error) => logger.error({ error }, 'Could not refund TinyFish quota'));
        if (refund?.count) tinyfishRemaining = (await getCurrentTinyfishQuota(userId)).remaining;
      }
    }

    const systemInstruction = `You are Zuno AI, a learning resource curator.
CRITICAL INTEGRITY RULE: Do NOT fabricate or guess deep URLs. If you do not have 100% certainty of a canonical top-level URL, set "url": null and provide a clear "searchHint" the learner can search for. ALWAYS set "verified": false on every item because live link verification is not enabled.
Return ONLY valid JSON:
{
  "topic": "string",
  "verificationNotice": "AI suggestions are not live-verified; verify URLs or use the search hints before saving.",
  "resources": [
    {
      "title": "string",
      "type": "DOCUMENTATION" | "YOUTUBE" | "COURSE" | "ARTICLE" | "GITHUB" | "BOOK" | "OTHER",
      "url": null,
      "searchHint": "string (exact search query or official docs name)",
      "description": "string",
      "whyUseful": "string",
      "verified": false
    }
  ]
}`;

    const { result, quota } = await withAiQuota(userId, () =>
      callGeminiStructured(foundResourcesResponseSchema, {
        systemInstruction,
        userPrompt: `Recommend 5 to 8 high-quality learning resources for: "${input.query}".
  Preferred resource types: ${input.preferredTypes?.join(', ') || 'DOCUMENTATION, YOUTUBE, COURSE, GITHUB, BOOK'}`,
        temperature: 0.35,
        model,
        userId,
        feature: 'find_resources',
      }),
    );

    const sanitizedResult: z.infer<typeof foundResourcesResponseSchema> = {
      topic: result.topic,
      provider: 'gemini',
      verificationNotice:
        'AI suggestions from Gemini are not search-retrieved or independently verified. Verify URLs or use the search hints before saving.',
      resources: result.resources.map((item) => {
        const trimmedUrl = typeof item.url === 'string' ? item.url.trim() : '';
        return {
          ...item,
          url:
            trimmedUrl.length > 0 &&
            trimmedUrl.length <= 1000 &&
            isSafeResourceUrl(trimmedUrl, false)
              ? trimmedUrl
              : null,
          verified: false,
          provider: 'gemini',
          verificationStatus: 'UNVERIFIED',
        };
      }),
    };

    setCached(cacheKey, sanitizedResult);
    return { result: sanitizedResult, cached: false, quota, tinyfishRemaining };
  })();

  inFlightAiRequests.set(cacheKey, task);
  try {
    return await task;
  } finally {
    inFlightAiRequests.delete(cacheKey);
  }
}
