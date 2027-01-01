import type {
  CreateStudyPlanInput,
  CreateStudySessionInput,
  UpdateStudyPlanInput,
} from '@roadcode/shared';
import { prisma } from '../db/prisma.js';
import { AppError, ConflictError, ForbiddenError, NotFoundError } from '../utils/errors.js';

export const MAX_STUDY_SESSION_MINUTES = 24 * 60; // 1440 minutes (24 hours)
const MAX_CLOCK_SKEW_MS = 2 * 60 * 1000;
const TIMER_DURATION_GRACE_MINUTES = 2;

function computeElapsedSeconds(
  session: {
    startedAt: Date;
    pausedAt?: Date | null;
    pausedSeconds?: number | null;
  },
  now = new Date(),
): number {
  const pausedTotalMs =
    (session.pausedSeconds ?? 0) * 1000 +
    (session.pausedAt ? Math.max(0, now.getTime() - session.pausedAt.getTime()) : 0);
  const activeMs = Math.max(0, now.getTime() - session.startedAt.getTime() - pausedTotalMs);
  return Math.floor(activeMs / 1000);
}

export async function getActiveStudySession(userId: string) {
  const session = await prisma.studySession.findFirst({
    where: { userId, completed: false },
    orderBy: { startedAt: 'desc' },
    include: {
      roadmap: { select: { id: true, title: true } },
      topic: { select: { id: true, title: true, status: true } },
    },
  });

  if (!session) return null;

  return {
    ...session,
    isPaused: Boolean(session.pausedAt),
    elapsedSeconds: computeElapsedSeconds(session),
  };
}

async function assertOwnership(
  userId: string,
  roadmapId?: string | null,
  topicId?: string | null,
): Promise<{ resolvedRoadmapId: string | null }> {
  let resolvedRoadmapId = roadmapId ?? null;

  if (topicId) {
    const topic = await prisma.topic.findUnique({
      where: { id: topicId },
      select: { id: true, userId: true, roadmapId: true },
    });
    if (!topic) throw new NotFoundError('Topic not found');
    if (topic.userId !== userId) throw new ForbiddenError('Access denied to topic');
    if (resolvedRoadmapId && resolvedRoadmapId !== topic.roadmapId) {
      throw new AppError('Topic does not belong to the specified roadmap', 400);
    }
    resolvedRoadmapId = topic.roadmapId;
  }

  if (resolvedRoadmapId) {
    const roadmap = await prisma.roadmap.findUnique({
      where: { id: resolvedRoadmapId },
      select: { id: true, userId: true },
    });
    if (!roadmap) throw new NotFoundError('Roadmap not found');
    if (roadmap.userId !== userId) throw new ForbiddenError('Access denied to roadmap');
  }

  return { resolvedRoadmapId };
}

export async function listStudySessions(
  userId: string,
  opts: { roadmapId?: string; topicId?: string; limit?: number },
) {
  const limit = Math.min(100, Math.max(1, Math.floor(Number(opts.limit) || 40)));

  return prisma.studySession.findMany({
    where: {
      userId,
      ...(opts.roadmapId ? { roadmapId: opts.roadmapId } : {}),
      ...(opts.topicId ? { topicId: opts.topicId } : {}),
    },
    orderBy: { startedAt: 'desc' },
    take: limit,
    include: {
      roadmap: { select: { id: true, title: true } },
      topic: { select: { id: true, title: true, status: true } },
    },
  });
}

