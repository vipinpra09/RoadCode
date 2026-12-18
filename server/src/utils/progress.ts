import type { RoadmapProgressSummary, TopicStatus } from '@roadcode/shared';

export interface TopicLike {
  status: TopicStatus | string;
  estimatedMinutes: number;
  actualMinutes: number;
}

/**
 * Computes roadmap progress dynamically from actual topic statuses.
 * Progress percentage is strictly derived: Completed Topics / Total Topics * 100.
 */
export function calculateRoadmapProgress(topics: TopicLike[]): RoadmapProgressSummary {
  const totalTopics = topics.length;
  let completedTopics = 0;
  let inProgressTopics = 0;
  let onHoldTopics = 0;
  let notStartedTopics = 0;
  let totalEstimatedMinutes = 0;
  let totalActualMinutes = 0;

  for (const topic of topics) {
    totalEstimatedMinutes += topic.estimatedMinutes || 0;
    totalActualMinutes += topic.actualMinutes || 0;

    switch (topic.status) {
      case 'COMPLETED':
        completedTopics += 1;
        break;
      case 'IN_PROGRESS':
        inProgressTopics += 1;
        break;
      case 'ON_HOLD':
        onHoldTopics += 1;
        break;
      default:
        notStartedTopics += 1;
        break;
    }
  }

  const percentage =
    totalTopics === 0 ? 0 : Math.round((completedTopics / totalTopics) * 100);

  return {
    totalTopics,
    completedTopics,
    inProgressTopics,
    onHoldTopics,
    notStartedTopics,
    percentage,
    totalEstimatedMinutes,
    totalActualMinutes,
  };
}
