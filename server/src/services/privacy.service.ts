import { randomBytes } from "node:crypto";
import { Prisma } from '@prisma/client';
import {
  CONSENT_PURPOSES,
  DPDP_NOTICE_VERSION,
  PRIVACY_CONTACT,
  type ConsentPurpose,
  type CreateGrievanceInput,
  type EraseAccountInput,
  type UpdateConsentInput,
  type UpsertNomineeInput,
} from '@roadcode/shared';
import { prisma } from '../db/prisma.js';
import { generateOpaqueToken, hashSessionToken, verifySecretArgon2id } from '../utils/crypto.js';
import { AppError, ForbiddenError, NotFoundError, UnauthorizedError } from '../utils/errors.js';
import { assertAdministratorCanBeDeleted } from './admin/users.service.js';
import { deleteClerkUserIdentity } from './clerk.service.js';

export const GRIEVANCE_OFFICER = {
  name: PRIVACY_CONTACT.officerName,
  email: PRIVACY_CONTACT.email,
  address: `${PRIVACY_CONTACT.dataFiduciary}, ${PRIVACY_CONTACT.address}`,
  acknowledgementSlaHours: PRIVACY_CONTACT.acknowledgementSlaHours,
  resolutionSlaDays: PRIVACY_CONTACT.resolutionSlaDays,
};

export async function recordConsent(input: {
  userId: string;
  purpose: ConsentPurpose;
  granted: boolean;
  noticeVersion?: string;
  mechanism?: string;
  ipAddress?: string;
  userAgent?: string;
}) {
  return prisma.consentRecord.create({
    data: {
      userId: input.userId,
      purpose: input.purpose,
      granted: input.granted,
      noticeVersion: input.noticeVersion || DPDP_NOTICE_VERSION,
      mechanism: input.mechanism || 'settings_toggle',
      ipAddress: input.ipAddress?.slice(0, 100) ?? null,
      userAgent: input.userAgent?.slice(0, 500) ?? null,
    },
  });
}

export async function getConsentSummary(userId: string) {
  const orderBy = [{ createdAt: 'desc' }, { id: 'desc' }] as const;
  const [user, history, ...latestRecords] = await Promise.all([
    prisma.user.findUnique({ where: { id: userId }, select: { ageAttestation: true } }),
    prisma.consentRecord.findMany({ where: { userId }, orderBy: [...orderBy], take: 50 }),
    ...CONSENT_PURPOSES.map((purpose) =>
      prisma.consentRecord.findFirst({ where: { userId, purpose }, orderBy: [...orderBy] }),
    ),
  ]);

  const current: Record<ConsentPurpose, { granted: boolean; updatedAt: string | null; noticeVersion: string }> = {
    CORE_ACCOUNT: { granted: true, updatedAt: null, noticeVersion: DPDP_NOTICE_VERSION },
    AI_PROCESSING: { granted: false, updatedAt: null, noticeVersion: DPDP_NOTICE_VERSION },
    EXTERNAL_INTEGRATIONS: { granted: false, updatedAt: null, noticeVersion: DPDP_NOTICE_VERSION },
  };

  for (const purpose of CONSENT_PURPOSES) {
    const latest = latestRecords.find((r) => r?.purpose === purpose);
    if (latest) {
      current[purpose] = {
        granted: latest.granted,
        updatedAt: latest.createdAt instanceof Date ? latest.createdAt.toISOString() : String(latest.createdAt),
        noticeVersion: latest.noticeVersion,
      };
    }
  }

  return {
    noticeVersion: DPDP_NOTICE_VERSION,
    ageAttestation: user?.ageAttestation ?? null,
    current,
    history,
  };
}

export async function updateConsentPreference(
  userId: string,
  input: UpdateConsentInput,
  meta: { ipAddress?: string; userAgent?: string },
) {
  if (input.purpose === 'CORE_ACCOUNT' && !input.granted) {
    throw new AppError(
      'Core account consent cannot be withdrawn while the account remains active. Use permanent account erasure in Settings -> DPDP Rights.',
      400,
      'CORE_CONSENT_REQUIRED',
    );
  }

  if (input.purpose === 'AI_PROCESSING' && input.granted) {
    await assertNotMinor(userId);
  }

  await recordConsent({
    userId,
    purpose: input.purpose,
    granted: input.granted,
    noticeVersion: input.noticeVersion,
    mechanism: 'settings_toggle',
    ipAddress: meta.ipAddress,
    userAgent: meta.userAgent,
  });

  return getConsentSummary(userId);
}

