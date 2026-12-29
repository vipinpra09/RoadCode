import type { AdminDateRange } from '@roadcode/shared';
import { Prisma } from '@prisma/client';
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

  if (process.env.NODE_ENV !== 'test' && typeof prisma.$queryRaw === 'function') {
    const conditions: Prisma.Sql[] = [];
    if (start) conditions.push(Prisma.sql`"createdAt" >= ${start}`);
    if (opts.feature && opts.feature !== 'ALL') {
      conditions.push(Prisma.sql`"feature" = ${opts.feature}`);
    }
    if (opts.provider && opts.provider !== 'ALL') {
      conditions.push(Prisma.sql`"provider" = ${opts.provider}`);
    }
    if (opts.model && opts.model !== 'ALL') {
      conditions.push(Prisma.sql`"model" = ${opts.model}`);
    }
    if (opts.success === 'true') conditions.push(Prisma.sql`"success" = true`);
    if (opts.success === 'false') conditions.push(Prisma.sql`"success" = false`);

    const whereSql =
      conditions.length > 0 ? Prisma.sql`WHERE ${Prisma.join(conditions, ' AND ')}` : Prisma.empty;

    type SummaryRow = {
      totalRequests: number;
      successfulRequests: number;
      failedRequests: number;
      avgLatencyMs: number;
      measuredTokenCount: number;
      promptTokensSum: number;
      completionTokensSum: number;
    };
    type GroupRow = {
      key: string;
      total: number;
      success: number;
      failed: number;
    };

    const [summaryRows, byFeatureRows, byModelRows, pageLogs, errorLogs] = await Promise.all([
      prisma.$queryRaw<SummaryRow[]>`
        SELECT
          COUNT(*)::int AS "totalRequests",
          COUNT(*) FILTER (WHERE "success" = true)::int AS "successfulRequests",
          COUNT(*) FILTER (WHERE "success" = false)::int AS "failedRequests",
          COALESCE(ROUND(AVG("latencyMs"))::int, 0) AS "avgLatencyMs",
          COUNT(*) FILTER (WHERE "promptTokens" IS NOT NULL AND "completionTokens" IS NOT NULL)::int AS "measuredTokenCount",
          COALESCE(SUM("promptTokens") FILTER (WHERE "promptTokens" IS NOT NULL AND "completionTokens" IS NOT NULL), 0)::int AS "promptTokensSum",
          COALESCE(SUM("completionTokens") FILTER (WHERE "promptTokens" IS NOT NULL AND "completionTokens" IS NOT NULL), 0)::int AS "completionTokensSum"
        FROM "AIUsageLog"
        ${whereSql}
      `,
      prisma.$queryRaw<GroupRow[]>`
        SELECT
          "feature" AS "key",
          COUNT(*)::int AS "total",
          COUNT(*) FILTER (WHERE "success" = true)::int AS "success",
          COUNT(*) FILTER (WHERE "success" = false)::int AS "failed"
        FROM "AIUsageLog"
        ${whereSql}
        GROUP BY "feature"
        ORDER BY "total" DESC
      `,
      prisma.$queryRaw<GroupRow[]>`
        SELECT
          "model" AS "key",
          COUNT(*)::int AS "total",
          COUNT(*) FILTER (WHERE "success" = true)::int AS "success",
          COUNT(*) FILTER (WHERE "success" = false)::int AS "failed"
        FROM "AIUsageLog"
        ${whereSql}
        GROUP BY "model"
        ORDER BY "total" DESC
      `,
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

    const s = summaryRows[0];
    const totalRequests = Number(s?.totalRequests) || 0;
    const successfulRequests = Number(s?.successfulRequests) || 0;
    const failedRequests = Number(s?.failedRequests) || 0;
    const avgLatencyMs = Number(s?.avgLatencyMs) || 0;
    const measuredTokenCount = Number(s?.measuredTokenCount) || 0;
    const promptTokensSum = Number(s?.promptTokensSum) || 0;
    const completionTokensSum = Number(s?.completionTokensSum) || 0;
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
      byFeature: byFeatureRows.map((r) => ({
        feature: r.key,
        total: Number(r.total) || 0,
        success: Number(r.success) || 0,
        failed: Number(r.failed) || 0,
      })),
      byModel: byModelRows.map((r) => ({
        model: r.key,
        total: Number(r.total) || 0,
        success: Number(r.success) || 0,
        failed: Number(r.failed) || 0,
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
