import crypto from 'node:crypto';
import { Prisma } from '@prisma/client';
import { DPDP_NOTICE_VERSION, type AuthProvider, type AuthUser, type ClerkOnboardingInput } from '@roadcode/shared';
import { env } from '../config/env.js';
import { prisma } from '../db/prisma.js';
import {
  generateOpaqueToken,
  hashSecretArgon2id,
  hashSessionToken,
  verifySecretArgon2id,
} from '../utils/crypto.js';
import {
  AppError,
  ConflictError,
  ForbiddenError,
  UnauthorizedError,
} from '../utils/errors.js';
import { RESERVED_CURATOR_USERNAME } from '../utils/quotas.js';
import { recordAdminAuditLog } from './admin/audit.service.js';
import { type VerifiedClerkToken } from './clerk.service.js';
import { consumeParentalConsentToken } from './privacy.service.js';

export const PREAUTH_COOKIE_NAME = 'roadcode_preauth';
export const PREAUTH_BIND_COOKIE_NAME = 'roadcode_preauth_bind';
const CHALLENGE_TTL_MS = 10 * 60 * 1000; // 10 minutes
const MAX_CHALLENGE_ATTEMPTS = 5;

let dummyHashPromise: Promise<string> | null = null;
function getDummyHash(): Promise<string> {
  if (!dummyHashPromise) {
    dummyHashPromise = hashSecretArgon2id('RoadcodeDummyPassword!99');
  }
  return dummyHashPromise;
}

function buildSessionExpiry(): Date {
  const expiresAt = new Date();
  expiresAt.setDate(expiresAt.getDate() + env.sessionTtlDays);
  return expiresAt;
}

