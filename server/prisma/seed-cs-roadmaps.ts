import crypto from 'node:crypto';
import dotenv from 'dotenv';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Prisma, PrismaClient } from '@prisma/client';
import { hashSecretArgon2id } from '../src/utils/crypto.js';
import { CS_PUBLIC_ROADMAPS } from './cs-roadmaps-data.js';
import { CURATED_ROADMAP_OVERRIDES } from './curated-overrides.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.resolve(__dirname, '../../.env') });

const prisma = new PrismaClient();

async function main() {
  const curatorUsername = 'roadcode_curated';
  let curator = await prisma.user.findUnique({
    where: { usernameLower: curatorUsername },
    select: { id: true },
  });

  if (!curator) {
    const randomPass = crypto.randomBytes(32).toString('hex') + '!Aa1';
    curator = await prisma.user.create({
      data: {
        username: curatorUsername,
        usernameLower: curatorUsername,
        passwordHash: await hashSecretArgon2id(randomPass),
        preferences: {
          create: {
            dailyGoalMinutes: 90,
            preferredDifficulty: 'INTERMEDIATE',
            learningStyle: 'Structured CS curriculum with projects',
          },
        },
      },
      select: { id: true },
    });
  }

  let createdCount = 0;
  let updatedCount = 0;
  let skippedCount = 0;

  for (const rm of CS_PUBLIC_ROADMAPS) {
    const override = CURATED_ROADMAP_OVERRIDES[rm.title];
    const sectionsToSeed = override ? override.sections : rm.sections;
    const candidateTitles = [rm.title, ...(rm.legacyTitles ?? [])];

    const existing = await prisma.roadmap.findFirst({
      where: {
        userId: curator.id,
        title: { in: candidateTitles },
        visibility: 'PUBLIC',
      },
      orderBy: { createdAt: 'asc' },
      select: { id: true, title: true },
    });

    const shouldSyncExisting = Boolean(
      existing && (override || rm.syncExisting || existing.title !== rm.title),
    );

    if (existing && !shouldSyncExisting) {
      skippedCount += 1;
      continue;
    }

    const roadmapId = existing?.id || crypto.randomUUID();
    const sectionRows: Array<{
      id: string;
      roadmapId: string;
      title: string;
      phaseLabel: string;
      description: string;
      orderIndex: number;
    }> = [];
    const topicRows: Array<{
      id: string;
      sectionId: string;
      roadmapId: string;
      userId: string;
      title: string;
      description: string;
      learningObjectives: string[];
      subtopics: Array<{ id: string; title: string; completed: boolean }>;
      prerequisites: string[];
      difficulty: (typeof sectionsToSeed)[number]['topics'][number]['difficulty'];
      priority: (typeof sectionsToSeed)[number]['topics'][number]['priority'];
      estimatedMinutes: number;
      status: 'NOT_STARTED';
      orderIndex: number;
    }> = [];
    const resourceRows: Array<{
      userId: string;
      roadmapId: string;
      topicId: string;
      title: string;
      url: string;
      description: string;
      type: NonNullable<(typeof sectionsToSeed)[number]['topics'][number]['resources']>[number]['type'];
      verified: boolean;
    }> = [];

    for (let sIdx = 0; sIdx < sectionsToSeed.length; sIdx++) {
      const sec = sectionsToSeed[sIdx];
      const sectionId = crypto.randomUUID();
      sectionRows.push({
        id: sectionId,
        roadmapId,
        title: sec.title,
        phaseLabel: sec.phaseLabel,
        description: sec.description,
        orderIndex: sIdx,
      });

      for (let tIdx = 0; tIdx < sec.topics.length; tIdx++) {
        const top = sec.topics[tIdx];
        const topicId = crypto.randomUUID();
        topicRows.push({
          id: topicId,
          sectionId,
          roadmapId,
          userId: curator.id,
          title: top.title,
          description: top.description,
          learningObjectives: top.learningObjectives,
          subtopics: top.subtopics.map((title, stIdx) => ({
            id: `cs-${sIdx}-${tIdx}-${stIdx}-${crypto.randomBytes(2).toString('hex')}`,
            title,
            completed: false,
          })),
          prerequisites: top.prerequisites,
          difficulty: top.difficulty,
          priority: top.priority,
          estimatedMinutes: top.estimatedMinutes,
          status: 'NOT_STARTED',
          orderIndex: tIdx,
        });

        if (top.resources && top.resources.length > 0) {
          for (const res of top.resources) {
            if (
              res.url === 'https://zuno.study/explore' ||
              res.title.startsWith('ROADCODE Study Guide —')
            ) {
              continue;
            }
            resourceRows.push({
              userId: curator.id,
              roadmapId,
              topicId,
              title: res.title,
              url: res.url,
              description: res.description,
              type: res.type,
              verified: true,
            });
          }
        }
      }
    }

    await prisma.$transaction(
      async (tx) => {
        if (existing) {
          await tx.resource.deleteMany({ where: { roadmapId } });
          await tx.topic.deleteMany({ where: { roadmapId } });
          await tx.section.deleteMany({ where: { roadmapId } });
          await tx.roadmap.update({
            where: { id: roadmapId },
            data: {
              title: rm.title,
              description: rm.description,
              category: rm.category,
              difficulty: rm.difficulty,
              targetDurationDays: rm.targetDurationDays,
              dailyStudyMinutes: rm.dailyStudyMinutes,
              status: 'ACTIVE',
              graphData: Prisma.DbNull,
            },
            select: { id: true },
          });
        } else {
          await tx.roadmap.create({
            data: {
              id: roadmapId,
              userId: curator!.id,
              title: rm.title,
              description: rm.description,
              category: rm.category,
              difficulty: rm.difficulty,
              targetDurationDays: rm.targetDurationDays,
              dailyStudyMinutes: rm.dailyStudyMinutes,
              visibility: 'PUBLIC',
              status: 'ACTIVE',
            },
            select: { id: true },
          });
        }

        if (sectionRows.length > 0) {
          await tx.section.createMany({ data: sectionRows });
        }
        if (topicRows.length > 0) {
          await tx.topic.createMany({ data: topicRows });
        }
        if (resourceRows.length > 0) {
          await tx.resource.createMany({ data: resourceRows });
        }
      },
      { timeout: 60000, maxWait: 15000 },
    );

    if (existing) {
      updatedCount += 1;
      console.log(`Updated curated roadmap: ${rm.title} (${topicRows.length} topics)`);
    } else {
      createdCount += 1;
    }
  }

  const removed = await prisma.roadmap.deleteMany({
    where: {
      userId: curator.id,
      visibility: 'PUBLIC',
      title: { endsWith: '(zuno-legacy)' },
    },
  });

  const removedPlaceholders = await prisma.resource.deleteMany({
    where: {
      userId: curator.id,
      OR: [
        { url: 'https://zuno.study/explore' },
        { title: { startsWith: 'ROADCODE Study Guide —' } },
      ],
    },
  });
  if (removedPlaceholders.count > 0) {
    console.log(`Removed ${removedPlaceholders.count} placeholder curated resources.`);
  }

  console.log(
    `CS Public Roadmaps seed complete: ${createdCount} created, ${updatedCount} updated, ${skippedCount} unchanged, ${removed.count} extra rows removed (total catalog: ${CS_PUBLIC_ROADMAPS.length}).`,
  );
}

main()
  .catch((err) => {
    console.error('Seed failed:', err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
