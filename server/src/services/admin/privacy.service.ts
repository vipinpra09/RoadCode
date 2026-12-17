import type { Prisma } from '@prisma/client';
import { prisma } from '../../db/prisma.js';
import { NotFoundError } from '../../utils/errors.js';
import { recordAdminAuditLog } from './audit.service.js';

export async function listAdminPrivacyRequests(opts: {
  page?: number;
  limit?: number;
  status?: string;
  search?: string;
}) {
  const page = Math.min(10000, Math.max(1, Math.floor(Number(opts.page) || 1)));
  const limit = Math.min(100, Math.max(1, Math.floor(Number(opts.limit) || 20)));
  const skip = (page - 1) * limit;

  const where: Prisma.GrievanceTicketWhereInput = {};
  if (opts.status && opts.status !== 'ALL') {
    where.status = opts.status;
  }
  if (opts.search?.trim()) {
    const q = opts.search.trim();
    where.OR = [
      { referenceCode: { contains: q, mode: 'insensitive' } },
      { subject: { contains: q, mode: 'insensitive' } },
      { category: { contains: q, mode: 'insensitive' } },
      { user: { username: { contains: q, mode: 'insensitive' } } },
    ];
  }

  const [total, pendingCount, resolvedCount, items, consentGrants, consentWithdrawals] =
    await Promise.all([
      prisma.grievanceTicket.count({ where }),
      prisma.grievanceTicket.count({
        where: { status: { in: ['ACKNOWLEDGED', 'IN_REVIEW'] } },
      }),
      prisma.grievanceTicket.count({
        where: { status: { in: ['RESOLVED', 'CLOSED'] } },
      }),
      prisma.grievanceTicket.findMany({
        where,
        skip,
        take: limit,
        orderBy: { createdAt: 'desc' },
        select: {
          id: true,
          referenceCode: true,
          category: true,
          subject: true,
          description: true,
          status: true,
          assignedAdminId: true,
          resolutionNotes: true,
          acknowledgedAt: true,
          resolutionDueAt: true,
          resolvedAt: true,
          createdAt: true,
          updatedAt: true,
          user: { select: { id: true, username: true } },
        },
      }),
      prisma.consentRecord.count({ where: { granted: true } }),
      prisma.consentRecord.count({ where: { granted: false } }),
    ]);

  return {
    summary: {
      pendingCount,
      resolvedCount,
      consentGrants,
      consentWithdrawals,
    },
    items,
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / limit)),
    },
  };
}

export async function updateAdminPrivacyRequest(
  ticketId: string,
  input: {
    status: 'ACKNOWLEDGED' | 'IN_REVIEW' | 'RESOLVED' | 'CLOSED';
    resolutionNotes?: string;
    assignToSelf?: boolean;
  },
  actorId: string,
  ipAddress?: string,
) {
  const existing = await prisma.grievanceTicket.findUnique({
    where: { id: ticketId },
    select: { id: true, referenceCode: true, status: true },
  });
  if (!existing) throw new NotFoundError('Privacy / grievance ticket not found');

  const isResolved = input.status === 'RESOLVED' || input.status === 'CLOSED';

  return prisma.$transaction(async (tx) => {
    const updated = await tx.grievanceTicket.update({
      where: { id: ticketId },
      data: {
        status: input.status,
        ...(input.resolutionNotes !== undefined ? { resolutionNotes: input.resolutionNotes } : {}),
        ...(input.assignToSelf ? { assignedAdminId: actorId } : {}),
        ...(isResolved ? { resolvedAt: new Date() } : { resolvedAt: null }),
      },
    });

    await recordAdminAuditLog(
      {
        actorId,
        action: 'PRIVACY_TICKET_UPDATED',
        targetType: 'GrievanceTicket',
        targetId: ticketId,
        metadata: {
          referenceCode: existing.referenceCode,
          previousStatus: existing.status,
          newStatus: input.status,
        },
        ipAddress: ipAddress ?? null,
      },
      tx,
    );

    return updated;
  });
}
