import { RESERVED_CURATOR_USERNAME } from '../utils/quotas.js';
import type {
  AuthProvider,
  AuthUser,
  UpdatePreferencesInput,
  UpdateProfileInput,
  UpdateUsernameInput,
} from '@roadcode/shared';
import { prisma } from '../db/prisma.js';
import { verifySecretArgon2id } from '../utils/crypto.js';
import { ConflictError, UnauthorizedError } from '../utils/errors.js';

const authUserSelect = {
  id: true,
  name: true,
  course: true,
  department: true,
  username: true,
  role: true,
  status: true,
  authProvider: true,
  clerkUserId: true,
  passwordHash: true,
  createdAt: true,
  updatedAt: true,
} as const;

function toAuthUser(user: {
  id: string;
  name: string | null;
  course: string | null;
  department: string | null;
  username: string;
  role: AuthUser['role'];
  status: AuthUser['status'];
  authProvider: string;
  clerkUserId: string | null;
  passwordHash: string | null;
  createdAt: Date;
  updatedAt: Date;
}): AuthUser {
  return {
    id: user.id,
    name: user.name ?? '',
    course: user.course ?? '',
    department: user.department ?? '',
    username: user.username,
    role: user.role,
    status: user.status,
    authProvider: user.authProvider as AuthProvider,
    clerkLinked: Boolean(user.clerkUserId),
    hasPassword: Boolean(user.passwordHash),
    createdAt: user.createdAt.toISOString(),
    updatedAt: user.updatedAt.toISOString(),
  };
}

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

  const updated = await prisma.user.update({
    where: { id: userId },
    data: {
      username: nextUsername,
      usernameLower: nextLower,
    },
    select: authUserSelect,
  });
  return toAuthUser(updated);
}

export async function updateUserProfile(userId: string, input: UpdateProfileInput) {
  const updated = await prisma.user.update({
    where: { id: userId },
    data: {
      name: input.name.trim(),
      ...(input.course !== undefined ? { course: input.course.trim() } : {}),
      ...(input.department !== undefined ? { department: input.department.trim() } : {}),
    },
    select: authUserSelect,
  });
  return toAuthUser(updated);
}
