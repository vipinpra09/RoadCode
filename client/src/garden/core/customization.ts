export type FriendshipTier =
  | 'New Friend'
  | 'Companion'
  | 'Best Friend'
  | 'Adventure Partner';

export interface FriendshipInfo {
  tier: FriendshipTier;
  nextTier: FriendshipTier | null;
  level: number; // 1..4
  minBond: number;
  maxBond: number;
  progress01: number;
}

export function getFriendshipInfo(bond: number): FriendshipInfo {
  const b = Math.max(0, Math.min(100, bond));
  if (b >= 80) {
    return {
      tier: 'Adventure Partner',
      nextTier: null,
      level: 4,
      minBond: 80,
      maxBond: 100,
      progress01: 1,
    };
  }
  if (b >= 55) {
    return {
      tier: 'Best Friend',
      nextTier: 'Adventure Partner',
      level: 3,
      minBond: 55,
      maxBond: 80,
      progress01: (b - 55) / 25,
    };
  }
  if (b >= 25) {
    return {
      tier: 'Companion',
      nextTier: 'Best Friend',
      level: 2,
      minBond: 25,
      maxBond: 55,
      progress01: (b - 25) / 30,
    };
  }
  return {
    tier: 'New Friend',
    nextTier: 'Companion',
    level: 1,
    minBond: 0,
    maxBond: 25,
    progress01: b / 25,
  };
}

export type ScarfId = 'emerald' | 'sakura' | 'sunburst' | 'galaxy' | 'amber_band' | 'frost_knit' | 'banana_band' | 'none';
export type HatId = 'none' | 'explorer' | 'straw' | 'wizard' | 'crown' | 'winter_beanie';
export type BackpackId = 'none' | 'satchel' | 'bamboo_pack' | 'dev_pack' | 'fossil_pack' | 'ice_pack' | 'tropical_basket';
export type AuraId = 'none' | 'sakura_petals' | 'firefly_halo';
export type HomeDecorId =
  | 'cozy_rug'
  | 'lantern_string'
  | 'bonsai'
  | 'trophy_shelf'
  | 'amber_fossil'
  | 'ice_crystal_lamp'
  | 'monkey_totem';

export interface CosmeticItem<T extends string = string> {
  id: T;
  label: string;
  color: string;
  unlockHint: string;
  defaultUnlocked?: boolean;
}

export const SCARF_OPTIONS: readonly CosmeticItem<ScarfId>[] = [
  { id: 'emerald', label: 'Emerald Scarf', color: '#10b981', unlockHint: 'Unlocked by default', defaultUnlocked: true },
  { id: 'sakura', label: 'Sakura Ribbon', color: '#f472b6', unlockHint: 'Collect 2 Blossom Flowers' },
  { id: 'sunburst', label: 'Sunburst Scarf', color: '#f59e0b', unlockHint: 'Find 3 Golden Leaves' },
  { id: 'galaxy', label: 'Starlight Scarf', color: '#8b5cf6', unlockHint: 'Unlock the Ancient Mystery Garden' },
  { id: 'amber_band', label: 'Amber Explorer Scarf', color: '#E4A34D', unlockHint: 'Reach Dinosaur Island by ferry' },
  { id: 'frost_knit', label: 'Frost Knit Scarf', color: '#7cc4e8', unlockHint: 'Reach Frostbound Island by ferry' },
  { id: 'banana_band', label: 'Tropical Banana Scarf', color: '#facc15', unlockHint: 'Discover Monkey Paradise' },
  { id: 'none', label: 'No Scarf', color: '#64748b', unlockHint: 'Unlocked by default', defaultUnlocked: true },
];

export const HAT_OPTIONS: readonly CosmeticItem<HatId>[] = [
  { id: 'none', label: 'No Hat', color: '#64748b', unlockHint: 'Unlocked by default', defaultUnlocked: true },
  { id: 'straw', label: 'Garden Straw Hat', color: '#eab308', unlockHint: 'Unlocked by default', defaultUnlocked: true },
  { id: 'explorer', label: 'Explorer Cap', color: '#2563eb', unlockHint: 'Reach Companion friendship' },
  { id: 'wizard', label: 'Mystic Rune Hat', color: '#7c3aed', unlockHint: 'Solve the Ancient Rune Puzzle' },
  { id: 'crown', label: 'Golden Crown', color: '#fbbf24', unlockHint: 'Complete any Parkour course or 3 chests' },
  { id: 'winter_beanie', label: 'Frost Knit Beanie', color: '#38bdf8', unlockHint: 'Photograph a Woolly Mammoth on Frostbound Island' },
];

export const BACKPACK_OPTIONS: readonly CosmeticItem<BackpackId>[] = [
  { id: 'none', label: 'No Pack', color: '#64748b', unlockHint: 'Unlocked by default', defaultUnlocked: true },
  { id: 'satchel', label: 'Traveler Satchel', color: '#b45309', unlockHint: 'Unlocked by default', defaultUnlocked: true },
  { id: 'bamboo_pack', label: 'Bamboo Basket', color: '#65a30d', unlockHint: 'Feed Zuno twice' },
  { id: 'dev_pack', label: 'Roadcode Cyber Pack', color: '#06b6d4', unlockHint: 'Discover the Coding Cave chest' },
  { id: 'fossil_pack', label: 'Fossil Field Pack', color: '#a8a29e', unlockHint: 'Collect 3 Dinosaur Island discoveries' },
  { id: 'ice_pack', label: 'Glacier Explorer Pack', color: '#67e8f9', unlockHint: "Discover the mythical Yeti on Yeti's Peak" },
  { id: 'tropical_basket', label: 'Tropical Fruit Basket', color: '#fb923c', unlockHint: 'Harvest 5 fruits in Monkey Paradise' },
];