function safeEqualHex(a: string, b: string): boolean {
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

function toAuthUser(user: {
  id: string;
  name?: string | null;
  course?: string | null;
  department?: string | null;
  username: string;
  role?: 'USER' | 'ADMIN' | string | null;
  status?: 'ACTIVE' | 'SUSPENDED' | string | null;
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
    role: (user.role ?? 'USER') as 'USER' | 'ADMIN',
    status: (user.status ?? 'ACTIVE') as 'ACTIVE' | 'SUSPENDED',
    authProvider: (user.authProvider ?? 'LEGACY') as AuthProvider,
    clerkLinked: Boolean(user.clerkUserId),
    hasPassword: Boolean(user.passwordHash),
    createdAt: user.createdAt.toISOString(),
    updatedAt: user.updatedAt.toISOString(),
  };
}

export async function recordSecurityAuditEvent(
  input: {
    userId?: string | null;
    eventType: string;
    clerkUserId?: string | null;
    ipAddress?: string | null;
    userAgent?: string | null;
    metadata?: Record<string, unknown>;
  },
  tx?: Prisma.TransactionClient,
): Promise<void> {
  const client = tx ?? prisma;
  const model = (client as unknown as { securityAuditEvent?: typeof prisma.securityAuditEvent })
    .securityAuditEvent;
  if (!model || typeof model.create !== 'function') return;

  try {
    await model.create({
      data: {
        userId: input.userId ?? null,
        eventType: input.eventType.slice(0, 64),
        clerkUserId: input.clerkUserId ? input.clerkUserId.slice(0, 128) : null,
        ipAddress: input.ipAddress ? input.ipAddress.slice(0, 100) : null,
        userAgent: input.userAgent ? input.userAgent.slice(0, 500) : null,
        metadata: (input.metadata ?? {}) as Prisma.InputJsonValue,
      },
    });
  } catch {
    if (tx) throw new Error('Failed to record security audit event');
  }
}

export async function createPreAuthChallenge(input: {
  userId: string;
  purpose?: 'LEGACY_CLERK_VERIFY' | 'CLERK_LINK_EXISTING' | 'SENSITIVE_REAUTH';
  ipAddress?: string;
  userAgent?: string;
}) {
  const purpose = input.purpose ?? 'LEGACY_CLERK_VERIFY';
  const rawChallenge = generateOpaqueToken(32);
  const browserNonce = generateOpaqueToken(24);
  const tokenHash = hashSessionToken(rawChallenge);
  const browserBindingHash = hashSessionToken(browserNonce);
  const expiresAt = new Date(Date.now() + CHALLENGE_TTL_MS);

  await prisma.$transaction(async (tx) => {
    // Invalidate prior pending challenges for this user & purpose
    await tx.authChallenge.updateMany({
      where: {
        userId: input.userId,
        purpose,
        consumedAt: null,
      },
      data: { consumedAt: new Date() },
    });

    await tx.authChallenge.create({
      data: {
        tokenHash,
        userId: input.userId,
        browserBindingHash,
        purpose,
        expiresAt,
        ipAddress: input.ipAddress?.slice(0, 100),
        userAgent: input.userAgent?.slice(0, 500),
      },
    });

    await recordSecurityAuditEvent(
      {
        userId: input.userId,
        eventType: 'LEGACY_CHALLENGE_CREATED',
        ipAddress: input.ipAddress ?? null,
        userAgent: input.userAgent ?? null,
        metadata: { purpose },
      },
      tx,
    );
  });

  return { rawChallenge, browserNonce, expiresAt };
}

export async function cancelPreAuthChallenge(rawChallenge?: string | null): Promise<void> {
  if (!rawChallenge) return;
  const tokenHash = hashSessionToken(rawChallenge);
  await prisma.authChallenge
    .updateMany({
      where: { tokenHash, consumedAt: null },
      data: { consumedAt: new Date() },
    })
    .catch(() => {});
}

export async function verifyLegacyChallengeAndIssueSession(input: {
  rawChallenge?: string | null;
  browserNonce?: string | null;
  verifiedClerk: VerifiedClerkToken;
  ipAddress?: string;
  userAgent?: string;
}) {
  if (!input.rawChallenge || !input.browserNonce) {
    throw new UnauthorizedError('Missing verification challenge. Please sign in again.');
  }

  const tokenHash = hashSessionToken(input.rawChallenge);
  const browserBindingHash = hashSessionToken(input.browserNonce);
  const now = new Date();

  const challenge = await prisma.authChallenge.findUnique({
    where: { tokenHash },
  });

  if (!challenge || challenge.consumedAt || challenge.expiresAt <= now) {
    throw new UnauthorizedError('Verification challenge expired or already used. Please sign in again.');
  }

  if (challenge.failedAttempts >= MAX_CHALLENGE_ATTEMPTS) {
    await prisma.authChallenge.updateMany({
      where: { id: challenge.id, consumedAt: null },
      data: { consumedAt: now },
    });
    throw new ForbiddenError(
      'Too many failed verification attempts. Please start sign-in again.',
      'CHALLENGE_LOCKED',
    );
  }

  if (!safeEqualHex(challenge.browserBindingHash, browserBindingHash)) {
    await prisma.authChallenge.update({
      where: { id: challenge.id },
      data: { failedAttempts: { increment: 1 } },
    });
    await recordSecurityAuditEvent({
      userId: challenge.userId,
      eventType: 'LEGACY_CHALLENGE_FAILED',
      clerkUserId: input.verifiedClerk.clerkUserId,
      ipAddress: input.ipAddress ?? null,
      userAgent: input.userAgent ?? null,
      metadata: { reason: 'browser_binding_mismatch' },
    });
    throw new UnauthorizedError('Verification challenge does not match this browser session.');
  }

  const rawToken = generateOpaqueToken(32);
  const sessionTokenHash = hashSessionToken(rawToken);
  const csrfToken = generateOpaqueToken(24);
  const expiresAt = buildSessionExpiry();

  const result = await prisma.$transaction(async (tx) => {
    const user = await tx.user.findUnique({
      where: { id: challenge.userId },
      select: {
        id: true,
        name: true,
        course: true,
        department: true,
        username: true,
        role: true,
        status: true,
        passwordHash: true,
        clerkUserId: true,
        authProvider: true,
        createdAt: true,
        updatedAt: true,
      },
    });

    if (!user) {
      throw new UnauthorizedError('Account not found.');
    }

    if (user.status === 'SUSPENDED') {
      await tx.authChallenge.updateMany({
        where: { id: challenge.id, consumedAt: null },
        data: { consumedAt: now },
      });
      throw new ForbiddenError(
        'This account has been suspended by an administrator.',
        'ACCOUNT_SUSPENDED',
      );
    }

    let linkedNow = false;

    if (!user.clerkUserId) {
      // Ensure this Clerk identity isn't already linked to a different RoadCode account
      const existingOwner = await tx.user.findUnique({
        where: { clerkUserId: input.verifiedClerk.clerkUserId },
        select: { id: true },
      });
      if (existingOwner && existingOwner.id !== user.id) {
        await tx.authChallenge.update({
          where: { id: challenge.id },
          data: { failedAttempts: { increment: 1 } },
        });
        await recordSecurityAuditEvent(
          {
            userId: user.id,
            eventType: 'CLERK_LINK_MISMATCH',
            clerkUserId: input.verifiedClerk.clerkUserId,
            ipAddress: input.ipAddress ?? null,
            userAgent: input.userAgent ?? null,
            metadata: { reason: 'clerk_id_already_linked_elsewhere' },
          },
          tx,
        );
        throw new ConflictError(
          'This Clerk identity is already linked to a different RoadCode account.',
        );
      }

      // Atomic first-time link: fails if a concurrent request already linked this user
      const linked = await tx.user.updateMany({
        where: { id: user.id, clerkUserId: null },
        data: {
          clerkUserId: input.verifiedClerk.clerkUserId,
          clerkLinkedAt: now,
          authProvider: user.passwordHash ? 'LEGACY_LINKED' : 'CLERK',
        },
      });
      if (linked.count !== 1) {
        throw new ConflictError('Account link state changed concurrently. Please try again.');
      }
      linkedNow = true;
    } else if (user.clerkUserId !== input.verifiedClerk.clerkUserId) {
      await tx.authChallenge.update({
        where: { id: challenge.id },
        data: { failedAttempts: { increment: 1 } },
      });
      await recordSecurityAuditEvent(
        {
          userId: user.id,
          eventType: 'CLERK_LINK_MISMATCH',
          clerkUserId: input.verifiedClerk.clerkUserId,
          ipAddress: input.ipAddress ?? null,
          userAgent: input.userAgent ?? null,
          metadata: { reason: 'different_clerk_identity' },
        },
        tx,
      );
      throw new ForbiddenError(
        'This RoadCode account is linked to a different verified account. Please sign in with the matching provider.',
        'CLERK_IDENTITY_MISMATCH',
      );
    }

    // Consume the challenge atomically to prevent replay
    const consumed = await tx.authChallenge.updateMany({
      where: {
        id: challenge.id,
        consumedAt: null,
        expiresAt: { gt: now },
      },
      data: {
        consumedAt: now,
        clerkUserId: input.verifiedClerk.clerkUserId,
      },
    });

    if (consumed.count !== 1) {
      throw new UnauthorizedError('Verification challenge already used or expired.');
    }

    await tx.session.create({
      data: {
        userId: user.id,
        tokenHash: sessionTokenHash,
        csrfToken,
        clerkUserId: input.verifiedClerk.clerkUserId,
        clerkSessionId: input.verifiedClerk.clerkSessionId,
        authMethod: 'LEGACY_CLERK',
        userAgent: input.userAgent?.slice(0, 500),
        ipAddress: input.ipAddress?.slice(0, 100),
        expiresAt,
      },
    });

    await tx.user.update({
      where: { id: user.id },
      data: { lastActiveAt: now },
    });

    await recordSecurityAuditEvent(
      {
        userId: user.id,
        eventType: linkedNow ? 'CLERK_ACCOUNT_LINKED' : 'CLERK_LEGACY_LOGIN_VERIFIED',
        clerkUserId: input.verifiedClerk.clerkUserId,
        ipAddress: input.ipAddress ?? null,
        userAgent: input.userAgent ?? null,
        metadata: { linkedNow },
      },
      tx,
    );

    return {
      user: toAuthUser({
        ...user,
        clerkUserId: input.verifiedClerk.clerkUserId,
        authProvider: linkedNow ? (user.passwordHash ? 'LEGACY_LINKED' : 'CLERK') : user.authProvider,
      }),
      linkedNow,
    };
  }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });

  if (result.user.role === 'ADMIN') {
    await recordAdminAuditLog({
      actorId: result.user.id,
      action: 'ADMIN_LOGIN',
      targetType: 'User',
      targetId: result.user.id,
      metadata: { username: result.user.username, method: 'LEGACY_CLERK' },
      ipAddress: input.ipAddress ?? null,
    });
  }

  return {
    user: result.user,
    linkedNow: result.linkedNow,
    rawToken,
    csrfToken,
    expiresAt,
  };
}

