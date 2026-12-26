import type { GardenAreaId, QuestDef } from './types';
import { countCollectedByKind } from './collectibles';

export const GARDEN_QUESTS: readonly QuestDef[] = [
  {
    id: 'golden-leaves',
    title: 'Find Five Golden Leaves',
    description: 'Collect 5 shimmering Golden Leaves scattered across the garden.',
    target: 5,
    rewardText: 'Unlocks the Secret Garden Gate',
  },
  {
    id: 'discover-waterfall',
    title: 'Discover the Waterfall',
    description: 'Follow the western stone path to Waterfall Valley and cross the bridge.',
    target: 1,
    rewardText: 'Explorer badge progress',
  },
  {
    id: 'explore-bamboo',
    title: 'Explore the Bamboo Forest',
    description: "Visit Zuno's favorite glowing bamboo grove to the east.",
    target: 1,
    rewardText: 'Zuno happily dances!',
  },
  {
    id: 'feed-zuno',
    title: 'Feed Zuno',
    description: 'Approach Zuno and share a stalk of fresh bamboo.',
    target: 1,
    rewardText: 'Boosts Zuno bond & happiness',
  },
  {
    id: 'discover-treehouse',
    title: 'Discover the Treehouse',
    description: 'Climb the ramp north of the fountain to reach the elevated viewpoint.',
    target: 1,
    rewardText: 'Reveals the Sun Crystal',
  },
  {
    id: 'unlock-secret',
    title: 'Unlock the Secret Garden',
    description: 'Gather 5 Golden Leaves (or press E at the ancient gate) to enter.',
    target: 1,
    rewardText: 'Access rare Starlight Crystals',
  },
];

export interface QuestEvaluationInput {
  collectedIds: ReadonlySet<string>;
  discoveredAreas: ReadonlySet<GardenAreaId>;
  zunoFeedCount: number;
  secretUnlocked: boolean;
}

export interface QuestStatus {
  def: QuestDef;
  progress: number;
  completed: boolean;
}

export function evaluateQuests(input: QuestEvaluationInput): QuestStatus[] {
  const counts = countCollectedByKind(input.collectedIds);
  return GARDEN_QUESTS.map((def) => {
    let progress = 0;
    switch (def.id) {
      case 'golden-leaves':
        progress = Math.min(def.target, counts.golden_leaf);
        break;
      case 'discover-waterfall':
        progress = input.discoveredAreas.has('waterfall') ? 1 : 0;
        break;
      case 'explore-bamboo':
        progress = input.discoveredAreas.has('bamboo') ? 1 : 0;
        break;
      case 'feed-zuno':
        progress = input.zunoFeedCount >= 1 ? 1 : 0;
        break;
      case 'discover-treehouse':
        progress = input.discoveredAreas.has('treehouse') ? 1 : 0;
        break;
      case 'unlock-secret':
        progress = input.secretUnlocked ? 1 : 0;
        break;
    }
    return {
      def,
      progress,
      completed: progress >= def.target,
    };
  });
}
