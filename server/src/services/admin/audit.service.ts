import crypto from 'node:crypto';
import type { Prisma } from '@prisma/client';
import { prisma } from '../../db/prisma.js';

export interface RecordAuditInput {
  actorId?: string | null;
  action: string;
  targetType: string;
  targetId?: string | null;
  metadata?: Record<string, unknown>;
  ipAddress?: string | null;
}

/**
 * Appends an immutable administrative audit event.
 * Never throws to callers if audit logging fails on non-critical paths,
 * except when called inside an explicit transaction.
 */
export async function recordAdminAuditLog(
  input: RecordAuditInput,
  tx?: Prisma.TransactionClient,
): Promise<void> {
  const client = tx ?? prisma;
  const auditModel = (client as unknown as { adminAuditLog?: typeof prisma.adminAuditLog })
    .adminAuditLog;
  if (!auditModel || typeof auditModel.create !== 'function') {
    return;
  }

  try {
    await auditModel.create({
      data: {
        id: crypto.randomUUID(),
        actorId: input.actorId ?? null,
        action: input.action.slice(0, 80),
        targetType: input.targetType.slice(0, 60),
        targetId: input.targetId ? input.targetId.slice(0, 80) : null,
        metadata: (input.metadata ?? {}) as Prisma.InputJsonValue,
        ipAddress: input.ipAddress ? input.ipAddress.slice(0, 100) : null,
      },
    });
  } catch {
    if (tx) throw new Error('Failed to record admin audit log');
  }
}

export async function listAuditLogs(opts: {
  page?: number;
  limit?: number;
  search?: string;
  actorId?: string;
  action?: string;
  from?: string;
  to?: string;
}) {
  const page = Math.min(10000, Math.max(1, Math.floor(Number(opts.page) || 1)));
  const limit = Math.min(100, Math.max(1, Math.floor(Number(opts.limit) || 25)));
  const skip = (page - 1) * limit;

  const where: Prisma.AdminAuditLogWhereInput = {};
  if (opts.actorId) where.actorId = opts.actorId;
  if (opts.action && opts.action !== 'ALL') where.action = opts.action;

  if (opts.from || opts.to) {
    where.createdAt = {};
    if (opts.from) {
      const fromDate = new Date(opts.from);
      if (!Number.isNaN(fromDate.getTime())) where.createdAt.gte = fromDate;
    }
    if (opts.to) {
      const toDate = new Date(opts.to);
      if (!Number.isNaN(toDate.getTime())) where.createdAt.lte = toDate;
    }
  }

  if (opts.search?.trim()) {
    const q = opts.search.trim();
    where.OR = [
      { action: { contains: q, mode: 'insensitive' } },
      { targetType: { contains: q, mode: 'insensitive' } },
      { targetId: { contains: q, mode: 'insensitive' } },
      { actor: { username: { contains: q, mode: 'insensitive' } } },
    ];
  }

  const [total, items, distinctActions] = await Promise.all([
    prisma.adminAuditLog.count({ where }),
    prisma.adminAuditLog.findMany({
      where,
      skip,
      take: limit,
      orderBy: { createdAt: 'desc' },
      include: {
        actor: {
          select: { id: true, username: true, name: true, role: true },
        },
      },
    }),
    prisma.adminAuditLog.findMany({
      distinct: ['action'],
      select: { action: true },
      orderBy: { action: 'asc' },
      take: 50,
    }),
  ]);

  return {
    items,
    actions: distinctActions.map((a) => a.action),
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / limit)),
    },
  };
}