export async function loginWithClerkSession(input: {
  verifiedClerk: VerifiedClerkToken;
  ipAddress?: string;
  userAgent?: string;
}) {
  const user = await prisma.user.findUnique({
    where: { clerkUserId: input.verifiedClerk.clerkUserId },
    select: {
      id: true,
      name: true,
      course: true,
      department: true,
      username: true,
      role: true,
      status: true,
      passwordHash: true,
      clerkUserId: true,
      authProvider: true,
      createdAt: true,
      updatedAt: true,
    },
  });

  if (!user) {
    return { status: 'ONBOARDING_REQUIRED' as const };
  }

  if (user.status === 'SUSPENDED') {
    throw new ForbiddenError(
      'This account has been suspended by an administrator.',
      'ACCOUNT_SUSPENDED',
    );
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
      clerkUserId: input.verifiedClerk.clerkUserId,
      clerkSessionId: input.verifiedClerk.clerkSessionId,
      authMethod: 'CLERK_OAUTH',
      userAgent: input.userAgent?.slice(0, 500),
      ipAddress: input.ipAddress?.slice(0, 100),
      expiresAt,
    },
  });

  await prisma.user
    .update({
      where: { id: user.id },
      data: { lastActiveAt: new Date() },
    })
    .catch(() => {});

  await recordSecurityAuditEvent({
    userId: user.id,
    eventType: 'CLERK_OAUTH_LOGIN',
    clerkUserId: input.verifiedClerk.clerkUserId,
    ipAddress: input.ipAddress ?? null,
    userAgent: input.userAgent ?? null,
  });

  if (user.role === 'ADMIN') {
    await recordAdminAuditLog({
      actorId: user.id,
      action: 'ADMIN_LOGIN',
      targetType: 'User',
      targetId: user.id,
      metadata: { username: user.username, method: 'CLERK_OAUTH' },
      ipAddress: input.ipAddress ?? null,
    });
  }

  return {
    status: 'AUTHENTICATED' as const,
    user: toAuthUser(user),
    rawToken,
    csrfToken,
    expiresAt,
  };
}

