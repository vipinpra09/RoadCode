import { Prisma } from '@prisma/client';
import { DPDP_NOTICE_VERSION, type AuthProvider, type AuthUser } from '@roadcode/shared';
import { env } from '../config/env.js';
import { prisma } from '../db/prisma.js';
import {
  generateOpaqueToken,
  generateRecoveryCode,
  hashSecretArgon2id,
  needsSecretRehash,
  hashSessionToken,
  verifySecretArgon2id,
} from '../utils/crypto.js';
import { AppError, ConflictError, ForbiddenError, UnauthorizedError } from '../utils/errors.js';
import { RESERVED_CURATOR_USERNAME } from '../utils/quotas.js';
import { recordAdminAuditLog } from './admin/audit.service.js';
import { createCappedSession } from './clerkAuth.service.js';
import { consumeParentalConsentToken } from './privacy.service.js';

// Lazily precomputed dummy Argon2id hash to mitigate username-enumeration timing attacks
let dummyArgon2HashPromise: Promise<string> | null = null;
function getDummyArgon2Hash(): Promise<string> {
  if (!dummyArgon2HashPromise) {
    dummyArgon2HashPromise = hashSecretArgon2id('RoadcodeDummyPassword!99');
  }
  return dummyArgon2HashPromise;
}

function toAuthUser(user: {
  id: string;
  name?: string | null;
  course?: string | null;
  department?: string | null;
  username: string;
  role?: 'USER' | 'ADMIN' | null;
  status?: 'ACTIVE' | 'SUSPENDED' | null;
  authProvider?: string | null;
  clerkUserId?: string | null;
  passwordHash?: string | null;
  createdAt: Date;
  updatedAt: Date;
}): AuthUser {
  return {
    id: user.id,
    name: user.name ?? '',
    course: user.course ?? '',
    department: user.department ?? '',
    username: user.username,
    role: user.role ?? 'USER',
    status: user.status ?? 'ACTIVE',
    authProvider: (user.authProvider ?? 'LEGACY') as AuthProvider,
    clerkLinked: Boolean(user.clerkUserId),
    hasPassword: user.passwordHash === undefined ? true : Boolean(user.passwordHash),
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
  name?: string;
  course?: string;
  department?: string;
  username: string;
  password: string;
  userAgent?: string;
  ipAddress?: string;
  consentAccepted: boolean;
  aiConsent?: boolean;
  isAdultConfirmed: boolean;
  parentalConsentToken?: string;
}) {
  const name = (input.name ?? '').trim();
  const course = (input.course ?? '').trim();
  const department = (input.department ?? '').trim();
  const username = input.username.trim();
  const usernameLower = username.toLowerCase();
  if (usernameLower === RESERVED_CURATOR_USERNAME) throw new ConflictError('That username is reserved.');

  if (input.consentAccepted !== true) {
    throw new ForbiddenError(
      'Core account consent is required to create an account.',
      'CONSENT_REQUIRED',
    );
  }

  let consentMechanism = 'unchecked_checkbox_submit';
  if (!input.isAdultConfirmed) {
    if (!input.parentalConsentToken) {
      throw new ForbiddenError(
        'Verifiable parental consent from a registered adult guardian is required for users under 18 (DPDP Act Section 9).',
        'PARENTAL_CONSENT_REQUIRED',
      );
    }
    consentMechanism = 'verifiable_parental_consent_token';
  }

  const existing = await prisma.user.findUnique({
    where: { usernameLower },
    select: { id: true },
  });

  if (existing) {
    throw new ConflictError('That username is already taken. Please choose another.');
  }

  const [passwordHash, recoveryCode] = await Promise.all([
    hashSecretArgon2id(input.password),
    Promise.resolve(generateRecoveryCode()),
  ]);
  const recoveryCodeHash = await hashSecretArgon2id(recoveryCode);
  const rawToken = generateOpaqueToken(32);
  const tokenHash = hashSessionToken(rawToken);
  const csrfToken = generateOpaqueToken(24);
  const expiresAt = buildSessionExpiry();

  let created;
  try {
    created = await prisma.$transaction(async (tx) => {
      if (!input.isAdultConfirmed && input.parentalConsentToken) {
        await consumeParentalConsentToken(tx, input.parentalConsentToken, usernameLower);
      }
      const user = await tx.user.create({
        data: {
          name,
          course,
          department,
          username,
          usernameLower,
          passwordHash,
          ageAttestation: input.isAdultConfirmed ? 'ADULT' : 'MINOR',
          role: 'USER',
          status: 'ACTIVE',
          lastActiveAt: new Date(),
        },
        select: {
          id: true,
          name: true,
          course: true,
          department: true,
          username: true,
          role: true,
          status: true,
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

      await tx.consentRecord.create({
        data: {
          userId: user.id,
          noticeVersion: DPDP_NOTICE_VERSION,
          purpose: 'CORE_ACCOUNT',
          granted: true,
          mechanism: consentMechanism,
          userAgent: input.userAgent?.slice(0, 500),
          ipAddress: input.ipAddress?.slice(0, 100),
        },
      });

      await tx.consentRecord.create({
        data: {
          userId: user.id,
          noticeVersion: DPDP_NOTICE_VERSION,
          purpose: 'AI_PROCESSING',
          // Under DPDP Section 9, minor accounts default AI processing to false unless explicitly enabled
          granted: input.isAdultConfirmed ? Boolean(input.aiConsent) : false,
          mechanism: consentMechanism,
          userAgent: input.userAgent?.slice(0, 500),
          ipAddress: input.ipAddress?.slice(0, 100),
        },
      });

      return user;
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
  } catch (err) {
    if (
      err instanceof Prisma.PrismaClientKnownRequestError &&
      ['P2002', 'P2034'].includes(err.code)
    ) {
      throw new ConflictError(
        err.code === 'P2002'
          ? 'That username is already taken. Please choose another.'
          : 'Registration conflicted with another request. Please try again.',
      );
    }
    throw err;
  }

  return {
    user: toAuthUser(created),
    rawToken,
    csrfToken,
    expiresAt,
    recoveryCode,
  };
}

export async function verifyLegacyCredentials(input: {
  username: string;
  password: string;
  allowedUserIds?: readonly string[];
}) {
  const usernameLower = input.username.trim().toLowerCase();

  const user = await prisma.user.findUnique({
    where: { usernameLower },
    select: {
      id: true,
      name: true,
      course: true,
      department: true,
      username: true,
      passwordHash: true,
      clerkUserId: true,
      authProvider: true,
      role: true,
      status: true,
      createdAt: true,
      updatedAt: true,
    },
  });

  const eligible = user && (!input.allowedUserIds || input.allowedUserIds.includes(user.id)) ? user : null;
  const hashToCheck = eligible?.passwordHash ?? (await getDummyArgon2Hash());
  const isValid = await verifySecretArgon2id(input.password, hashToCheck);

  if (!user || !eligible || !user.passwordHash || !isValid) {
    throw new UnauthorizedError('Invalid username or password');
  }

  if (user.status === 'SUSPENDED') {
    throw new ForbiddenError(
      'This account has been suspended by an administrator.',
      'ACCOUNT_SUSPENDED',
    );
  }

  if (needsSecretRehash(user.passwordHash)) {
    const upgradedPasswordHash = await hashSecretArgon2id(input.password);
    // Guard against overwriting a password changed concurrently during verification.
    await prisma.user.updateMany({
      where: { id: user.id, passwordHash: user.passwordHash },
      data: { passwordHash: upgradedPasswordHash },
    });
  }

  return user;
}

export async function loginUser(input: {
  username: string;
  password: string;
  allowedUserIds?: readonly string[];
  userAgent?: string;
  ipAddress?: string;
}) {
  const user = await verifyLegacyCredentials({
    username: input.username,
    password: input.password,
    allowedUserIds: input.allowedUserIds,
  });

  const rawToken = generateOpaqueToken(32);
  const tokenHash = hashSessionToken(rawToken);
  const csrfToken = generateOpaqueToken(24);
  const expiresAt = buildSessionExpiry();
  const now = new Date();

  await prisma.$transaction(async (tx) => {
    await createCappedSession(
      tx,
      {
        userId: user.id,
        tokenHash,
        csrfToken,
        userAgent: input.userAgent,
        ipAddress: input.ipAddress,
        expiresAt,
      },
      now,
    );
  });

  await prisma.user
    .update({
      where: { id: user.id },
      data: { lastActiveAt: now },
    })
    .catch(() => {});

  if (user.role === 'ADMIN') {
    await recordAdminAuditLog({
      actorId: user.id,
      action: 'ADMIN_LOGIN',
      targetType: 'User',
      targetId: user.id,
      metadata: { username: user.username },
      ipAddress: input.ipAddress ?? null,
    });
  }

  return {
    user: toAuthUser(user),
    rawToken,
    csrfToken,
    expiresAt,
  };
}

export async function logoutSession(
  sessionId: string,
  meta?: { actorId?: string; role?: 'USER' | 'ADMIN'; ipAddress?: string | null },
): Promise<void> {
  await prisma.session.update({
    where: { id: sessionId },
    data: { revokedAt: new Date() },
  });

  if (meta?.role === 'ADMIN' && meta.actorId) {
    await recordAdminAuditLog({
      actorId: meta.actorId,
      action: 'ADMIN_LOGOUT',
      targetType: 'User',
      targetId: meta.actorId,
      ipAddress: meta.ipAddress ?? null,
    });
  }
}

export async function changePassword(input: {
  userId: string;
  currentSessionId: string;
  currentPassword: string;
  newPassword: string;
}): Promise<void> {
  const user = await prisma.user.findUnique({
    where: { id: input.userId },
    select: { id: true, passwordHash: true, authProvider: true },
  });

  if (!user) {
    throw new UnauthorizedError('Account not found');
  }

  if (!user.passwordHash) {
    throw new AppError(
      'This account uses OAuth sign-in and does not have a RoadCode password to change.',
      400,
      'PASSWORD_AUTH_NOT_ENABLED',
    );
  }

  if (!(await verifySecretArgon2id(input.currentPassword, user.passwordHash))) {
    throw new UnauthorizedError('Current password is incorrect');
  }

  const newPasswordHash = await hashSecretArgon2id(input.newPassword);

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
  requireClerkVerification?: boolean;
  allowedUserIds?: readonly string[];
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

  if (!user || (input.allowedUserIds && !input.allowedUserIds.includes(user.id)) ||
      !user.passwordHash || user.recoveryCodes.length === 0) {
    // Perform dummy hash verify to keep timing uniform
    await verifySecretArgon2id(normalizedCode, await getDummyArgon2Hash());
    throw new UnauthorizedError('Invalid username or recovery code');
  }

  let matchedCodeId: string | null = null;
  for (const rc of user.recoveryCodes) {
    if (await verifySecretArgon2id(normalizedCode, rc.codeHash)) {
      matchedCodeId = rc.id;
      break;
    }
  }

  if (!matchedCodeId) {
    throw new UnauthorizedError('Invalid username or recovery code');
  }

  if (user.status === 'SUSPENDED') {
    throw new ForbiddenError(
      'This account has been suspended by an administrator.',
      'ACCOUNT_SUSPENDED',
    );
  }

  const newRecoveryCode = generateRecoveryCode();
  const [newPasswordHash, newRecoveryCodeHash] = await Promise.all([
    hashSecretArgon2id(input.newPassword),
    hashSecretArgon2id(newRecoveryCode),
  ]);
  const session = input.requireClerkVerification
    ? null
    : {
        rawToken: generateOpaqueToken(32),
        csrfToken: generateOpaqueToken(24),
        expiresAt: buildSessionExpiry(),
      };

  await prisma.$transaction(async (tx) => {
    const consumed = await tx.recoveryCode.updateMany({
      where: { id: matchedCodeId!, usedAt: null },
      data: { usedAt: new Date() },
    });
    if (consumed.count !== 1) {
      throw new UnauthorizedError('Invalid username or recovery code');
    }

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

    await tx.authChallenge.updateMany({
      where: { userId: user.id, consumedAt: null },
      data: { consumedAt: new Date() },
    });

    if (session) {
      await tx.session.create({
        data: {
          userId: user.id,
          tokenHash: hashSessionToken(session.rawToken),
          csrfToken: session.csrfToken,
          userAgent: input.userAgent?.slice(0, 500),
          ipAddress: input.ipAddress?.slice(0, 100),
          expiresAt: session.expiresAt,
        },
      });
    }
  });

  return {
    user: toAuthUser(user),
    session,
    newRecoveryCode,
  };
}
