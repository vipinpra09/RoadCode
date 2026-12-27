import crypto from 'node:crypto';
import type { Difficulty, ShareProgressCardData } from '@roadcode/shared';
import { prisma } from '../db/prisma.js';
import { ForbiddenError, NotFoundError } from '../utils/errors.js';
import { calculateRoadmapProgress } from '../utils/progress.js';

function escapeXml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function generateShareSlug(): string {
  return crypto.randomBytes(9).toString('base64url');
}

export async function toggleRoadmapShareCard(
  roadmapId: string,
  userId: string,
  enabled: boolean,
) {
  const existing = await prisma.roadmap.findUnique({
    where: { id: roadmapId },
    select: { id: true, userId: true, shareSlug: true, shareProgressEnabled: true },
  });

  if (!existing) throw new NotFoundError('Roadmap not found');
  if (existing.userId !== userId) {
    throw new ForbiddenError('Only the roadmap owner can manage the share progress card');
  }

  if (enabled && existing.shareProgressEnabled && existing.shareSlug) {
    return { roadmapId, shareSlug: existing.shareSlug, shareProgressEnabled: true };
  }
  const slug = enabled ? generateShareSlug() : null;

  const updated = await prisma.roadmap.update({
    where: { id: roadmapId },
    data: {
      shareProgressEnabled: enabled,
      shareSlug: slug,
    },
    select: {
      id: true,
      shareSlug: true,
      shareProgressEnabled: true,
    },
  });

  return {
    roadmapId: updated.id,
    shareSlug: updated.shareSlug,
    shareProgressEnabled: updated.shareProgressEnabled,
  };
}

export async function getShareProgressCardBySlug(slug: string): Promise<ShareProgressCardData> {
  const roadmap = await prisma.roadmap.findUnique({
    where: { shareSlug: slug },
    select: {
      id: true,
      title: true,
      description: true,
      category: true,
      difficulty: true,
      visibility: true,
      shareSlug: true,
      shareProgressEnabled: true,
      updatedAt: true,
      user: {
        select: {
          username: true,
          name: true,
        },
      },
      sections: {
        orderBy: { orderIndex: 'asc' },
        select: {
          title: true,
          topics: {
            select: {
              status: true,
              estimatedMinutes: true,
              actualMinutes: true,
            },
          },
        },
      },
    },
  });

  if (!roadmap || !roadmap.shareProgressEnabled || !roadmap.shareSlug) {
    throw new NotFoundError('Progress card not found or sharing is disabled');
  }

  const allTopics = roadmap.sections.flatMap((s) => s.topics);
  const progress = calculateRoadmapProgress(allTopics);

  const sections = roadmap.sections.map((s) => {
    const totalTopics = s.topics.length;
    const completedTopics = s.topics.filter((t) => t.status === 'COMPLETED').length;
    const percentage = totalTopics === 0 ? 0 : Math.round((completedTopics / totalTopics) * 100);
    return {
      title: s.title,
      totalTopics,
      completedTopics,
      percentage,
    };
  });

  return {
    slug: roadmap.shareSlug,
    roadmapId: roadmap.id,
    title: roadmap.title,
    description: roadmap.description,
    category: roadmap.category,
    difficulty: roadmap.difficulty as Difficulty,
    ownerUsername: roadmap.user.username,
    ownerName: roadmap.user.name || roadmap.user.username,
    progress,
    sections,
    isPublicRoadmap: roadmap.visibility === 'PUBLIC',
    updatedAt: roadmap.updatedAt.toISOString(),
  };
}

export function renderShareProgressBadgeSvg(card: ShareProgressCardData): string {
  const shortTitle = card.title.length > 28 ? `${card.title.slice(0, 27)}…` : card.title;
  const labelText = 'RoadCode';
  const valueText = `${shortTitle} · ${card.progress.percentage}%`;

  // Approximate character widths for clean SVG layout
  const labelWidth = Math.max(76, labelText.length * 7.2 + 20);
  const valueWidth = Math.max(96, valueText.length * 6.6 + 22);
  const totalWidth = Math.round(labelWidth + valueWidth);

  const accentColor =
    card.progress.percentage >= 100
      ? '#10B981'
      : card.progress.percentage >= 60
        ? '#2563EB'
        : card.progress.percentage >= 25
          ? '#6366F1'
          : '#64748B';

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${totalWidth}" height="24" role="img" aria-label="${escapeXml(labelText)}: ${escapeXml(valueText)}">
  <title>${escapeXml(labelText)}: ${escapeXml(valueText)}</title>
  <linearGradient id="rc-shine" x2="0" y2="100%">
    <stop offset="0" stop-color="#fff" stop-opacity=".14"/>
    <stop offset="1" stop-opacity=".12"/>
  </linearGradient>
  <clipPath id="rc-clip">
    <rect width="${totalWidth}" height="24" rx="5" fill="#fff"/>
  </clipPath>
  <g clip-path="url(#rc-clip)">
    <rect width="${Math.round(labelWidth)}" height="24" fill="#0F172A"/>
    <rect x="${Math.round(labelWidth)}" width="${Math.round(valueWidth)}" height="24" fill="${accentColor}"/>
    <rect width="${totalWidth}" height="24" fill="url(#rc-shine)"/>
  </g>
  <g fill="#fff" text-anchor="middle" font-family="Verdana,Geneva,DejaVu Sans,sans-serif" text-rendering="geometricPrecision" font-size="11">
    <text x="${Math.round(labelWidth / 2)}" y="16" fill="#fff" font-weight="700">${escapeXml(labelText)}</text>
    <text x="${Math.round(labelWidth + valueWidth / 2)}" y="16" fill="#fff" font-weight="600">${escapeXml(valueText)}</text>
  </g>
</svg>`;
}