export async function linkExistingAccountWithClerk(input: {
  verifiedClerk: VerifiedClerkToken;
  username: string;
  password: string;
  ipAddress?: string;
  userAgent?: string;
}) {
  const usernameLower = input.username.trim().toLowerCase();

  // Check if this Clerk user is already linked to any account
  const alreadyLinked = await prisma.user.findUnique({
    where: { clerkUserId: input.verifiedClerk.clerkUserId },
    select: { id: true },
  });
  if (alreadyLinked) {
    throw new ConflictError(
      'This verified account is already linked to an existing RoadCode account.',
    );
  }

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

  const hashToCheck = user?.passwordHash ?? (await getDummyHash());
  const passwordValid = await verifySecretArgon2id(input.password, hashToCheck);

  if (!user || !user.passwordHash || !passwordValid) {
    throw new UnauthorizedError('Invalid username or password');
  }

  if (user.status === 'SUSPENDED') {
    throw new ForbiddenError(
      'This account has been suspended by an administrator.',
      'ACCOUNT_SUSPENDED',
    );
  }

  if (user.clerkUserId && user.clerkUserId !== input.verifiedClerk.clerkUserId) {
    await recordSecurityAuditEvent({
      userId: user.id,
      eventType: 'CLERK_LINK_MISMATCH',
      clerkUserId: input.verifiedClerk.clerkUserId,
      ipAddress: input.ipAddress ?? null,
      userAgent: input.userAgent ?? null,
      metadata: { reason: 'existing_account_linked_to_other_clerk' },
    });
    throw new ForbiddenError(
      'This RoadCode account is already linked to a different verified account.',
      'CLERK_IDENTITY_MISMATCH',
    );
  }

  const rawToken = generateOpaqueToken(32);
  const tokenHash = hashSessionToken(rawToken);
  const csrfToken = generateOpaqueToken(24);
  const expiresAt = buildSessionExpiry();
  const now = new Date();

  await prisma.$transaction(async (tx) => {
    const linked = await tx.user.updateMany({
      where: { id: user.id, clerkUserId: null },
      data: {
        clerkUserId: input.verifiedClerk.clerkUserId,
        clerkLinkedAt: now,
        authProvider: 'LEGACY_LINKED',
      },
    });
    if (linked.count !== 1) {
      throw new ConflictError(
        'This RoadCode account was already linked concurrently. Please try signing in.',
      );
    }

    await tx.session.create({
      data: {
        userId: user.id,
        tokenHash,
        csrfToken,
        clerkUserId: input.verifiedClerk.clerkUserId,
        clerkSessionId: input.verifiedClerk.clerkSessionId,
        authMethod: 'LEGACY_CLERK',
        userAgent: input.userAgent?.slice(0, 500),
        ipAddress: input.ipAddress?.slice(0, 100),
        expiresAt,
      },
    });

    await recordSecurityAuditEvent(
      {
        userId: user.id,
        eventType: 'CLERK_ACCOUNT_LINKED',
        clerkUserId: input.verifiedClerk.clerkUserId,
        ipAddress: input.ipAddress ?? null,
        userAgent: input.userAgent ?? null,
        metadata: { flow: 'link_existing_from_oauth' },
      },
      tx,
    );
  }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });

  return {
    user: toAuthUser({
      ...user,
      clerkUserId: input.verifiedClerk.clerkUserId,
      authProvider: 'LEGACY_LINKED',
    }),
    rawToken,
    csrfToken,
    expiresAt,
  };
}

