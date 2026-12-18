import type { AdminDateRange } from '@roadcode/shared';
import type { Prisma } from '@prisma/client';
import { prisma } from '../../db/prisma.js';
import { resolveRangeStart } from './dashboard.service.js';

export async function getAdminAiMonitor(opts: {
  range?: AdminDateRange;
  feature?: string;
  provider?: string;
  model?: string;
  success?: string;
  page?: number;
  limit?: number;
}) {
  const range = opts.range ?? '30d';
  const start = resolveRangeStart(range);
  const page = Math.min(10000, Math.max(1, Math.floor(Number(opts.page) || 1)));
  const limit = Math.min(100, Math.max(1, Math.floor(Number(opts.limit) || 25)));
  const skip = (page - 1) * limit;

  const where: Prisma.AIUsageLogWhereInput = {};
  if (start) where.createdAt = { gte: start };
  if (opts.feature && opts.feature !== 'ALL') where.feature = opts.feature;
  if (opts.provider && opts.provider !== 'ALL') where.provider = opts.provider;
  if (opts.model && opts.model !== 'ALL') where.model = opts.model;
  if (opts.success === 'true') where.success = true;
  if (opts.success === 'false') where.success = false;

  const [totalRequests, successfulRequests, failedRequests, logs, pageLogs, errorLogs] =
    await Promise.all([
      prisma.aIUsageLog.count({ where }),
      prisma.aIUsageLog.count({ where: { ...where, success: true } }),
      prisma.aIUsageLog.count({ where: { ...where, success: false } }),
      prisma.aIUsageLog.findMany({
        where,
        select: {
          feature: true,
          provider: true,
          model: true,
          success: true,
          latencyMs: true,
          promptTokens: true,
          completionTokens: true,
          totalTokens: true,
        },
        take: 5000,
      }),
      prisma.aIUsageLog.findMany({
        where,
        skip,
        take: limit,
        orderBy: { createdAt: 'desc' },
        select: {
          id: true,
          feature: true,
          provider: true,
          model: true,
          success: true,
          latencyMs: true,
          promptTokens: true,
          completionTokens: true,
          totalTokens: true,
          errorCode: true,
          errorMessage: true,
          createdAt: true,
          user: { select: { id: true, username: true } },
        },
      }),
      prisma.aIUsageLog.findMany({
        where: { ...where, success: false },
        take: 20,
        orderBy: { createdAt: 'desc' },
        select: {
          id: true,
          feature: true,
          provider: true,
          model: true,
          errorCode: true,
          errorMessage: true,
          latencyMs: true,
          createdAt: true,
        },
      }),
    ]);

  let latencySum = 0;
  let promptTokensSum = 0;
  let completionTokensSum = 0;
  let measuredTokenCount = 0;

  const byFeatureMap = new Map<string, { total: number; success: number; failed: number }>();
  const byModelMap = new Map<string, { total: number; success: number; failed: number }>();

  for (const log of logs) {
    latencySum += log.latencyMs;
    if (log.promptTokens !== null && log.completionTokens !== null) {
      promptTokensSum += log.promptTokens;
      completionTokensSum += log.completionTokens;
      measuredTokenCount += 1;
    }

    const f = byFeatureMap.get(log.feature) ?? { total: 0, success: 0, failed: 0 };
    f.total += 1;
    if (log.success) f.success += 1;
    else f.failed += 1;
    byFeatureMap.set(log.feature, f);

    const m = byModelMap.get(log.model) ?? { total: 0, success: 0, failed: 0 };
    m.total += 1;
    if (log.success) m.success += 1;
    else m.failed += 1;
    byModelMap.set(log.model, m);
  }

  const avgLatencyMs = logs.length > 0 ? Math.round(latencySum / logs.length) : 0;
  const errorRatePct =
    totalRequests > 0 ? Number(((failedRequests / totalRequests) * 100).toFixed(2)) : 0;

  const estimatedCostUsd =
    measuredTokenCount > 0
      ? Number(((promptTokensSum * 0.075 + completionTokensSum * 0.3) / 1_000_000).toFixed(6))
      : null;

  return {
    range,
    summary: {
      totalRequests,
      successfulRequests,
      failedRequests,
      errorRatePct,
      avgLatencyMs,
      measuredPromptTokens: measuredTokenCount > 0 ? promptTokensSum : null,
      measuredCompletionTokens: measuredTokenCount > 0 ? completionTokensSum : null,
      measuredTotalTokens:
        measuredTokenCount > 0 ? promptTokensSum + completionTokensSum : null,
      estimatedCostUsd,
      costNote:
        measuredTokenCount > 0
          ? 'Estimated only across requests where Gemini returned usageMetadata token counts (Flash Lite reference rates).'
          : 'Cost unavailable: no provider token usage metadata recorded in this range yet.',
    },
    byFeature: Array.from(byFeatureMap.entries()).map(([feature, counts]) => ({
      feature,
      ...counts,
    })),
    byModel: Array.from(byModelMap.entries()).map(([model, counts]) => ({
      model,
      ...counts,
    })),
    recentErrors: errorLogs,
    items: pageLogs,
    pagination: {
      page,
      limit,
      total: totalRequests,
      totalPages: Math.max(1, Math.ceil(totalRequests / limit)),
    },
  };
}