export async function confirmAdultAge(userId: string) {
  const result = await prisma.user.updateMany({
    where: { id: userId, ageAttestation: null },
    data: { ageAttestation: 'ADULT', ageConfirmedAt: new Date() },
  });
  if (!result.count) {
    const user = await prisma.user.findUnique({ where: { id: userId }, select: { ageAttestation: true } });
    if (!user) throw new NotFoundError('Account not found');
    if (user.ageAttestation !== 'ADULT') {
      throw new ForbiddenError('This account cannot confirm its age through this flow.', 'AGE_CONFIRMATION_UNAVAILABLE');
    }
  }
  return getConsentSummary(userId);
}

export async function assertNotMinor(userId: string): Promise<void> {
  const user = await prisma.user.findUnique({ where: { id: userId }, select: { ageAttestation: true } });
  if (user?.ageAttestation === 'MINOR') {
    throw new ForbiddenError('AI processing is unavailable for minor accounts.', 'MINOR_AI_RESTRICTED');
  }
  if (user?.ageAttestation !== 'ADULT') {
    throw new ForbiddenError(
      'Age verification (18+ confirmation) is required before enabling AI processing.',
      'AGE_VERIFICATION_REQUIRED',
    );
  }
}

const PARENTAL_TOKEN_TTL_MS = 24 * 60 * 60 * 1000;

