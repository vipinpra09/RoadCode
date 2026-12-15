import crypto from 'node:crypto';
import dotenv from 'dotenv';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { PrismaClient } from '@prisma/client';
import { hashSecretArgon2id } from '../src/utils/crypto.js';
import { CS_PUBLIC_ROADMAPS } from './cs-roadmaps-data.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.resolve(__dirname, '../../.env') });

const prisma = new PrismaClient();

async function main() {
  const curatorUsername = 'zuno_curated';
  let curator = await prisma.user.findUnique({
    where: { usernameLower: curatorUsername },
  });

  if (!curator) {
    const randomPass = crypto.randomBytes(32).toString('hex') + '!Aa1';
    curator = await prisma.user.create({
      data: {
        username: curatorUsername,
        usernameLower: curatorUsername,
        passwordHash: hashSecretArgon2id(randomPass),
        preferences: {
          create: {
            dailyGoalMinutes: 90,
            preferredDifficulty: 'INTERMEDIATE',
            learningStyle: 'Structured CS curriculum with projects',
          },
        },
      },
    });
  }

  let createdCount = 0;
  let skippedCount = 0;

  for (const rm of CS_PUBLIC_ROADMAPS) {
    const existing = await prisma.roadmap.findFirst({
      where: {
        userId: curator.id,
        title: rm.title,
        visibility: 'PUBLIC',
      },
      select: { id: true },
    });

    if (existing) {
      skippedCount += 1;
      continue;
    }

    await prisma.$transaction(
      async (tx) => {
        const createdRoadmap = await tx.roadmap.create({
          data: {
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
        });

        for (let sIdx = 0; sIdx < rm.sections.length; sIdx++) {
          const sec = rm.sections[sIdx];
          const createdSection = await tx.section.create({
            data: {
              roadmapId: createdRoadmap.id,
              title: sec.title,
              phaseLabel: sec.phaseLabel,
              description: sec.description,
              orderIndex: sIdx,
            },
          });

          for (let tIdx = 0; tIdx < sec.topics.length; tIdx++) {
            const top = sec.topics[tIdx];
            const createdTopic = await tx.topic.create({
              data: {
                sectionId: createdSection.id,
                roadmapId: createdRoadmap.id,
                userId: curator!.id,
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
              },
            });

            if (top.resources && top.resources.length > 0) {
              await tx.resource.createMany({
                data: top.resources.map((res) => ({
                  userId: curator!.id,
                  roadmapId: createdRoadmap.id,
                  topicId: createdTopic.id,
                  title: res.title,
                  url: res.url,
                  description: res.description,
                  type: res.type,
                  verified: true,
                })),
              });
            }
          }
        }
      },
      { timeout: 30000, maxWait: 10000 },
    );

    createdCount += 1;
  }

  console.log(
    `CS Public Roadmaps seed complete: ${createdCount} created, ${skippedCount} already existed (total catalog: ${CS_PUBLIC_ROADMAPS.length}).`,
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