export async function createStudySession(userId: string, input: CreateStudySessionInput) {
  if (input.expectedAccountId && input.expectedAccountId !== userId) {
    throw new ForbiddenError('Tracking event belongs to another account.');
  }
  if (input.idempotencyKey) {
    const existing = await prisma.studySession.findFirst({ where: { userId, idempotencyKey: input.idempotencyKey }, include: { roadmap: { select: { id: true, title: true } }, topic: { select: { id: true, title: true, status: true } } } });
    if (existing) return existing;
  }
  const { resolvedRoadmapId } = await assertOwnership(userId, input.roadmapId, input.topicId);

  const isCompleted = input.completed ?? true;
  const startedAt = isCompleted && input.startedAt ? new Date(input.startedAt) : new Date();
  const endedAt = isCompleted ? (input.endedAt ? new Date(input.endedAt) : new Date()) : null;

  if (endedAt && endedAt.getTime() < startedAt.getTime()) {
    throw new AppError(
      'Session end time cannot be earlier than start time',
      400,
      'INVALID_DURATION',
    );
  }

  if (endedAt && endedAt.getTime() > Date.now() + MAX_CLOCK_SKEW_MS) {
    throw new AppError(
      'Session end time cannot be in the future',
      400,
      'INVALID_DURATION',
    );
  }

  if (
    input.durationMinutes !== undefined &&
    (!Number.isFinite(input.durationMinutes) ||
      input.durationMinutes < 0 ||
      input.durationMinutes > MAX_STUDY_SESSION_MINUTES)
  ) {
    throw new AppError(
      `Duration minutes must be between 0 and ${MAX_STUDY_SESSION_MINUTES}`,
      400,
      'INVALID_DURATION',
    );
  }

  const rawComputedDuration =
    input.durationSeconds !== undefined ? Math.floor(input.durationSeconds / 60) :
    input.durationMinutes !== undefined
      ? Math.round(input.durationMinutes)
      : endedAt
        ? Math.max(1, Math.round((endedAt.getTime() - startedAt.getTime()) / 60000))
        : 0;
  const computedDuration = Math.min(MAX_STUDY_SESSION_MINUTES, rawComputedDuration);

  return prisma.$transaction(async (tx) => {
    if (!isCompleted) {
      const existingActive = await tx.studySession.findFirst({
        where: { userId, completed: false },
        select: { id: true },
      });
      if (existingActive) {
        throw new ConflictError(
          'An active study session is already running. Finish or discard it before starting a new one.',
        );
      }
    }

    const session = await tx.studySession.create({
      data: {
        userId,
        roadmapId: resolvedRoadmapId,
        topicId: input.topicId ?? null,
        startedAt,
        endedAt,
        pausedAt: null,
        pausedSeconds: 0,
        durationMinutes: isCompleted ? computedDuration : 0,
        durationSeconds: input.durationSeconds ?? null,
        idempotencyKey: input.idempotencyKey ?? null,
        notes: input.notes ?? '',
        completed: isCompleted,
        source: isCompleted ? 'MANUAL' : 'TIMER',
      },
      include: {
        roadmap: { select: { id: true, title: true } },
        topic: { select: { id: true, title: true, status: true } },
      },
    });

    if (isCompleted && input.topicId && (computedDuration > 0 || input.durationSeconds)) {
      // A write lock makes remainder carry atomic across concurrent precise events.
      await tx.topic.update({ where: { id: input.topicId }, data: { actualMinutes: { increment: 0 } } });
      const topic = await tx.topic.findUnique({ where: { id: input.topicId }, select: { actualSecondsRemainder: true, status: true } });
      const seconds = input.durationSeconds ?? computedDuration * 60;
      const total = (topic?.actualSecondsRemainder ?? 0) + seconds;
      await tx.topic.update({ where: { id: input.topicId }, data: {
        actualMinutes: { increment: Math.floor(total / 60) },
        actualSecondsRemainder: total % 60,
        ...(topic?.status === 'NOT_STARTED' ? { status: 'IN_PROGRESS', startedAt } : {}),
      } });
    }

    if (resolvedRoadmapId) {
      await tx.roadmap.update({
        where: { id: resolvedRoadmapId },
        data: { lastActivityAt: new Date() },
      });
    }

    return session;
  }).catch(async (error: unknown) => {
    if (input.idempotencyKey && typeof error === 'object' && error !== null && 'code' in error && error.code === 'P2002') {
      const existing = await prisma.studySession.findFirst({ where: { userId, idempotencyKey: input.idempotencyKey }, include: { roadmap: { select: { id: true, title: true } }, topic: { select: { id: true, title: true, status: true } } } });
      if (existing) return existing;
    }
    if (!isCompleted && typeof error === 'object' && error !== null &&
        'code' in error && error.code === 'P2002') {
      throw new ConflictError('An active study session is already running. Finish or discard it before starting a new one.');
    }
    throw error;
  });
}

