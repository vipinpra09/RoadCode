import type { GardenAreaId, QuestDef } from './types';
import { countCollectedByKind } from './collectibles';
import { isPrehistoricSpecies } from './dinosaurIsland';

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
  // ── Optional Dinosaur Island Quest Chain ──────────────────────────────────
  {
    id: 'island-arrive',
    title: 'Sail to Dinosaur Island',
    description: 'Follow the western coastal trail past Ancient Wilderness and ride the ferry to Amber Cove.',
    target: 1,
    rewardText: 'Unlocks Amber Explorer Scarf & Fast Travel',
  },
  {
    id: 'island-discover-3',
    title: 'Spot Three Prehistoric Species',
    description: 'Explore Dinosaur Island to discover 3 dinosaurs or soaring pterosaurs.',
    target: 3,
    rewardText: 'Wildlife Journal progress',
  },
  {
    id: 'island-photo-dinos',
    title: 'Photograph Dinosaurs Safely',
    description: 'Press P to capture 2 prehistoric species from a respectful sanctuary distance.',
    target: 2,
    rewardText: 'Island Chronicler badge progress',
  },
  {
    id: 'island-fossils',
    title: 'Catalog Island Discoveries',
    description: 'Inspect 3 fossils, amber deposits, footprints, or empty eggshell shards.',
    target: 3,
    rewardText: 'Unlocks Zuno’s Fossil Field Pack',
  },
  {
    id: 'island-cave-excavation',
    title: 'Crystal Cave & Strata Puzzle',
    description: 'Find the hidden Waterfall Lagoon crystal cave and solve Fossil Canyon’s alignment puzzle.',
    target: 2,
    rewardText: 'Unlocks Amber Fossil Home Display',
  },
];

export interface QuestEvaluationInput {
  collectedIds: ReadonlySet<string>;
  discoveredAreas: ReadonlySet<GardenAreaId>;
  zunoFeedCount: number;
  secretUnlocked: boolean;
  discoveredSpecies?: ReadonlySet<string>;
  photographedSpecies?: ReadonlySet<string>;
  islandDiscoveryIds?: ReadonlySet<string>;
  islandCaveFound?: boolean;
  islandPuzzleSolved?: boolean;
}

export interface QuestStatus {
  def: QuestDef;
  progress: number;
  completed: boolean;
}

export function evaluateQuests(input: QuestEvaluationInput): QuestStatus[] {
  const counts = countCollectedByKind(input.collectedIds);
  const prehistoricDiscovered = input.discoveredSpecies
    ? Array.from(input.discoveredSpecies).filter(isPrehistoricSpecies).length
    : 0;
  const prehistoricPhotographed = input.photographedSpecies
    ? Array.from(input.photographedSpecies).filter(isPrehistoricSpecies).length
    : 0;
  const islandDiscoveries = input.islandDiscoveryIds?.size ?? 0;
  const caveAndPuzzle = (input.islandCaveFound ? 1 : 0) + (input.islandPuzzleSolved ? 1 : 0);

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
      case 'island-arrive':
        progress = input.discoveredAreas.has('dinosaur_island') ? 1 : 0;
        break;
      case 'island-discover-3':
        progress = Math.min(def.target, prehistoricDiscovered);
        break;
      case 'island-photo-dinos':
        progress = Math.min(def.target, prehistoricPhotographed);
        break;
      case 'island-fossils':
        progress = Math.min(def.target, islandDiscoveries);
        break;
      case 'island-cave-excavation':
        progress = Math.min(def.target, caveAndPuzzle);
        break;
    }
    return {
      def,
      progress,
      completed: progress >= def.target,
    };
  });
}
