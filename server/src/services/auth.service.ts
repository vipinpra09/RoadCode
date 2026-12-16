import { DPDP_NOTICE_VERSION, type AuthUser } from '@zuno/shared';
import { env } from '../config/env.js';
import { prisma } from '../db/prisma.js';
import {
  generateOpaqueToken,
  generateRecoveryCode,
  hashSecretArgon2id,
  hashSessionToken,
  verifySecretArgon2id,
} from '../utils/crypto.js';
import { ConflictError, UnauthorizedError } from '../utils/errors.js';

// Precomputed dummy Argon2id hash to mitigate username-enumeration timing attacks
const DUMMY_ARGON2_HASH = hashSecretArgon2id('ZunoDummyPassword!99');

function toAuthUser(user: {
  id: string;
  username: string;
  createdAt: Date;
  updatedAt: Date;
}): AuthUser {
  return {
    id: user.id,
    username: user.username,
    createdAt: user.createdAt.toISOString(),
    updatedAt: user.updatedAt.toISOString(),
  };
}

function buildSessionExpiry(): Date {
  const expiresAt = new Date();
  expiresAt.setDate(expiresAt.getDate() + env.sessionTtlDays);
  return expiresAt;
}

export async function registerUser(input: {
  username: string;
  password: string;
  userAgent?: string;
  ipAddress?: string;
  consentAccepted?: boolean;
  aiConsent?: boolean;
}) {
  const username = input.username.trim();
  const usernameLower = username.toLowerCase();

  const existing = await prisma.user.findUnique({
    where: { usernameLower },
    select: { id: true },
  });

  if (existing) {
    throw new ConflictError('That username is already taken. Please choose another.');
  }

  const passwordHash = hashSecretArgon2id(input.password);
  const recoveryCode = generateRecoveryCode();
  const recoveryCodeHash = hashSecretArgon2id(recoveryCode);
  const rawToken = generateOpaqueToken(32);
  const tokenHash = hashSessionToken(rawToken);
  const csrfToken = generateOpaqueToken(24);
  const expiresAt = buildSessionExpiry();

  const created = await prisma.$transaction(async (tx) => {
    const user = await tx.user.create({
      data: {
        username,
        usernameLower,
        passwordHash,
      },
      select: {
        id: true,
        username: true,
        createdAt: true,
        updatedAt: true,
      },
    });

    await tx.userPreferences.create({
      data: {
        userId: user.id,
      },
    });

    await tx.recoveryCode.create({
      data: {
        userId: user.id,
        codeHash: recoveryCodeHash,
      },
    });

    await tx.session.create({
      data: {
        userId: user.id,
        tokenHash,
        csrfToken,
        userAgent: input.userAgent?.slice(0, 500),
        ipAddress: input.ipAddress?.slice(0, 100),
        expiresAt,
      },
    });

    if (input.consentAccepted !== undefined) {
      await tx.consentRecord.create({
        data: {
          userId: user.id,
          noticeVersion: DPDP_NOTICE_VERSION,
          purpose: 'CORE_ACCOUNT',
          granted: Boolean(input.consentAccepted),
          mechanism: 'unchecked_checkbox_submit',
          userAgent: input.userAgent?.slice(0, 500),
          ipAddress: input.ipAddress?.slice(0, 100),
        },
      });
    }

    if (input.aiConsent !== undefined) {
      await tx.consentRecord.create({
        data: {
          userId: user.id,
          noticeVersion: DPDP_NOTICE_VERSION,
          purpose: 'AI_PROCESSING',
          granted: Boolean(input.aiConsent),
          mechanism: 'unchecked_checkbox_submit',
          userAgent: input.userAgent?.slice(0, 500),
          ipAddress: input.ipAddress?.slice(0, 100),
        },
      });
    }

    return user;
  });

  return {
    user: toAuthUser(created),
    rawToken,
    csrfToken,
    expiresAt,
    recoveryCode,
  };
}