export async function completeStudySession(
  sessionId: string,
  userId: string,
  input: {
    endedAt?: string;
    durationMinutes?: number;
    notes?: string;
    markTopicCompleted?: boolean;
  },
) {
  const existing = await prisma.studySession.findUnique({
    where: { id: sessionId },
    include: { topic: { select: { id: true, status: true, startedAt: true } } },
  });

  if (!existing) throw new NotFoundError('Study session not found');
  if (existing.userId !== userId) throw new ForbiddenError('Access denied');
  if (existing.completed) {
    throw new ConflictError('Study session is already completed');
  }

  const endedAt = input.endedAt ? new Date(input.endedAt) : new Date();
  if (endedAt.getTime() < existing.startedAt.getTime()) {
    throw new AppError(
      'Session end time cannot be earlier than start time',
      400,
      'INVALID_DURATION',
    );
  }

  if (endedAt.getTime() > Date.now() + MAX_CLOCK_SKEW_MS) {
    throw new AppError(
      'Session end time cannot be in the future',
      400,
      'INVALID_DURATION',
    );
  }

  const serverElapsedSeconds = computeElapsedSeconds(existing, endedAt);
  const serverComputedMinutes = Math.min(
    MAX_STUDY_SESSION_MINUTES,
    Math.max(1, Math.round(serverElapsedSeconds / 60)),
  );

  let durationMinutes = serverComputedMinutes;
  if (input.durationMinutes !== undefined) {
    if (
      !Number.isFinite(input.durationMinutes) ||
      input.durationMinutes < 1 ||
      input.durationMinutes > MAX_STUDY_SESSION_MINUTES
    ) {
      throw new AppError(
        `Duration minutes must be between 1 and ${MAX_STUDY_SESSION_MINUTES}`,
        400,
        'INVALID_DURATION',
      );
    }
    const maxAllowedForTimer = Math.min(
      MAX_STUDY_SESSION_MINUTES,
      serverComputedMinutes + TIMER_DURATION_GRACE_MINUTES,
    );
    if (input.durationMinutes > maxAllowedForTimer) {
      throw new AppError(
        `Submitted duration (${input.durationMinutes} min) exceeds elapsed timer duration (${serverComputedMinutes} min). Use manual study logging to record offline time.`,
        400,
        'INVALID_DURATION',
      );
    }
    durationMinutes = Math.max(1, Math.round(input.durationMinutes));
  }

  return prisma.$transaction(async (tx) => {
    const claim = await tx.studySession.updateMany({
      where: {
        id: sessionId, userId, completed: false,
        pausedAt: existing.pausedAt, pausedSeconds: existing.pausedSeconds,
      },
      data: {
        endedAt,
        pausedAt: null,
        durationMinutes,
        creditedMinutes: existing.source === 'TIMER'
          ? Math.min(durationMinutes, Math.floor(computeElapsedSeconds(existing, new Date(Math.min(endedAt.getTime(), Date.now()))) / 60))
          : 0,
        notes: input.notes !== undefined ? input.notes : existing.notes,
        completed: true,
      },
    });
    if (claim.count !== 1) {
      throw new ConflictError('Study session changed. Refresh the timer and try again.');
    }

    const updated = await tx.studySession.findUnique({
      where: { id: sessionId },
      include: {
        roadmap: { select: { id: true, title: true } },
        topic: { select: { id: true, title: true, status: true } },
      },
    });
    if (!updated) throw new NotFoundError('Study session not found');

    if (existing.topicId) {
      await tx.topic.update({
        where: { id: existing.topicId },
        data: {
          actualMinutes: { increment: durationMinutes },
          ...(input.markTopicCompleted
            ? {
                status: 'COMPLETED',
                completedAt: endedAt,
                ...(existing.topic?.startedAt ? {} : { startedAt: existing.startedAt }),
              }
            : existing.topic?.status === 'NOT_STARTED'
              ? { status: 'IN_PROGRESS', startedAt: existing.startedAt }
              : {}),
        },
      });
    }

    if (existing.roadmapId) {
      await tx.roadmap.update({
        where: { id: existing.roadmapId },
        data: { lastActivityAt: endedAt },
      });
    }

    return updated;
  });
}