export async function completeClerkOnboarding(input: {
  verifiedClerk: VerifiedClerkToken;
  data: ClerkOnboardingInput;
  ipAddress?: string;
  userAgent?: string;
}) {
  // Idempotency: if this Clerk user already completed onboarding (e.g. network retry), sign them in.
  const existingForClerk = await prisma.user.findUnique({
    where: { clerkUserId: input.verifiedClerk.clerkUserId },
    select: {
      id: true,
      name: true,
      course: true,
      department: true,
      username: true,
      role: true,
      status: true,
      passwordHash: true,
      clerkUserId: true,
      authProvider: true,
      createdAt: true,
      updatedAt: true,
    },
  });

  if (existingForClerk) {
    if (existingForClerk.status === 'SUSPENDED') {
      throw new ForbiddenError(
        'This account has been suspended by an administrator.',
        'ACCOUNT_SUSPENDED',
      );
    }
    const rawToken = generateOpaqueToken(32);
    const csrfToken = generateOpaqueToken(24);
    const expiresAt = buildSessionExpiry();
    await prisma.session.create({
      data: {
        userId: existingForClerk.id,
        tokenHash: hashSessionToken(rawToken),
        csrfToken,
        clerkUserId: input.verifiedClerk.clerkUserId,
        clerkSessionId: input.verifiedClerk.clerkSessionId,
        authMethod: 'CLERK_OAUTH',
        userAgent: input.userAgent?.slice(0, 500),
        ipAddress: input.ipAddress?.slice(0, 100),
        expiresAt,
      },
    });
    return {
      user: toAuthUser(existingForClerk),
      rawToken,
      csrfToken,
      expiresAt,
      created: false,
    };
  }

  const name = (input.data.name ?? '').trim();
  const course = (input.data.course ?? '').trim();
  const department = (input.data.department ?? '').trim();
  const username = input.data.username.trim();
  const usernameLower = username.toLowerCase();

  if (usernameLower === RESERVED_CURATOR_USERNAME) {
    throw new ConflictError('That username is reserved.');
  }

  if (input.data.consentAccepted !== true) {
    throw new ForbiddenError(
      'Core account consent is required to create an account.',
      'CONSENT_REQUIRED',
    );
  }

  const hasParentalToken = Boolean(input.data.parentalConsentToken);
  const isMinor = input.data.isAdultConfirmed === false || hasParentalToken;
  const ageAttestation: 'ADULT' | 'MINOR' | null = isMinor
    ? 'MINOR'
    : input.data.isAdultConfirmed === true
      ? 'ADULT'
      : null;

  let consentMechanism = 'clerk_onboarding_checkbox_submit';
  if (isMinor) {
    if (!input.data.parentalConsentToken) {
      throw new ForbiddenError(
        'Verifiable parental consent from a registered adult guardian is required for users under 18 (DPDP Act Section 9).',
        'PARENTAL_CONSENT_REQUIRED',
      );
    }
    consentMechanism = 'verifiable_parental_consent_token';
  }

  const usernameTaken = await prisma.user.findUnique({
    where: { usernameLower },
    select: { id: true },
  });
  if (usernameTaken) {
    throw new ConflictError('That username is already taken. Please choose another.');
  }

  const rawToken = generateOpaqueToken(32);
  const tokenHash = hashSessionToken(rawToken);
  const csrfToken = generateOpaqueToken(24);
  const expiresAt = buildSessionExpiry();
  const now = new Date();

  try {
    const createdUser = await prisma.$transaction(async (tx) => {
      if (isMinor && input.data.parentalConsentToken) {
        await consumeParentalConsentToken(tx, input.data.parentalConsentToken, usernameLower);
      }

      const user = await tx.user.create({
        data: {
          name,
          course,
          department,
          username,
          usernameLower,
          passwordHash: null,
          clerkUserId: input.verifiedClerk.clerkUserId,
          clerkLinkedAt: now,
          authProvider: 'CLERK',
          ageAttestation,
          // Default role MUST always be USER — never infer ADMIN from OAuth or client metadata
          role: 'USER',
          status: 'ACTIVE',
          lastActiveAt: now,
        },
        select: {
          id: true,
          name: true,
          course: true,
          department: true,
          username: true,
          role: true,
          status: true,
          passwordHash: true,
          clerkUserId: true,
          authProvider: true,
          createdAt: true,
          updatedAt: true,
        },
      });

      await tx.userPreferences.create({
        data: { userId: user.id },
      });

      await tx.session.create({
        data: {
          userId: user.id,
          tokenHash,
          csrfToken,
          clerkUserId: input.verifiedClerk.clerkUserId,
          clerkSessionId: input.verifiedClerk.clerkSessionId,
          authMethod: 'CLERK_OAUTH',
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
          // Under DPDP Section 9, minor accounts default AI processing to false
          granted: isMinor ? false : Boolean(input.data.aiConsent),
          mechanism: consentMechanism,
          userAgent: input.userAgent?.slice(0, 500),
          ipAddress: input.ipAddress?.slice(0, 100),
        },
      });

      await recordSecurityAuditEvent(
        {
          userId: user.id,
          eventType: 'CLERK_OAUTH_SIGNUP',
          clerkUserId: input.verifiedClerk.clerkUserId,
          ipAddress: input.ipAddress ?? null,
          userAgent: input.userAgent ?? null,
          metadata: { ageAttestation },
        },
        tx,
      );

      return user;
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });

    return {
      user: toAuthUser(createdUser),
      rawToken,
      csrfToken,
      expiresAt,
      created: true,
    };
  } catch (err) {
    // Handle concurrent signup race condition gracefully
    if (
      err instanceof Prisma.PrismaClientKnownRequestError &&
      err.code === 'P2002'
    ) {
      const target = String((err.meta as { target?: unknown } | undefined)?.target ?? '');
      if (target.includes('clerkUserId')) {
        const raced = await prisma.user.findUnique({
          where: { clerkUserId: input.verifiedClerk.clerkUserId },
          select: {
            id: true,
            name: true,
            course: true,
            department: true,
            username: true,
            role: true,
            status: true,
            passwordHash: true,
            clerkUserId: true,
            authProvider: true,
            createdAt: true,
            updatedAt: true,
          },
        });
        if (raced && raced.status === 'ACTIVE') {
          await prisma.session.create({
            data: {
              userId: raced.id,
              tokenHash,
              csrfToken,
              clerkUserId: input.verifiedClerk.clerkUserId,
              clerkSessionId: input.verifiedClerk.clerkSessionId,
              authMethod: 'CLERK_OAUTH',
              userAgent: input.userAgent?.slice(0, 500),
              ipAddress: input.ipAddress?.slice(0, 100),
              expiresAt,
            },
          });
          return {
            user: toAuthUser(raced),
            rawToken,
            csrfToken,
            expiresAt,
            created: false,
          };
        }
      }
      throw new ConflictError('That username or account is already registered.');
    }
    throw err;
  }
}

