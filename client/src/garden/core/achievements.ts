import type { AchievementDef, GardenAreaId } from './types';
import { GARDEN_COLLECTIBLES, countCollectedByKind } from './collectibles';
import { isPrehistoricSpecies } from './dinosaurIsland';
import { isRealIceAgeSpecies } from './frostboundIsland';

const MAINLAND_AREA_IDS: readonly GardenAreaId[] = [
  'entrance',
  'grasslands',
  'waterfall',
  'bamboo',
  'treehouse',
  'secret',
  'mountain',
  'savannah',
  'islands',
  'enchanted',
];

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
    description: 'Discover all 10 mainland regions and collect at least 15 treasures.',
    icon: 'crown',
  },
  {
    id: 'dinosaur-explorer',
    title: 'Dinosaur Explorer',
    description: 'Sail to Dinosaur Island and discover at least 3 prehistoric species.',
    icon: 'compass',
  },
  {
    id: 'island-chronicler',
    title: 'Island Chronicler',
    description: 'Find the crystal cave, solve Fossil Canyon, and log 3 island discoveries.',
    icon: 'sparkles',
  },
  {
    id: 'frostbound-explorer',
    title: 'Ice Age Explorer',
    description: 'Sail to Frostbound Island and discover 3 Ice Age species.',
    icon: 'compass',
  },
  {
    id: 'yeti-legend',
    title: "Legend of Yeti's Peak",
    description: "Follow the giant footprints up Yeti's Peak and meet the mythical Yeti.",
    icon: 'crown',
  },
  {
    id: 'jungle-explorer',
    title: 'Jungle Explorer',
    description: 'Discover Monkey Paradise and uncover the Hidden Monkey Sanctuary.',
    icon: 'compass',
  },
  {
    id: 'monkey-friend',
    title: 'Friend of the Troop',
    description: 'Offer bananas to friendly monkeys and harvest 3 tropical fruits.',
    icon: 'heart',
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
  discoveredSpecies?: ReadonlySet<string>;
  islandDiscoveryIds?: ReadonlySet<string>;
  islandCaveFound?: boolean;
  islandPuzzleSolved?: boolean;
  frostDiscoveryIds?: ReadonlySet<string>;
  monkeySanctuaryFound?: boolean;
  monkeyFedCount?: number;
  collectedFruitCount?: number;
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
  const mainlandDiscovered = MAINLAND_AREA_IDS.every((id) => input.discoveredAreas.has(id));
  if (mainlandDiscovered && input.collectedIds.size >= Math.min(15, GARDEN_COLLECTIBLES.length)) {
    unlocked.push('master-explorer');
  }

  const prehistoricCount = input.discoveredSpecies
    ? Array.from(input.discoveredSpecies).filter(isPrehistoricSpecies).length
    : 0;
  if (input.discoveredAreas.has('dinosaur_island') && prehistoricCount >= 3) {
    unlocked.push('dinosaur-explorer');
  }
  if (
    input.islandCaveFound &&
    input.islandPuzzleSolved &&
    (input.islandDiscoveryIds?.size ?? 0) >= 3
  ) {
    unlocked.push('island-chronicler');
  }

  const iceAgeCount = input.discoveredSpecies
    ? Array.from(input.discoveredSpecies).filter(isRealIceAgeSpecies).length
    : 0;
  if (input.discoveredAreas.has('frostbound_island') && iceAgeCount >= 3) {
    unlocked.push('frostbound-explorer');
  }
  if (input.discoveredSpecies?.has('yeti')) {
    unlocked.push('yeti-legend');
  }
  if (input.discoveredAreas.has('monkey_paradise') && input.monkeySanctuaryFound) {
    unlocked.push('jungle-explorer');
  }
  if ((input.monkeyFedCount ?? 0) >= 1 && (input.collectedFruitCount ?? 0) >= 3) {
    unlocked.push('monkey-friend');
  }

  return unlocked;
}