function handleTimerConflict(error: unknown): never {
  if (typeof error === 'object' && error !== null && 'code' in error && error.code === 'P2025') {
    throw new ConflictError('Study session changed. Refresh the timer and try again.');
  }
  throw error;
}

export async function pauseStudySession(sessionId: string, userId: string) {
  const existing = await prisma.studySession.findUnique({
    where: { id: sessionId },
    include: {
      roadmap: { select: { id: true, title: true } },
      topic: { select: { id: true, title: true, status: true } },
    },
  });
  if (!existing) throw new NotFoundError('Study session not found');
  if (existing.userId !== userId) throw new ForbiddenError('Access denied');
  if (existing.completed) {
    throw new AppError('Completed study sessions cannot be modified', 400, 'SESSION_COMPLETED');
  }

  const now = new Date();
  if (existing.pausedAt) {
    return {
      ...existing,
      isPaused: true,
      elapsedSeconds: computeElapsedSeconds(existing, now),
    };
  }

  const updated = await prisma.studySession.update({
    where: { id: sessionId, userId, completed: false, pausedAt: null, pausedSeconds: existing.pausedSeconds },
    data: { pausedAt: now },
    include: {
      roadmap: { select: { id: true, title: true } },
      topic: { select: { id: true, title: true, status: true } },
    },
  }).catch(handleTimerConflict);

  return {
    ...updated,
    isPaused: true,
    elapsedSeconds: computeElapsedSeconds(updated, now),
  };
}

export async function resumeStudySession(sessionId: string, userId: string) {
  const existing = await prisma.studySession.findUnique({
    where: { id: sessionId },
    include: {
      roadmap: { select: { id: true, title: true } },
      topic: { select: { id: true, title: true, status: true } },
    },
  });
  if (!existing) throw new NotFoundError('Study session not found');
  if (existing.userId !== userId) throw new ForbiddenError('Access denied');
  if (existing.completed) {
    throw new AppError('Completed study sessions cannot be modified', 400, 'SESSION_COMPLETED');
  }

  const now = new Date();
  if (!existing.pausedAt) {
    return {
      ...existing,
      isPaused: false,
      elapsedSeconds: computeElapsedSeconds(existing, now),
    };
  }

  const extraPausedSeconds = Math.max(
    0,
    Math.floor((now.getTime() - existing.pausedAt.getTime()) / 1000),
  );

  const updated = await prisma.studySession.update({
    where: { id: sessionId, userId, completed: false, pausedAt: existing.pausedAt, pausedSeconds: existing.pausedSeconds },
    data: {
      pausedAt: null,
      pausedSeconds: (existing.pausedSeconds ?? 0) + extraPausedSeconds,
    },
    include: {
      roadmap: { select: { id: true, title: true } },
      topic: { select: { id: true, title: true, status: true } },
    },
  }).catch(handleTimerConflict);

  return {
    ...updated,
    isPaused: false,
    elapsedSeconds: computeElapsedSeconds(updated, now),
  };
}

export async function discardStudySession(sessionId: string, userId: string) {
  const existing = await prisma.studySession.findUnique({ where: { id: sessionId } });
  if (!existing) throw new NotFoundError('Study session not found');
  if (existing.userId !== userId) throw new ForbiddenError('Access denied');
  if (existing.completed) {
    throw new AppError('Completed study sessions cannot be deleted', 400, 'SESSION_COMPLETED');
  }

  const removed = await prisma.studySession.deleteMany({
    where: { id: sessionId, userId, completed: false },
  });
  if (!removed.count) throw new ConflictError('Study session changed. Refresh the timer and try again.');
  return { discarded: true };
}