export async function loginUser(input: {
  username: string;
  password: string;
  userAgent?: string;
  ipAddress?: string;
}) {
  const usernameLower = input.username.trim().toLowerCase();

  const user = await prisma.user.findUnique({
    where: { usernameLower },
    select: {
      id: true,
      username: true,
      passwordHash: true,
      createdAt: true,
      updatedAt: true,
    },
  });

  const hashToCheck = user ? user.passwordHash : DUMMY_ARGON2_HASH;
  const isValid = verifySecretArgon2id(input.password, hashToCheck);

  if (!user || !isValid) {
    throw new UnauthorizedError('Invalid username or password');
  }

  const rawToken = generateOpaqueToken(32);
  const tokenHash = hashSessionToken(rawToken);
  const csrfToken = generateOpaqueToken(24);
  const expiresAt = buildSessionExpiry();

  await prisma.session.create({
    data: {
      userId: user.id,
      tokenHash,
      csrfToken,
      userAgent: input.userAgent?.slice(0, 500),
      ipAddress: input.ipAddress?.slice(0, 100),
      expiresAt,
    },
  });

  return {
    user: toAuthUser(user),
    rawToken,
    csrfToken,
    expiresAt,
  };
}

export async function logoutSession(sessionId: string): Promise<void> {
  await prisma.session.update({
    where: { id: sessionId },
    data: { revokedAt: new Date() },
  });
}

export async function changePassword(input: {
  userId: string;
  currentSessionId: string;
  currentPassword: string;
  newPassword: string;
}): Promise<void> {
  const user = await prisma.user.findUnique({
    where: { id: input.userId },
    select: { id: true, passwordHash: true },
  });

  if (!user || !verifySecretArgon2id(input.currentPassword, user.passwordHash)) {
    throw new UnauthorizedError('Current password is incorrect');
  }

  const newPasswordHash = hashSecretArgon2id(input.newPassword);

  await prisma.$transaction(async (tx) => {
    await tx.user.update({
      where: { id: user.id },
      data: { passwordHash: newPasswordHash },
    });

    // Revoke other active sessions when password changes
    await tx.session.updateMany({
      where: {
        userId: user.id,
        id: { not: input.currentSessionId },
        revokedAt: null,
      },
      data: { revokedAt: new Date() },
    });
  });
}

export async function recoverAccount(input: {
  username: string;
  recoveryCode: string;
  newPassword: string;
  userAgent?: string;
  ipAddress?: string;
}) {
  const usernameLower = input.username.trim().toLowerCase();
  const normalizedCode = input.recoveryCode.trim().toUpperCase();

  const user = await prisma.user.findUnique({
    where: { usernameLower },
    include: {
      recoveryCodes: {
        where: { usedAt: null },
      },
    },
  });

  if (!user || user.recoveryCodes.length === 0) {
    // Perform dummy hash verify to keep timing uniform
    verifySecretArgon2id(normalizedCode, DUMMY_ARGON2_HASH);
    throw new UnauthorizedError('Invalid username or recovery code');
  }

  let matchedCodeId: string | null = null;
  for (const rc of user.recoveryCodes) {
    if (verifySecretArgon2id(normalizedCode, rc.codeHash)) {
      matchedCodeId = rc.id;
      break;
    }
  }

  if (!matchedCodeId) {
    throw new UnauthorizedError('Invalid username or recovery code');
  }

  const newPasswordHash = hashSecretArgon2id(input.newPassword);
  const newRecoveryCode = generateRecoveryCode();
  const newRecoveryCodeHash = hashSecretArgon2id(newRecoveryCode);
  const rawToken = generateOpaqueToken(32);
  const tokenHash = hashSessionToken(rawToken);
  const csrfToken = generateOpaqueToken(24);
  const expiresAt = buildSessionExpiry();

  await prisma.$transaction(async (tx) => {
    await tx.recoveryCode.update({
      where: { id: matchedCodeId! },
      data: { usedAt: new Date() },
    });

    await tx.recoveryCode.create({
      data: {
        userId: user.id,
        codeHash: newRecoveryCodeHash,
      },
    });

    await tx.user.update({
      where: { id: user.id },
      data: { passwordHash: newPasswordHash },
    });

    await tx.session.updateMany({
      where: { userId: user.id, revokedAt: null },
      data: { revokedAt: new Date() },
    });

    await tx.session.create({
      data: {
        userId: user.id,
        tokenHash,
        csrfToken,
        userAgent: input.userAgent?.slice(0, 500),
        ipAddress: input.ipAddress?.slice(0, 100),
        expiresAt,
      },
    });
  });

  return {
    user: toAuthUser(user),
    rawToken,
    csrfToken,
    expiresAt,
    newRecoveryCode,
  };
}
