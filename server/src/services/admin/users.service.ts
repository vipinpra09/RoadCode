import type { Prisma } from '@prisma/client';
import { Prisma as PrismaRuntime } from '@prisma/client';
import { prisma } from '../../db/prisma.js';
import { AppError, ForbiddenError, NotFoundError } from '../../utils/errors.js';
import { recordAdminAuditLog } from './audit.service.js';

export async function listAdminUsers(opts: {
  page?: number;
  limit?: number;
  search?: string;
  role?: string;
  status?: string;
  from?: string;
  to?: string;
  sortBy?: string;
  sortDir?: 'asc' | 'desc';
}) {
  const page = Math.min(10000, Math.max(1, Math.floor(Number(opts.page) || 1)));
  const limit = Math.min(100, Math.max(1, Math.floor(Number(opts.limit) || 20)));
  const skip = (page - 1) * limit;

  const where: Prisma.UserWhereInput = {};
  if (opts.role === 'USER' || opts.role === 'ADMIN') where.role = opts.role;
  if (opts.status === 'ACTIVE' || opts.status === 'SUSPENDED') where.status = opts.status;

  if (opts.from || opts.to) {
    where.createdAt = {};
    if (opts.from) {
      const d = new Date(opts.from);
      if (!Number.isNaN(d.getTime())) where.createdAt.gte = d;
    }
    if (opts.to) {
      const d = new Date(opts.to);
      if (!Number.isNaN(d.getTime())) where.createdAt.lte = d;
    }
  }

  if (opts.search?.trim()) {
    const q = opts.search.trim();
    where.OR = [
      { username: { contains: q, mode: 'insensitive' } },
      { name: { contains: q, mode: 'insensitive' } },
    ];
  }

  const dir = opts.sortDir === 'asc' ? 'asc' : 'desc';
  const orderBy: Prisma.UserOrderByWithRelationInput =
    opts.sortBy === 'username'
      ? { username: dir }
      : opts.sortBy === 'lastActiveAt'
        ? { lastActiveAt: dir }
        : { createdAt: dir };

  const [total, users] = await Promise.all([
    prisma.user.count({ where }),
    prisma.user.findMany({
      where,
      skip,
      take: limit,
      orderBy,
      select: {
        id: true,
        name: true,
        username: true,
        role: true,
        status: true,
        lastActiveAt: true,
        suspendedAt: true,
        suspendedReason: true,
        createdAt: true,
        updatedAt: true,
        _count: {
          select: {
            roadmaps: true,
            topics: true,
            studySessions: true,
          },
        },
      },
    }),
  ]);

  const userIds = users.map((u) => u.id);
  const completedCountByUser = new Map<string, number>();
  if (userIds.length > 0 && typeof prisma.topic.groupBy === 'function') {
    const grouped = await prisma.topic.groupBy({
      by: ['userId'],
      where: { userId: { in: userIds }, status: 'COMPLETED' },
      _count: { _all: true },
    });
    for (const row of grouped) {
      completedCountByUser.set(row.userId, row._count._all);
    }
  } else if (userIds.length > 0) {
    const completedRows = await prisma.topic.findMany({
      where: { userId: { in: userIds }, status: 'COMPLETED' },
      select: { userId: true },
    });
    for (const row of completedRows) {
      completedCountByUser.set(row.userId, (completedCountByUser.get(row.userId) ?? 0) + 1);
    }
  }

  return {
    items: users.map((u) => ({
      id: u.id,
      name: u.name,
      username: u.username,
      role: u.role,
      status: u.status,
      lastActiveAt: u.lastActiveAt,
      suspendedAt: u.suspendedAt,
      suspendedReason: u.suspendedReason,
      createdAt: u.createdAt,
      updatedAt: u.updatedAt,
      roadmapCount: u._count.roadmaps,
      totalTopics: u._count.topics,
      completedTopics: completedCountByUser.get(u.id) ?? 0,
      studySessionCount: u._count.studySessions,
    })),
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / limit)),
    },
  };
}

export async function getAdminUserDetail(userId: string) {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: {
      id: true,
      name: true,
      username: true,
      role: true,
      status: true,
      lastActiveAt: true,
      suspendedAt: true,
      suspendedReason: true,
      createdAt: true,
      updatedAt: true,
      roadmaps: {
        orderBy: { updatedAt: 'desc' },
        take: 25,
        select: {
          id: true,
          title: true,
          category: true,
          visibility: true,
          status: true,
          moderationStatus: true,
          createdAt: true,
          updatedAt: true,
          _count: { select: { sections: true, topics: true } },
        },
      },
      studySessions: {
        orderBy: { startedAt: 'desc' },
        take: 15,
        select: {
          id: true,
          durationMinutes: true,
          completed: true,
          startedAt: true,
        },
      },
      _count: {
        select: {
          roadmaps: true,
          topics: true,
          resources: true,
          studySessions: true,
          grievanceTickets: true,
        },
      },
    },
  });

  if (!user) throw new NotFoundError('User not found');

  const completedTopics = await prisma.topic.count({
    where: { userId, status: 'COMPLETED' },
  });

  return {
    ...user,
    completedTopics,
  };
}