export async function listStudyPlans(userId: string) {
  return prisma.studyPlan.findMany({
    where: { userId },
    orderBy: { startDate: 'desc' },
    include: {
      roadmap: { select: { id: true, title: true } },
      items: {
        orderBy: [{ scheduledDate: 'asc' }, { orderIndex: 'asc' }],
        include: {
          topic: { select: { id: true, title: true, status: true } },
        },
      },
    },
  });
}

async function assertStudyPlanTopicsOwned(
  userId: string,
  items: Array<{ topicId?: string | null }>,
  roadmapId?: string | null,
): Promise<void> {
  const topicIds = Array.from(
    new Set(
      items
        .map((item) => item.topicId)
        .filter((id): id is string => typeof id === 'string' && id.length > 0),
    ),
  );
  if (topicIds.length === 0) return;

  const topics = await prisma.topic.findMany({
    where: { id: { in: topicIds } },
    select: { id: true, userId: true, roadmapId: true },
  });

  const byId = new Map(topics.map((t) => [t.id, t]));
  for (const id of topicIds) {
    const topic = byId.get(id);
    if (!topic) {
      throw new NotFoundError('Referenced topic not found');
    }
    if (topic.userId !== userId) {
      throw new ForbiddenError('Access denied to referenced topic');
    }
    if (roadmapId && topic.roadmapId !== roadmapId) {
      throw new ForbiddenError('Topic does not belong to the selected study plan roadmap');
    }
  }
}

export async function createStudyPlan(userId: string, input: CreateStudyPlanInput) {
  if (input.roadmapId) {
    await assertOwnership(userId, input.roadmapId, null);
  }
  await assertStudyPlanTopicsOwned(userId, input.items, input.roadmapId);

  return prisma.studyPlan.create({
    data: {
      userId,
      roadmapId: input.roadmapId ?? null,
      title: input.title,
      startDate: new Date(input.startDate),
      endDate: new Date(input.endDate),
      notes: input.notes ?? '',
      items: {
        create: input.items.map((item, idx) => ({
          topicId: item.topicId ?? null,
          title: item.title,
          scheduledDate: new Date(item.scheduledDate),
          plannedMinutes: item.plannedMinutes,
          completed: item.completed ?? false,
          missed: item.missed ?? false,
          notes: item.notes ?? '',
          orderIndex: idx,
        })),
      },
    },
    include: {
      roadmap: { select: { id: true, title: true } },
      items: {
        orderBy: [{ scheduledDate: 'asc' }, { orderIndex: 'asc' }],
      },
    },
  });
}