export async function issueParentalConsentToken(guardianUserId: string, minorUsername: string) {
  const guardian = await prisma.user.findUnique({
    where: { id: guardianUserId },
    select: { id: true, username: true, ageAttestation: true, status: true },
  });
  if (!guardian) throw new NotFoundError('Guardian account not found');
  if (guardian.ageAttestation !== 'ADULT' || guardian.status !== 'ACTIVE') {
    throw new ForbiddenError('An active account with an adult age attestation is required.', 'GUARDIAN_ADULT_REQUIRED');
  }

  const token = generateOpaqueToken(32);
  const expiresAt = new Date(Date.now() + PARENTAL_TOKEN_TTL_MS);
  await prisma.$transaction(async (tx) => {
    await tx.guardianConsentGrant.deleteMany({
      where: {
        guardianId: guardian.id,
        OR: [{ expiresAt: { lte: new Date() } }, { minorUsername: minorUsername.toLowerCase() }],
      },
    });
    await tx.guardianConsentGrant.create({
      data: {
        tokenHash: hashSessionToken(token),
        guardianId: guardian.id,
        minorUsername: minorUsername.toLowerCase(),
        expiresAt,
      },
    });
  }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
  return {
    parentalConsentToken: token,
    minorUsername,
    guardianUsername: guardian.username,
    expiresAt: expiresAt.toISOString(),
  };
}

export async function revokeParentalConsentTokens(guardianUserId: string) {
  await prisma.guardianConsentGrant.deleteMany({ where: { guardianId: guardianUserId, usedAt: null } });
}

export async function consumeParentalConsentToken(
  tx: Prisma.TransactionClient,
  token: string,
  usernameLower: string,
) {
  const now = new Date();
  const claimed = await tx.guardianConsentGrant.updateMany({
    where: {
      tokenHash: hashSessionToken(token),
      minorUsername: usernameLower,
      usedAt: null,
      expiresAt: { gt: now },
      guardian: { ageAttestation: 'ADULT', status: 'ACTIVE' },
    },
    data: { usedAt: now },
  });
  if (claimed.count !== 1) {
    throw new ForbiddenError('This guardian consent token is invalid, expired, or unavailable.', 'INVALID_PARENTAL_CONSENT');
  }
}

export async function exportUserData(userId: string) {
  const user = await prisma.user.findUnique({
    where: { id: userId },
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

  if (!user) {
    throw new NotFoundError('User account not found');
  }

  const [
    preferences,
    roadmaps,
    resources,
    roadmapAttachments,
    notes,
    studySessions,
    studyPlans,
    quizzes,
    quizAttempts,
    conversations,
    externalProfiles,
    consentRecords,
    dataNominee,
    grievanceTickets,
    aiUsageLogs,
    sessions,
    companyPacks,
    roadmapReactions,
    roadmapFeedback,
    guardianConsentGrants,
  ] = await Promise.all([
    prisma.userPreferences.findUnique({ where: { userId } }),
    prisma.roadmap.findMany({ where: { userId }, include: { sections: true, topics: true } }),
    prisma.resource.findMany({ where: { userId } }),
    prisma.roadmapAttachment.findMany({
      where: { userId },
      orderBy: { createdAt: 'desc' },
      select: {
        id: true,
        roadmapId: true,
        fileName: true,
        fileType: true,
        mimeType: true,
        sizeBytes: true,
        createdAt: true,
      },
    }),
    prisma.note.findMany({
      where: { userId },
      orderBy: { createdAt: 'desc' },
      select: {
        id: true,
        roadmapId: true,
        title: true,
        description: true,
        category: true,
        fileName: true,
        mimeType: true,
        sizeBytes: true,
        downloadCount: true,
        visibility: true,
        createdAt: true,
        updatedAt: true,
      },
    }),
    prisma.studySession.findMany({ where: { userId } }),
    prisma.studyPlan.findMany({ where: { userId }, include: { items: true } }),
    prisma.quiz.findMany({ where: { userId }, include: { questions: true } }),
    prisma.quizAttempt.findMany({ where: { userId } }),
    prisma.chatConversation.findMany({ where: { userId }, include: { messages: true } }),
    prisma.externalActivityProfile.findMany({ where: { userId } }),
    prisma.consentRecord.findMany({ where: { userId }, orderBy: { createdAt: 'desc' } }),
    prisma.dataNominee.findUnique({ where: { userId } }),
    prisma.grievanceTicket.findMany({ where: { userId }, orderBy: { createdAt: 'desc' } }),
    prisma.aIUsageLog.findMany({
      where: { userId },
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
        createdAt: true,
      },
    }),
    prisma.session.findMany({
      where: { userId },
      select: { ipAddress: true, userAgent: true, createdAt: true, expiresAt: true, revokedAt: true },
    }),
    prisma.companyPack.findMany({
      where: { userId },
      omit: { fileKey: true, fileUrl: true },
    }),
    prisma.roadmapReaction.findMany({ where: { userId } }),
    prisma.roadmapFeedback.findMany({ where: { userId } }),
    prisma.guardianConsentGrant.findMany({
      where: { guardianId: userId },
      select: { minorUsername: true, expiresAt: true, usedAt: true },
    }),
  ]);

  const exportedAttachments = roadmapAttachments.map((att) => ({
    id: att.id,
    roadmapId: att.roadmapId,
    fileName: att.fileName,
    fileType: att.fileType,
    mimeType: att.mimeType,
    sizeBytes: att.sizeBytes,
    createdAt: att.createdAt,
    downloadPath: `/api/v1/roadmaps/${att.roadmapId}/attachments/${att.id}/download`,
  }));

  return {
    exportedAt: new Date().toISOString(),
    exportVersion: '2.1',
    exclusions: ['Authentication secrets and token hashes', 'Uploaded file bytes', 'Internal administrative audit logs'],
    dpdpaSection: 'Section 11 — Right to Access Information about Personal Data',
    noticeVersion: DPDP_NOTICE_VERSION,
    dataFiduciary: GRIEVANCE_OFFICER,
    processingSummary: {
      purposes: [
        {
          purpose: 'CORE_ACCOUNT',
          basis: 'Consent (Sec 6) & User-requested service (Sec 7)',
          fields: [
            'name',
            'course',
            'department',
            'username',
            'passwordHash (excluded from export)',
            'session ipAddress/userAgent (tokens excluded)',
            'roadmaps, sections, topics, resources, roadmapAttachments (metadata), notes (metadata)',
          ],
        },
        {
          purpose: 'AI_PROCESSING',
          basis: 'Explicit Consent (Sec 6)',
          processor:
            'Google Gemini API & TinyFish Search API (Resource Finder; cross-border transfer disclosed under Sec 16)',
          fields: [
            'learningStyle',
            'prompts',
            'roadmap/topic context (Indian PII masked)',
            'resource search query & preferred resource types (Indian PII masked, sent to TinyFish Search API with Gemini fallback)',
            'aiUsageLogs',
          ],
        },
        {
          purpose: 'EXTERNAL_INTEGRATIONS',
          basis: 'Explicit Consent (Sec 6)',
          processor: 'GitHub & LeetCode Public Profile APIs',
          fields: ['public username', 'profileUrl', 'contribution stats'],
        },
      ],
      retentionPolicy:
        'Account and learning data are retained while your account is active and deleted from the application on account deletion, with remote uploaded files queued for deletion. Anonymized security, AI usage, and administrative audit rows have your user reference removed rather than deleted. If linked to Clerk, RoadCode attempts to delete your Clerk sign-in identity (Google/GitHub accounts are unaffected). Roadmap attachments can be downloaded through each attachment downloadPath while the account exists.',
    },
    personalData: {
      account: user,
      preferences,
      roadmaps,
      resources,
      roadmapAttachments: exportedAttachments,
      notes,
      studySessions,
      studyPlans,
      quizzes,
      quizAttempts,
      conversations,
      externalProfiles,
      consentRecords,
      dataNominee,
      grievanceTickets,
      aiUsageLogs,
      sessions,
      companyPacks,
      roadmapReactions,
      roadmapFeedback,
      guardianConsentGrants,
    },
  };
}

export async function getNominee(userId: string) {
  return prisma.dataNominee.findUnique({
    where: { userId },
  });
}

export async function upsertNominee(userId: string, input: UpsertNomineeInput) {
  return prisma.dataNominee.upsert({
    where: { userId },
    create: {
      userId,
      nomineeName: input.nomineeName,
      relationship: input.relationship,
      contactInfo: input.contactInfo,
      notes: input.notes ?? '',
    },
    update: {
      nomineeName: input.nomineeName,
      relationship: input.relationship,
      contactInfo: input.contactInfo,
      notes: input.notes ?? '',
    },
  });
}

export async function deleteNominee(userId: string) {
  const existing = await prisma.dataNominee.findUnique({ where: { userId } });
  if (!existing) return { deleted: false };
  await prisma.dataNominee.delete({ where: { userId } });
  return { deleted: true };
}

export async function listGrievances(userId: string) {
  const tickets = await prisma.grievanceTicket.findMany({
    where: { userId },
    orderBy: { createdAt: 'desc' },
  });
  return {
    officer: GRIEVANCE_OFFICER,
    tickets,
  };
}

export async function createGrievance(userId: string, input: CreateGrievanceInput) {
  const referenceCode = `DPDP-GRV-${randomBytes(4).toString('hex').toUpperCase()}`;
  const now = new Date();
  const resolutionDueAt = new Date(now.getTime() + GRIEVANCE_OFFICER.resolutionSlaDays * 24 * 60 * 60 * 1000);

  const ticket = await prisma.grievanceTicket.create({
    data: {
      userId,
      referenceCode,
      category: input.category,
      subject: input.subject,
      description: input.description,
      status: 'ACKNOWLEDGED',
      acknowledgedAt: now,
      resolutionDueAt,
    },
  });

  return {
    ticket,
    officer: GRIEVANCE_OFFICER,
    acknowledgementMessage: `Grievance ${referenceCode} acknowledged. Expected resolution by ${resolutionDueAt.toISOString().slice(0, 10)}.`,
  };
}

export async function eraseUserAccount(
  userId: string,
  input: EraseAccountInput,
  verifiedClerkUserId?: string | null,
) {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { id: true, passwordHash: true, clerkUserId: true, username: true },
  });

  if (!user) {
    throw new UnauthorizedError('Account not found');
  }

  if (input.reauthMethod === 'clerk' || (!user.passwordHash && verifiedClerkUserId)) {
    if (!user.clerkUserId || !verifiedClerkUserId || user.clerkUserId !== verifiedClerkUserId) {
      throw new UnauthorizedError('Verified Clerk reauthentication is required to delete your account');
    }
  } else if (!user.passwordHash) {
    throw new UnauthorizedError('Verified Clerk reauthentication is required for OAuth-only accounts');
  } else if (
    !input.currentPassword ||
    !(await verifySecretArgon2id(input.currentPassword, user.passwordHash))
  ) {
    throw new UnauthorizedError('Current password is incorrect');
  }

  const storageFilesQueuedForDeletion = await prisma.$transaction(async (tx) => {
    await assertAdministratorCanBeDeleted(tx, userId);

    const [notes, companyPacks, attachments] = await Promise.all([
      tx.note.findMany({ where: { userId }, select: { fileKey: true } }),
      tx.companyPack.findMany({ where: { userId }, select: { fileKey: true } }),
      tx.roadmapAttachment.findMany({
        where: { userId, fileKey: { not: null } },
        select: { fileKey: true },
      }),
    ]);

    const fileKeys = Array.from(
      new Set(
        [...notes, ...companyPacks, ...attachments]
          .map((row) => row.fileKey)
          .filter((key): key is string => typeof key === 'string' && key.length > 0),
      ),
    );

    if (fileKeys.length > 0) {
      await tx.storageCleanupJob.createMany({
        data: fileKeys.map((fileKey) => ({
          fileKey,
          action: 'DELETE',
          nextAttemptAt: new Date(),
        })),
        skipDuplicates: true,
      });
    }

    await tx.user.delete({ where: { id: userId } });
    return fileKeys.length;
  }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });

  const clerkIdentityStatus = user.clerkUserId
    ? await deleteClerkUserIdentity(user.clerkUserId)
    : 'not_linked';

  return {
    erased: true,
    erasedAt: new Date().toISOString(),
    scope: {
      roadcodeDataDeleted: true,
      storageFilesQueuedForDeletion,
      clerkIdentityStatus,
      auditLogsRetainedAnonymized: true,
    },
  };
}