export async function unlinkClerkAccount(input: {
  userId: string;
  currentPassword: string;
  ipAddress?: string;
  userAgent?: string;
}): Promise<void> {
  const user = await prisma.user.findUnique({
    where: { id: input.userId },
    select: { id: true, passwordHash: true, clerkUserId: true },
  });

  if (!user || !user.clerkUserId) {
    throw new AppError('No Clerk account is currently linked.', 400, 'CLERK_NOT_LINKED');
  }

  if (!user.passwordHash) {
    throw new AppError(
      'OAuth-only accounts cannot unlink Clerk because no RoadCode password is set.',
      400,
      'PASSWORD_AUTH_NOT_ENABLED',
    );
  }

  if (!(await verifySecretArgon2id(input.currentPassword, user.passwordHash))) {
    throw new UnauthorizedError('Current password is incorrect');
  }

  await prisma.$transaction(async (tx) => {
    await tx.user.update({
      where: { id: user.id },
      data: {
        clerkUserId: null,
        clerkLinkedAt: null,
        authProvider: 'LEGACY',
      },
    });

    await tx.session.updateMany({
      where: {
        userId: user.id,
        clerkUserId: user.clerkUserId,
        revokedAt: null,
      },
      data: { revokedAt: new Date() },
    });

    await recordSecurityAuditEvent(
      {
        userId: user.id,
        eventType: 'CLERK_ACCOUNT_UNLINKED',
        clerkUserId: user.clerkUserId,
        ipAddress: input.ipAddress ?? null,
        userAgent: input.userAgent ?? null,
      },
      tx,
    );
  });
}

