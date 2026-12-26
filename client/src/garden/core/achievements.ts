import type { AchievementDef, GardenAreaId } from './types';
import { GARDEN_COLLECTIBLES, countCollectedByKind } from './collectibles';
import { GARDEN_AREAS } from './worldLayout';

export const GARDEN_ACHIEVEMENTS: readonly AchievementDef[] = [
  {
    id: 'first-steps',
    title: 'First Steps',
    description: 'Begin your adventure and explore the Entrance Garden.',
    icon: 'footprints',
  },
  {
    id: 'nature-lover',
    title: 'Nature Lover',
    description: 'Gather 3 Blossom Flowers or 5 Golden Leaves.',
    icon: 'flower',
  },
  {
    id: 'zunos-best-friend',
    title: "Zuno's Best Friend",
    description: 'Pet, feed, and play with Zuno to reach 60+ bond.',
    icon: 'heart',
  },
  {
    id: 'forest-explorer',
    title: 'Forest Explorer',
    description: 'Discover Waterfall Valley, Bamboo Forest, and the Treehouse.',
    icon: 'compass',
  },
  {
    id: 'hidden-secrets',
    title: 'Hidden Secrets',
    description: 'Unlock the Secret Garden and collect a Rare Crystal.',
    icon: 'sparkles',
  },
  {
    id: 'master-explorer',
    title: 'Master Explorer',
    description: 'Discover all 5 areas and collect at least 15 treasures.',
    icon: 'crown',
  },
];

export interface AchievementEvalInput {
  totalSteps: number;
  collectedIds: ReadonlySet<string>;
  discoveredAreas: ReadonlySet<GardenAreaId>;
  zunoBond: number;
  zunoFeedCount: number;
  zunoPetCount: number;
  secretUnlocked: boolean;
}

export function evaluateUnlockedAchievements(input: AchievementEvalInput): string[] {
  const counts = countCollectedByKind(input.collectedIds);
  const unlocked: string[] = [];

  if (input.totalSteps >= 12 || input.collectedIds.size >= 1) {
    unlocked.push('first-steps');
  }
  if (counts.flower >= 3 || counts.golden_leaf >= 5) {
    unlocked.push('nature-lover');
  }
  if (input.zunoBond >= 60 || (input.zunoFeedCount >= 2 && input.zunoPetCount >= 2)) {
    unlocked.push('zunos-best-friend');
  }
  if (
    input.discoveredAreas.has('waterfall') &&
    input.discoveredAreas.has('bamboo') &&
    input.discoveredAreas.has('treehouse')
  ) {
    unlocked.push('forest-explorer');
  }
  if (input.secretUnlocked && counts.crystal >= 1) {
    unlocked.push('hidden-secrets');
  }
  if (
    input.discoveredAreas.size >= GARDEN_AREAS.length &&
    input.collectedIds.size >= Math.min(15, GARDEN_COLLECTIBLES.length)
  ) {
    unlocked.push('master-explorer');
  }

  return unlocked;
}