export async function updateStudyPlan(planId: string, userId: string, input: UpdateStudyPlanInput) {
  return prisma.$transaction(async (tx) => {
    // Bulk replacements require a snapshot version, and all writes advance it under a row lock.
    if (input.items && input.expectedVersion === undefined) {
      throw new ConflictError('Refresh the study plan before replacing its items.');
    }
    const locked = await tx.studyPlan.updateMany({
      where: { id: planId, userId, ...(input.items ? { version: input.expectedVersion } : {}) },
      data: { version: { increment: 1 } },
    });
    if (!locked.count) {
      const owned = await tx.studyPlan.findFirst({ where: { id: planId, userId }, select: { id: true } });
      if (!owned) throw new NotFoundError('Study plan not found');
      throw new ConflictError('The study plan changed. Refresh it and try again.');
    }
    const existing = await tx.studyPlan.findUnique({
      where: { id: planId },
      include: { items: true },
    });
    if (!existing) throw new NotFoundError('Study plan not found');
    if (existing.userId !== userId) throw new ForbiddenError('Access denied');

    const startDate = input.startDate ? new Date(input.startDate) : existing.startDate;
    const endDate = input.endDate ? new Date(input.endDate) : existing.endDate;
    if (startDate > endDate) {
      throw new AppError('End date must be on or after the start date', 400, 'INVALID_DATE_RANGE');
    }

    if (input.items) {
      await assertStudyPlanTopicsOwned(userId, input.items, existing.roadmapId);
    }

    const dates = input.items ? input.items.map((item) => new Date(item.scheduledDate)) : existing.items.map((item) => input.rescheduleItemId === item.id && input.newScheduledDate ? new Date(input.newScheduledDate) : item.scheduledDate);
    if (dates.some((date) => date < startDate || date > endDate)) {
      throw new AppError('Scheduled dates must be within the plan dates', 400, 'INVALID_DATE_RANGE');
    }

    if (input.editItemId && input.itemTitle) {
      const target = existing.items.find((item) => item.id === input.editItemId);
      if (!target) throw new NotFoundError('Study plan item not found');
      await tx.studyPlanItem.update({ where: { id: target.id }, data: { title: input.itemTitle } });
    }
    if (input.toggleItemId) {
      const target = existing.items.find((i) => i.id === input.toggleItemId);
      if (!target) throw new NotFoundError('Study plan item not found');
      const nextCompleted =
        input.toggleCompleted !== undefined ? input.toggleCompleted : !target.completed;
      await tx.studyPlanItem.update({
        where: { id: target.id },
        data: {
          completed: nextCompleted,
          missed: nextCompleted ? false : target.missed,
        },
      });
    }

    if (input.markMissedItemId) {
      const target = existing.items.find((i) => i.id === input.markMissedItemId);
      if (!target) throw new NotFoundError('Study plan item not found');
      await tx.studyPlanItem.update({
        where: { id: target.id },
        data: { missed: true, completed: false },
      });
    }

    if (input.rescheduleItemId && input.newScheduledDate) {
      const target = existing.items.find((i) => i.id === input.rescheduleItemId);
      if (!target) throw new NotFoundError('Study plan item not found');
      await tx.studyPlanItem.update({
        where: { id: target.id },
        data: {
          scheduledDate: new Date(input.newScheduledDate),
          missed: false,
        },
      });
    }

    if (input.items) {
      const existingIds = new Set(existing.items.map((item) => item.id));
      const retainedIds = input.items.flatMap((item) => item.id ? [item.id] : []);
      if (new Set(retainedIds).size !== retainedIds.length || retainedIds.some((id) => !existingIds.has(id))) {
        throw new AppError('Invalid study plan item ID', 400, 'INVALID_PLAN_ITEM');
      }
      await tx.studyPlanItem.deleteMany({ where: { studyPlanId: planId, id: { notIn: retainedIds } } });
      for (const [idx, item] of input.items.entries()) {
        const data = {
          topicId: item.topicId ?? null,
          title: item.title,
          scheduledDate: new Date(item.scheduledDate),
          plannedMinutes: item.plannedMinutes,
          completed: item.completed ?? false,
          missed: item.missed ?? false,
          notes: item.notes ?? '',
          orderIndex: idx,
        };
        if (item.id) await tx.studyPlanItem.update({ where: { id: item.id }, data });
        else await tx.studyPlanItem.create({ data: { studyPlanId: planId, ...data } });
      }
    }

    return tx.studyPlan.update({
      where: { id: planId },
      data: {
        ...(input.title !== undefined ? { title: input.title } : {}),
        ...(input.notes !== undefined ? { notes: input.notes } : {}),
        ...(input.startDate !== undefined ? { startDate } : {}),
        ...(input.endDate !== undefined ? { endDate } : {}),
      },
      include: {
        roadmap: { select: { id: true, title: true } },
        items: {
          orderBy: [{ scheduledDate: 'asc' }, { orderIndex: 'asc' }],
          include: {
            topic: { select: { id: true, title: true, status: true } },
          },
        },
      },
    });
  });
}
