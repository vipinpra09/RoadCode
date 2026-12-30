import type { GardenAreaId, QuestDef } from './types';
import { countCollectedByKind } from './collectibles';
import { isPrehistoricSpecies } from './dinosaurIsland';
import { isIceAgeSpecies } from './frostboundIsland';
import { isMonkeySpecies } from './monkeyParadise';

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
  // ── Frostbound Island — The Ice Age Quest Chain ───────────────────────────
  {
    id: 'frost-arrive',
    title: 'Sail to Frostbound Island',
    description: 'Head south past Grand Flower Valley and take the ferry across the icy strait to Frosthaven Village.',
    target: 1,
    rewardText: "Unlocks Zuno's Cozy Winter Scarf & Fast Travel",
  },
  {
    id: 'frost-mammoth-watch',
    title: 'Mammoth Observation',
    description: 'Spot and photograph a majestic Woolly Mammoth roaming Mammoth Valley.',
    target: 2,
    rewardText: "Unlocks Zuno's Frostbound Knit Beanie",
  },
  {
    id: 'frost-fossils',
    title: 'Frozen Fossil Collection',
    description: 'Log 3 frozen fossils, crystals, tracks, or relics across Crystal Caverns & trails.',
    target: 3,
    rewardText: 'Unlocks Glacial Crystal Lamp Decor',
  },
  {
    id: 'frost-yeti-trail',
    title: "Follow the Giant Footprints",
    description: "Follow the huge tracks up Yeti's Peak to encounter the mythical Yeti.",
    target: 1,
    rewardText: "Unlocks Zuno's Glacier Explorer Pack",
  },
  // ── Optional Monkey Paradise Tropical Ecosystem Quest Chain ───────────────
  {
    id: 'monkey-arrive',
    title: 'Explore Monkey Paradise',
    description: 'Follow the winding eastern rainforest trail beyond Bamboo Kingdom to reach Monkey Paradise.',
    target: 1,
    rewardText: 'Unlocks Tropical Banana Scarf & Fast Travel',
  },
  {
    id: 'monkey-fruits',
    title: 'Tropical Fruit Harvest',
    description: 'Collect 5 ripe bananas and papayas across Golden Banana Grove and Papaya Terrace.',
    target: 5,
    rewardText: "Unlocks Zuno's Woven Tropical Basket",
  },
  {
    id: 'monkey-feed',
    title: 'Share a Banana',
    description: 'Approach a friendly monkey in Monkey Paradise and press E to offer a banana.',
    target: 1,
    rewardText: 'Boosts friendship & Zuno bond!',
  },
  {
    id: 'monkey-sanctuary',
    title: 'Hidden Monkey Sanctuary',
    description: 'Cross the lower wooden bridge past Twin Falls Gorge to discover the lantern-lit sanctuary.',
    target: 1,
    rewardText: 'Unlocks Carved Monkey Totem Home Decor',
  },
  {
    id: 'monkey-photo',
    title: 'Jungle Wildlife Photographer',
    description: 'Photograph both the Paradise Macaque and the rare Golden Sanctuary Langur.',
    target: 2,
    rewardText: 'Wildlife Journal milestone',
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
  frostDiscoveryIds?: ReadonlySet<string>;
  frostTreasureIds?: ReadonlySet<string>;
  frostCavernFound?: boolean;
  collectedFruitCount?: number;
  monkeyFedCount?: number;
  monkeySanctuaryFound?: boolean;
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
  const mammothWatch =
    (input.discoveredSpecies?.has('woolly_mammoth') ? 1 : 0) +
    (input.photographedSpecies?.has('woolly_mammoth') ? 1 : 0);
  const frostDiscoveries = input.frostDiscoveryIds?.size ?? 0;
  const iceAgeDiscovered = input.discoveredSpecies
    ? Array.from(input.discoveredSpecies).filter(isIceAgeSpecies).length
    : 0;
  void iceAgeDiscovered;
  const monkeyPhotographed = input.photographedSpecies
    ? Array.from(input.photographedSpecies).filter(isMonkeySpecies).length
    : 0;
  const fruitCount = input.collectedFruitCount ?? 0;
  const monkeyFed = input.monkeyFedCount ?? 0;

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
      case 'frost-arrive':
        progress = input.discoveredAreas.has('frostbound_island') ? 1 : 0;
        break;
      case 'frost-mammoth-watch':
        progress = Math.min(def.target, mammothWatch);
        break;
      case 'frost-fossils':
        progress = Math.min(def.target, frostDiscoveries);
        break;
      case 'frost-yeti-trail':
        progress = input.discoveredSpecies?.has('yeti') ? 1 : 0;
        break;
      case 'monkey-arrive':
        progress = input.discoveredAreas.has('monkey_paradise') ? 1 : 0;
        break;
      case 'monkey-fruits':
        progress = Math.min(def.target, fruitCount);
        break;
      case 'monkey-feed':
        progress = monkeyFed >= 1 ? 1 : 0;
        break;
      case 'monkey-sanctuary':
        progress = input.monkeySanctuaryFound ? 1 : 0;
        break;
      case 'monkey-photo':
        progress = Math.min(def.target, monkeyPhotographed);
        break;
    }
    return {
      def,
      progress,
      completed: progress >= def.target,
    };
  });
}