export async function processClerkWebhookEvent(input: {
  eventId: string;
  eventType: string;
  data: Record<string, unknown>;
}): Promise<{ processed: boolean; duplicate?: boolean }> {
  const existing = await prisma.clerkWebhookEvent.findUnique({
    where: { eventId: input.eventId },
    select: { eventId: true },
  });
  if (existing) {
    return { processed: false, duplicate: true };
  }

  const now = new Date();
  await prisma.$transaction(async (tx) => {
    await tx.clerkWebhookEvent.create({
      data: {
        eventId: input.eventId,
        eventType: input.eventType.slice(0, 80),
        processedAt: now,
      },
    });

    // Only handle lifecycle revocations — NEVER grant access or modify roles from webhooks.
    if (
      input.eventType === 'session.revoked' ||
      input.eventType === 'session.ended' ||
      input.eventType === 'session.removed'
    ) {
      const clerkSessionId = typeof input.data.id === 'string' ? input.data.id : null;
      if (clerkSessionId) {
        const updated = await tx.session.updateMany({
          where: { clerkSessionId, revokedAt: null },
          data: { revokedAt: now },
        });
        await recordSecurityAuditEvent(
          {
            eventType: 'CLERK_WEBHOOK_SESSION_REVOKED',
            clerkUserId: typeof input.data.user_id === 'string' ? input.data.user_id : null,
            metadata: { clerkSessionId, revokedCount: updated.count, webhookType: input.eventType },
          },
          tx,
        );
      }
    } else if (input.eventType === 'user.deleted') {
      const clerkUserId = typeof input.data.id === 'string' ? input.data.id : null;
      if (clerkUserId) {
        const user = await tx.user.findUnique({
          where: { clerkUserId },
          select: { id: true },
        });
        if (user) {
          await tx.session.updateMany({
            where: { userId: user.id, revokedAt: null },
            data: { revokedAt: now },
          });
          await recordSecurityAuditEvent(
            {
              userId: user.id,
              eventType: 'CLERK_WEBHOOK_USER_DELETED',
              clerkUserId,
              metadata: { action: 'sessions_revoked' },
            },
            tx,
          );
        }
      }
    }
  });

  return { processed: true };
}