export async function updateAdminUserRole(
  targetUserId: string,
  role: 'USER' | 'ADMIN',
  actorId: string,
  reason: string,
  ipAddress?: string,
) {
  const target = await prisma.user.findUnique({
    where: { id: targetUserId },
    select: { id: true, username: true, role: true, status: true },
  });
  if (!target) throw new NotFoundError('User not found');

  if (target.id === actorId && role !== 'ADMIN') {
    throw new ForbiddenError(
      'You cannot demote your own administrator account.',
      'SELF_DEMOTION_FORBIDDEN',
    );
  }

  const updated = await prisma.$transaction(
    async (tx) => {
      if (target.role === 'ADMIN' && role === 'USER') {
        const adminCount = await tx.user.count({ where: { role: 'ADMIN', status: 'ACTIVE' } });
        if (adminCount <= 1) {
          throw new AppError(
            'Cannot demote the last active administrator account.',
            400,
            'LAST_ADMIN_PROTECTION',
          );
        }
      }

      const u = await tx.user.update({
        where: { id: targetUserId },
        data: { role },
        select: {
          id: true,
          name: true,
          username: true,
          role: true,
          status: true,
          createdAt: true,
          updatedAt: true,
        },
      });

      await recordAdminAuditLog(
        {
          actorId,
          action: 'USER_ROLE_UPDATED',
          targetType: 'User',
          targetId: targetUserId,
          metadata: { previousRole: target.role, newRole: role, reason, username: target.username },
          ipAddress: ipAddress ?? null,
        },
        tx,
      );

      return u;
    },
    { isolationLevel: PrismaRuntime.TransactionIsolationLevel.Serializable },
  );

  return updated;
}

export async function updateAdminUserStatus(
  targetUserId: string,
  status: 'ACTIVE' | 'SUSPENDED',
  actorId: string,
  reason: string,
  ipAddress?: string,
) {
  const target = await prisma.user.findUnique({
    where: { id: targetUserId },
    select: { id: true, username: true, role: true, status: true },
  });
  if (!target) throw new NotFoundError('User not found');

  if (target.id === actorId && status === 'SUSPENDED') {
    throw new ForbiddenError('You cannot suspend your own account.', 'SELF_SUSPEND_FORBIDDEN');
  }

  const updated = await prisma.$transaction(
    async (tx) => {
      if (target.role === 'ADMIN' && status === 'SUSPENDED') {
        const activeAdmins = await tx.user.count({ where: { role: 'ADMIN', status: 'ACTIVE' } });
        if (activeAdmins <= 1) {
          throw new AppError(
            'Cannot suspend the last active administrator account.',
            400,
            'LAST_ADMIN_PROTECTION',
          );
        }
      }

      const u = await tx.user.update({
        where: { id: targetUserId },
        data: {
          status,
          suspendedAt: status === 'SUSPENDED' ? new Date() : null,
          suspendedReason: status === 'SUSPENDED' ? reason : '',
        },
        select: {
          id: true,
          name: true,
          username: true,
          role: true,
          status: true,
          suspendedAt: true,
          suspendedReason: true,
          createdAt: true,
          updatedAt: true,
        },
      });

      if (status === 'SUSPENDED') {
        await tx.session.updateMany({
          where: { userId: targetUserId, revokedAt: null },
          data: { revokedAt: new Date() },
        });
        await tx.guardianConsentGrant.deleteMany({ where: { guardianId: targetUserId, usedAt: null } });
      }

      await recordAdminAuditLog(
        {
          actorId,
          action: status === 'SUSPENDED' ? 'USER_SUSPENDED' : 'USER_REACTIVATED',
          targetType: 'User',
          targetId: targetUserId,
          metadata: {
            previousStatus: target.status,
            newStatus: status,
            reason,
            username: target.username,
          },
          ipAddress: ipAddress ?? null,
        },
        tx,
      );

      return u;
    },
    { isolationLevel: PrismaRuntime.TransactionIsolationLevel.Serializable },
  );

  return updated;
}

export async function assertAdministratorCanBeDeleted(tx: Prisma.TransactionClient, userId: string) {
  const target = await tx.user.findUniqueOrThrow({
    where: { id: userId },
    select: { role: true, status: true },
  });
  if (target.role !== 'ADMIN' || target.status !== 'ACTIVE') return;
  const activeAdmins = await tx.user.count({ where: { role: 'ADMIN', status: 'ACTIVE' } });
  if (activeAdmins <= 1) {
    throw new AppError('Cannot delete the last active administrator account.', 400, 'LAST_ADMIN_PROTECTION');
  }
}

export async function deleteAdminUser(targetUserId: string, actorId: string, ipAddress?: string) {
  const target = await prisma.user.findUnique({
    where: { id: targetUserId },
    select: { id: true, username: true, role: true },
  });
  if (!target) throw new NotFoundError('User not found');

  if (target.id === actorId) {
    throw new ForbiddenError(
      'You cannot delete your own administrator account.',
      'SELF_DELETE_FORBIDDEN',
    );
  }

  await prisma.$transaction(
    async (tx) => {
      await assertAdministratorCanBeDeleted(tx, targetUserId);

      await recordAdminAuditLog(
        {
          actorId,
          action: 'USER_DELETED',
          targetType: 'User',
          targetId: targetUserId,
          metadata: { username: target.username, role: target.role },
          ipAddress: ipAddress ?? null,
        },
        tx,
      );
      await tx.user.delete({ where: { id: targetUserId } });
    },
    { isolationLevel: PrismaRuntime.TransactionIsolationLevel.Serializable },
  );

  return { deleted: true, id: targetUserId };
}