export const AURA_OPTIONS: readonly CosmeticItem<AuraId>[] = [
  { id: 'none', label: 'None', color: '#64748b', unlockHint: 'Unlocked by default', defaultUnlocked: true },
  { id: 'sakura_petals', label: 'Blossom Glow', color: '#f9a8d4', unlockHint: 'Reach Best Friend with Zuno' },
  { id: 'firefly_halo', label: 'Firefly Halo', color: '#fde047', unlockHint: 'Discover 3 Secret Chests' },
];

export const HOME_DECOR_OPTIONS: readonly CosmeticItem<HomeDecorId>[] = [
  { id: 'cozy_rug', label: 'Woven Meadow Rug', color: '#10b981', unlockHint: 'Unlocked by default', defaultUnlocked: true },
  { id: 'lantern_string', label: 'Warm Lanterns', color: '#fbbf24', unlockHint: 'Visit Zuno’s Home once' },
  { id: 'bonsai', label: 'Mini Bonsai Tree', color: '#4ade80', unlockHint: 'Collect 3 Flowers' },
  { id: 'trophy_shelf', label: 'Explorer Trophy', color: '#f59e0b', unlockHint: 'Complete a Parkour Course' },
  { id: 'amber_fossil', label: 'Amber Fossil Display', color: '#E4A34D', unlockHint: 'Solve the Fossil Canyon Excavation Puzzle' },
  { id: 'ice_crystal_lamp', label: 'Glacial Crystal Lamp', color: '#67e8f9', unlockHint: 'Log 3 Frostbound discoveries or open an Ice Age chest' },
  { id: 'monkey_totem', label: 'Carved Monkey Totem', color: '#facc15', unlockHint: 'Find the Hidden Monkey Sanctuary' },
];

export interface ZunoCustomization {
  scarf: ScarfId;
  hat: HatId;
  backpack: BackpackId;
  aura: AuraId;
}

export const DEFAULT_CUSTOMIZATION: ZunoCustomization = {
  scarf: 'emerald',
  hat: 'none',
  backpack: 'none',
  aura: 'none',
};

export interface UnlockEvalInput {
  goldenLeaves: number;
  flowers: number;
  zunoBond: number;
  zunoFeedCount: number;
  secretUnlocked: boolean;
  puzzleSolved: boolean;
  openedChestIds: ReadonlySet<string>;
  completedParkourIds: ReadonlySet<string>;
  visitedHome: boolean;
  discoveredIsland?: boolean;
  islandDiscoveryCount?: number;
  islandPuzzleSolved?: boolean;
  discoveredFrostbound?: boolean;
  photographedMammoth?: boolean;
  discoveredYeti?: boolean;
  frostDiscoveryCount?: number;
  frostTreasureCount?: number;
  discoveredMonkeyParadise?: boolean;
  collectedFruitCount?: number;
  monkeySanctuaryFound?: boolean;
}

export function getUnlockedCosmetics(input: UnlockEvalInput): {
  scarves: Set<ScarfId>;
  hats: Set<HatId>;
  backpacks: Set<BackpackId>;
  auras: Set<AuraId>;
  homeDecor: Set<HomeDecorId>;
} {
  const scarves = new Set<ScarfId>(['emerald', 'none']);
  if (input.flowers >= 2) scarves.add('sakura');
  if (input.goldenLeaves >= 3) scarves.add('sunburst');
  if (input.secretUnlocked) scarves.add('galaxy');
  if (input.discoveredIsland) scarves.add('amber_band');
  if (input.discoveredFrostbound) scarves.add('frost_knit');
  if (input.discoveredMonkeyParadise) scarves.add('banana_band');

  const hats = new Set<HatId>(['none', 'straw']);
  if (input.zunoBond >= 25) hats.add('explorer');
  if (input.puzzleSolved) hats.add('wizard');
  if (input.completedParkourIds.size >= 1 || input.openedChestIds.size >= 3) hats.add('crown');
  if (input.photographedMammoth) hats.add('winter_beanie');

  const backpacks = new Set<BackpackId>(['none', 'satchel']);
  if (input.zunoFeedCount >= 2) backpacks.add('bamboo_pack');
  if (input.openedChestIds.has('chest-coding-cave')) backpacks.add('dev_pack');
  if ((input.islandDiscoveryCount ?? 0) >= 3) backpacks.add('fossil_pack');
  if (input.discoveredYeti) backpacks.add('ice_pack');
  if ((input.collectedFruitCount ?? 0) >= 5) backpacks.add('tropical_basket');

  const auras = new Set<AuraId>(['none']);
  if (input.zunoBond >= 55) auras.add('sakura_petals');
  if (input.openedChestIds.size >= 3) auras.add('firefly_halo');

  const homeDecor = new Set<HomeDecorId>(['cozy_rug']);
  if (input.visitedHome) homeDecor.add('lantern_string');
  if (input.flowers >= 3) homeDecor.add('bonsai');
  if (input.completedParkourIds.size >= 1) homeDecor.add('trophy_shelf');
  if (input.islandPuzzleSolved) homeDecor.add('amber_fossil');
  if ((input.frostDiscoveryCount ?? 0) >= 3 || (input.frostTreasureCount ?? 0) >= 1) {
    homeDecor.add('ice_crystal_lamp');
  }
  if (input.monkeySanctuaryFound) homeDecor.add('monkey_totem');

  return { scarves, hats, backpacks, auras, homeDecor };
}
