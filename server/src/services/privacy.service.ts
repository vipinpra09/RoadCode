import crypto from 'node:crypto';
import {
  CONSENT_PURPOSES,
  DPDP_NOTICE_VERSION,
  type ConsentPurpose,
  type CreateGrievanceInput,
  type EraseAccountInput,
  type UpdateConsentInput,
  type UpsertNomineeInput,
} from '@roadcode/shared';
import { env } from '../config/env.js';
import { logger } from '../config/logger.js';
import { prisma } from '../db/prisma.js';
import { verifySecretArgon2id } from '../utils/crypto.js';
import { AppError, ForbiddenError, NotFoundError, UnauthorizedError } from '../utils/errors.js';
import { deleteUploadThingFileByKey } from './uploadthing.service.js';

export const GRIEVANCE_OFFICER = {
  name: 'Vipin (Data Protection & Grievance Officer)',
  email: 'privacy@roadcode.app',
  address: 'ROADCODE — Your True Study Companion, Bengaluru, Karnataka, India',
  acknowledgementSlaHours: 24,
  resolutionSlaDays: 7,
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
  const history = await prisma.consentRecord.findMany({
    where: { userId },
    orderBy: { createdAt: 'desc' },
    take: 50,
  });

  const current: Record<ConsentPurpose, { granted: boolean; updatedAt: string | null; noticeVersion: string }> = {
    CORE_ACCOUNT: { granted: true, updatedAt: null, noticeVersion: DPDP_NOTICE_VERSION },
    AI_PROCESSING: { granted: false, updatedAt: null, noticeVersion: DPDP_NOTICE_VERSION },
    EXTERNAL_INTEGRATIONS: { granted: false, updatedAt: null, noticeVersion: DPDP_NOTICE_VERSION },
  };

  for (const purpose of CONSENT_PURPOSES) {
    const latest = history.find((r) => r.purpose === purpose);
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

  await recordConsent({
    userId,
    purpose: input.purpose,
    granted: input.granted,
    noticeVersion: input.noticeVersion,
    mechanism: input.mechanism,
    ipAddress: meta.ipAddress,
    userAgent: meta.userAgent,
  });

  return getConsentSummary(userId);
}

const PARENTAL_TOKEN_TTL_MS = 24 * 60 * 60 * 1000;

export async function issueParentalConsentToken(
  guardianUserId: string,
  minorUsername: string,
) {
  const guardian = await prisma.user.findUnique({
    where: { id: guardianUserId },
    select: { id: true, username: true },
  });
  if (!guardian) {
    throw new NotFoundError('Guardian account not found');
  }

  // Ensure the issuing account is not itself a minor-registered account
  const minorConsentRecord = await prisma.consentRecord.findFirst({
    where: {
      userId: guardianUserId,
      purpose: 'CORE_ACCOUNT',
      mechanism: 'verifiable_parental_consent_token',
    },
    select: { id: true },
  });
  if (minorConsentRecord) {
    throw new ForbiddenError(
      'Only an adult account holder (18+) can issue verifiable parental consent.',
      'GUARDIAN_ADULT_REQUIRED',
    );
  }

  const now = Date.now();
  const expiresAt = now + PARENTAL_TOKEN_TTL_MS;
  const payload = {
    g: guardian.id,
    m: minorUsername.trim().toLowerCase(),
    exp: expiresAt,
    n: crypto.randomBytes(8).toString('hex'),
  };
  const encoded = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto
    .createHmac('sha256', env.sessionSecret)
    .update(`parental:${encoded}`)
    .digest('base64url');

  return {
    parentalConsentToken: `${encoded}.${sig}`,
    minorUsername: minorUsername.trim(),
    guardianUsername: guardian.username,
    expiresAt: new Date(expiresAt).toISOString(),
  };
}

export function verifyParentalConsentToken(
  token: string,
  minorUsername: string,
): { guardianUserId: string } {
  const parts = token.trim().split('.');
  if (parts.length !== 2) {
    throw new ForbiddenError(
      'Invalid verifiable parental consent token format.',
      'INVALID_PARENTAL_CONSENT',
    );
  }
  const [encoded, providedSig] = parts;
  const expectedSig = crypto
    .createHmac('sha256', env.sessionSecret)
    .update(`parental:${encoded}`)
    .digest('base64url');

  const bufA = Buffer.from(providedSig);
  const bufB = Buffer.from(expectedSig);
  if (bufA.length !== bufB.length || !crypto.timingSafeEqual(bufA, bufB)) {
    throw new ForbiddenError(
      'Verifiable parental consent token signature is invalid.',
      'INVALID_PARENTAL_CONSENT',
    );
  }

  let parsed: { g?: string; m?: string; exp?: number };
  try {
    parsed = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8'));
  } catch {
    throw new ForbiddenError(
      'Verifiable parental consent token is corrupted.',
      'INVALID_PARENTAL_CONSENT',
    );
  }

  if (!parsed.g || !parsed.m || !parsed.exp || Date.now() > parsed.exp) {
    throw new ForbiddenError(
      'Verifiable parental consent token has expired. Please ask your parent/guardian to issue a new one.',
      'EXPIRED_PARENTAL_CONSENT',
    );
  }

  if (parsed.m !== minorUsername.trim().toLowerCase()) {
    throw new ForbiddenError(
      'Verifiable parental consent token was issued for a different username.',
      'PARENTAL_CONSENT_USERNAME_MISMATCH',
    );
  }

  return { guardianUserId: parsed.g };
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
      take: 200,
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
    exportVersion: '2.0',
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
          processor: 'Google Gemini API (cross-border transfer disclosed under Sec 16)',
          fields: ['learningStyle', 'prompts', 'roadmap/topic context (Indian PII masked)', 'aiUsageLogs'],
        },
        {
          purpose: 'EXTERNAL_INTEGRATIONS',
          basis: 'Explicit Consent (Sec 6)',
          processor: 'GitHub & LeetCode Public Profile APIs',
          fields: ['public username', 'profileUrl', 'contribution stats'],
        },
      ],
      retentionPolicy:
        'Account and learning data are retained while your account is active and permanently erased immediately upon account deletion (DPDP Rule 8). Binary attachment blobs are excluded from the JSON summary and remain downloadable via each attachment downloadPath while the account exists.',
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
  const referenceCode = `DPDP-GRV-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;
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

export async function eraseUserAccount(userId: string, input: EraseAccountInput) {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { id: true, passwordHash: true, username: true },
  });

  if (!user || !(await verifySecretArgon2id(input.currentPassword, user.passwordHash))) {
    throw new UnauthorizedError('Current password is incorrect');
  }

  const userNotes = await prisma.note.findMany({
    where: { userId },
    select: { fileKey: true },
  });

  await prisma.user.delete({
    where: { id: userId },
  });

  // Clean up remote UploadThing files only AFTER the DB delete succeeds.
  // DB RoadmapAttachment blobs are deleted automatically via ON DELETE CASCADE.
  const storageCleanupFailures: string[] = [];
  for (const note of userNotes) {
    if (!note.fileKey) continue;
    const result = await deleteUploadThingFileByKey(note.fileKey);
    if (!result.deleted && !result.skipped) {
      storageCleanupFailures.push(note.fileKey);
    }
  }
  if (storageCleanupFailures.length > 0) {
    logger.error(
      { userId, count: storageCleanupFailures.length },
      'Some remote files could not be deleted during account erasure and require retry cleanup',
    );
  }

  return {
    erased: true,
    erasedAt: new Date().toISOString(),
  };
}
