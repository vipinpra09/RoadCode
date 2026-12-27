import type { Prisma } from '@prisma/client';

const statuses = ['ACTIVE', 'COMPLETED', 'PAUSED'] as const;
const moderationStatuses = ['NONE', 'APPROVED'] as const;

export const publicRoadmapWhere = {
  visibility: 'PUBLIC',
  status: { in: [...statuses] },
  moderationStatus: { in: [...moderationStatuses] },
} satisfies Prisma.RoadmapWhereInput;

export function isPublicRoadmap(roadmap: {
  visibility: string;
  status: string;
  moderationStatus: string;
}) {
  return (
    roadmap.visibility === publicRoadmapWhere.visibility &&
    statuses.some((status) => status === roadmap.status) &&
    moderationStatuses.some((status) => status === roadmap.moderationStatus)
  );
}
