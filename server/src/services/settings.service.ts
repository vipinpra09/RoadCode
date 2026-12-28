import { RESERVED_CURATOR_USERNAME } from '../utils/quotas.js';
import type {
  UpdatePreferencesInput,
  UpdateProfileInput,
  UpdateUsernameInput,
} from '@roadcode/shared';
import { prisma } from '../db/prisma.js';
import { verifySecretArgon2id } from '../utils/crypto.js';
import { ConflictError, UnauthorizedError } from '../utils/errors.js';

export async function getUserPreferences(userId: string) {
  const existing = await prisma.userPreferences.findUnique({
    where: { userId },
  });
  if (existing) return existing;

  return prisma.userPreferences.create({
    data: { userId },
  });
}

export async function updateUserPreferences(
  userId: string,
  input: UpdatePreferencesInput,
) {
  return prisma.userPreferences.upsert({
    where: { userId },
    create: {
      userId,
      ...(input.dailyGoalMinutes !== undefined
        ? { dailyGoalMinutes: input.dailyGoalMinutes }
        : {}),
      ...(input.preferredDifficulty !== undefined
        ? { preferredDifficulty: input.preferredDifficulty }
        : {}),
      ...(input.learningStyle !== undefined
        ? { learningStyle: input.learningStyle }
        : {}),
      ...(input.showAiPanel !== undefined ? { showAiPanel: input.showAiPanel } : {}),
      ...(input.compactSidebar !== undefined
        ? { compactSidebar: input.compactSidebar }
        : {}),
    },
    update: {
      ...(input.dailyGoalMinutes !== undefined
        ? { dailyGoalMinutes: input.dailyGoalMinutes }
        : {}),
      ...(input.preferredDifficulty !== undefined
        ? { preferredDifficulty: input.preferredDifficulty }
        : {}),
      ...(input.learningStyle !== undefined
        ? { learningStyle: input.learningStyle }
        : {}),
      ...(input.showAiPanel !== undefined ? { showAiPanel: input.showAiPanel } : {}),
      ...(input.compactSidebar !== undefined
        ? { compactSidebar: input.compactSidebar }
        : {}),
    },
  });
}

export async function updateUsername(
  userId: string,
  input: UpdateUsernameInput,
  verifiedClerkUserId?: string | null,
) {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { id: true, passwordHash: true, clerkUserId: true, usernameLower: true },
  });

  if (!user) {
    throw new UnauthorizedError('Account not found');
  }

  if (input.reauthMethod === 'clerk' || (!user.passwordHash && verifiedClerkUserId)) {
    if (!user.clerkUserId || !verifiedClerkUserId || user.clerkUserId !== verifiedClerkUserId) {
      throw new UnauthorizedError('Verified Clerk reauthentication is required');
    }
  } else if (!user.passwordHash) {
    throw new UnauthorizedError('Verified Clerk reauthentication is required for OAuth-only accounts');
  } else if (
    !input.currentPassword ||
    !(await verifySecretArgon2id(input.currentPassword, user.passwordHash))
  ) {
    throw new UnauthorizedError('Current password is incorrect');
  }

  const nextUsername = input.username.trim();
  const nextLower = nextUsername.toLowerCase();

  if (nextLower !== user.usernameLower) {
    if (nextLower === RESERVED_CURATOR_USERNAME) throw new ConflictError('That username is reserved.');
    const conflict = await prisma.user.findUnique({
      where: { usernameLower: nextLower },
      select: { id: true },
    });
    if (conflict) {
      throw new ConflictError('That username is already taken');
    }
  }

  return prisma.user.update({
    where: { id: userId },
    data: {
      username: nextUsername,
      usernameLower: nextLower,
    },
    select: {
      id: true,
      name: true,
      course: true,
      department: true,
      username: true,
      createdAt: true,
      updatedAt: true,
    },
  });
}

export async function updateUserProfile(userId: string, input: UpdateProfileInput) {
  return prisma.user.update({
    where: { id: userId },
    data: {
      name: input.name.trim(),
      ...(input.course !== undefined ? { course: input.course.trim() } : {}),
      ...(input.department !== undefined ? { department: input.department.trim() } : {}),
    },
    select: {
      id: true,
      name: true,
      course: true,
      department: true,
      username: true,
      createdAt: true,
      updatedAt: true,
    },
  });
}
