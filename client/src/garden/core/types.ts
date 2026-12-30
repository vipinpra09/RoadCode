import { z } from 'zod';

export type QualityTier = 'low' | 'medium' | 'high' | 'ultra';

export type TimeOfDayPreset = 'morning' | 'afternoon' | 'sunset' | 'night';

export type WeatherKind = 'clear' | 'rain' | 'fog';

export type GardenAreaId =
  | 'entrance'
  | 'grasslands'
  | 'waterfall'
  | 'bamboo'
  | 'treehouse'
  | 'secret'
  | 'mountain'
  | 'savannah'
  | 'islands'
  | 'enchanted'
  | 'dinosaur_island'
  | 'frostbound_island'
  | 'monkey_paradise';

export type CollectibleKind =
  | 'golden_leaf'
  | 'flower'
  | 'coin'
  | 'bamboo'
  | 'crystal';

export type ZunoState =
  | 'IDLE'
  | 'FOLLOW'
  | 'WALK'
  | 'RUN'
  | 'SPRINT'
  | 'SIT'
  | 'SLEEP'
  | 'PLAY'
  | 'EAT'
  | 'EXPLORE'
  | 'REACT'
  | 'INTERACT';

export type ZunoEmotion =
  | 'happy'
  | 'curious'
  | 'sleepy'
  | 'excited'
  | 'hungry'
  | 'surprised';

export type ZunoCommandMode = 'follow' | 'sit';

export type ZunoInteractionAction =
  | 'pet'
  | 'feed'
  | 'play'
  | 'call'
  | 'sit'
  | 'follow';

export interface Vec2 {
  x: number;
  z: number;
}

export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

export interface GardenAreaDef {
  id: GardenAreaId;
  name: string;
  subtitle: string;
  center: Vec2;
  radius: number;
  accentColor: string;
  locked?: boolean;
}

export interface CollectibleItemDef {
  id: string;
  kind: CollectibleKind;
  x: number;
  z: number;
  yOffset: number;
  areaId: GardenAreaId;
  label: string;
}

export interface QuestDef {
  id: string;
  title: string;
  description: string;
  target: number;
  rewardText: string;
}

export interface AchievementDef {
  id: string;
  title: string;
  description: string;
  icon: 'footprints' | 'flower' | 'heart' | 'compass' | 'sparkles' | 'crown';
}

export interface InteractablePrompt {
  id: string;
  kind:
    | 'zuno'
    | 'secret_gate'
    | 'sign'
    | 'fountain'
    | 'treehouse_bell'
    | 'chest'
    | 'rune_pillar'
    | 'panda_home'
    | 'cabin_log'
    | 'cave_entrance'
    | 'parkour_start'
    | 'ferry_to_island'
    | 'ferry_to_mainland'
    | 'island_discovery'
    | 'excavation_pedestal'
    | 'island_sign'
    | 'ferry_to_frostbound'
    | 'ferry_to_mainland_frost'
    | 'frost_discovery'
    | 'frost_treasure'
    | 'frost_sign'
    | 'tropical_fruit'
    | 'monkey_offer'
    | 'monkey_sign';
  label: string;
  keyHint: string;
  sublabel?: string;
  targetId?: string;
}

export interface GameSettings {
  quality: QualityTier;
  muted: boolean;
  volume: number; // 0..1
  timeOfDay: TimeOfDayPreset;
  weather: WeatherKind;
  autoCycleTime: boolean;
  cameraSensitivity: number; // 0.5..2.0
  invertY: boolean;
  showZunoEmotion: boolean;
}

export interface ZunoProgress {
  bond: number; // 0..100
  happiness: number; // 0..100
  hunger: number; // 0..100 (higher = fuller)
  petCount: number;
  feedCount: number;
  playCount: number;
  callCount: number;
}

export const SAVE_VERSION = 1;

export const GardenSaveSchema = z.object({
  version: z.number().int().default(SAVE_VERSION),
  seed: z.number().int().default(202604),
  player: z.object({
    x: z.number().finite(),
    y: z.number().finite(),
    z: z.number().finite(),
    yaw: z.number().finite(),
  }),
  zuno: z.object({
    x: z.number().finite(),
    z: z.number().finite(),
    commandMode: z.enum(['follow', 'sit']).default('follow'),
    bond: z.number().min(0).max(100).default(20),
    happiness: z.number().min(0).max(100).default(80),
    hunger: z.number().min(0).max(100).default(75),
    petCount: z.number().int().min(0).default(0),
    feedCount: z.number().int().min(0).default(0),
    playCount: z.number().int().min(0).default(0),
    callCount: z.number().int().min(0).default(0),
  }),
  collectedIds: z.array(z.string()).default([]),
  bambooStock: z.number().int().min(0).default(3),
  discoveredAreas: z
    .array(
      z.enum([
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
        'dinosaur_island',
        'frostbound_island',
        'monkey_paradise',
      ]),
    )
    .default(['entrance']),
  completedQuestIds: z.array(z.string()).default([]),
  unlockedAchievementIds: z.array(z.string()).default([]),
  secretUnlocked: z.boolean().default(false),
  totalSteps: z.number().min(0).default(0),
  openedChestIds: z.array(z.string()).default([]),
  discoveredCaveIds: z.array(z.string()).default([]),
  runeSteps: z.record(z.string(), z.number().int().min(0).max(3)).default({
    'rune-1': 2,
    'rune-2': 1,
    'rune-3': 3,
  }),
  puzzleSolved: z.boolean().default(false),
  visitedHome: z.boolean().default(false),
  parkourBestTimes: z.record(z.string(), z.number().positive()).default({}),
  discoveredSpecies: z.array(z.string()).default([]),
  photographedSpecies: z.array(z.string()).default([]),
  islandDiscoveryIds: z.array(z.string()).default([]),
  excavationSteps: z.record(z.string(), z.number().int().min(0).max(3)).default({
    'exc-1': 1,
    'exc-2': 2,
    'exc-3': 3,
  }),
  islandPuzzleSolved: z.boolean().default(false),
  islandCaveFound: z.boolean().default(false),
  visitedOverlook: z.boolean().default(false),
  frostDiscoveryIds: z.array(z.string()).default([]),
  frostTreasureIds: z.array(z.string()).default([]),
  frostCavernFound: z.boolean().default(false),
  visitedYetiPeak: z.boolean().default(false),
  bananaStock: z.number().int().min(0).default(0),
  papayaStock: z.number().int().min(0).default(0),
  collectedFruitIds: z.array(z.string()).default([]),
  monkeyFedCount: z.number().int().min(0).default(0),
  monkeySanctuaryFound: z.boolean().default(false),
  customization: z
    .object({
      scarf: z.enum(['emerald', 'sakura', 'sunburst', 'galaxy', 'amber_band', 'frost_knit', 'banana_band', 'none']).default('emerald'),
      hat: z.enum(['none', 'explorer', 'straw', 'wizard', 'crown', 'winter_beanie']).default('none'),
      backpack: z.enum(['none', 'satchel', 'bamboo_pack', 'dev_pack', 'fossil_pack', 'ice_pack', 'tropical_basket']).default('none'),
      aura: z.enum(['none', 'sakura_petals', 'firefly_halo']).default('none'),
    })
    .default({
      scarf: 'emerald',
      hat: 'none',
      backpack: 'none',
      aura: 'none',
    }),
  homeDecor: z.array(z.enum(['cozy_rug', 'lantern_string', 'bonsai', 'trophy_shelf', 'amber_fossil', 'ice_crystal_lamp', 'monkey_totem'])).default(['cozy_rug']),
  settings: z
    .object({
      quality: z.enum(['low', 'medium', 'high', 'ultra']).default('medium'),
      muted: z.boolean().default(false),
      volume: z.number().min(0).max(1).default(0.6),
      timeOfDay: z.enum(['morning', 'afternoon', 'sunset', 'night']).default('morning'),
      weather: z.enum(['clear', 'rain', 'fog']).default('clear'),
      autoCycleTime: z.boolean().default(true),
      cameraSensitivity: z.number().min(0.5).max(2).default(1),
      invertY: z.boolean().default(false),
      showZunoEmotion: z.boolean().default(true),
    })
    .default({
      quality: 'medium',
      muted: false,
      volume: 0.6,
      timeOfDay: 'morning',
      weather: 'clear',
      autoCycleTime: true,
      cameraSensitivity: 1,
      invertY: false,
      showZunoEmotion: true,
    }),
  updatedAt: z.string().default(() => new Date().toISOString()),
});

export type GardenSaveData = z.infer<typeof GardenSaveSchema>;

export interface NotificationToast {
  id: number;
  title: string;
  subtitle?: string;
  tone: 'discovery' | 'collect' | 'quest' | 'achievement' | 'zuno';
}

export interface QualityPresetConfig {
  dpr: [number, number];
  shadowMapSize: number;
  shadowsEnabled: boolean;
  grassCount: number;
  treeDensity: number;
  bambooDensity: number;
  fireflyCount: number;
  rainCount: number;
  butterflyCount: number;
  fogScale: number;
}

export const QUALITY_PRESETS: Record<QualityTier, QualityPresetConfig> = {
  low: {
    dpr: [1, 1.15],
    shadowMapSize: 1024,
    shadowsEnabled: false,
    grassCount: 2800,
    treeDensity: 0.6,
    bambooDensity: 0.65,
    fireflyCount: 90,
    rainCount: 380,
    butterflyCount: 12,
    fogScale: 1.15,
  },
  medium: {
    dpr: [1, 1.5],
    shadowMapSize: 1536,
    shadowsEnabled: true,
    grassCount: 6400,
    treeDensity: 0.85,
    bambooDensity: 0.85,
    fireflyCount: 190,
    rainCount: 750,
    butterflyCount: 22,
    fogScale: 1.0,
  },
  high: {
    dpr: [1, 2],
    shadowMapSize: 2048,
    shadowsEnabled: true,
    grassCount: 10500,
    treeDensity: 1.0,
    bambooDensity: 1.0,
    fireflyCount: 280,
    rainCount: 1200,
    butterflyCount: 32,
    fogScale: 0.88,
  },
  ultra: {
    dpr: [1, 2],
    shadowMapSize: 2048,
    shadowsEnabled: true,
    grassCount: 14000,
    treeDensity: 1.18,
    bambooDensity: 1.15,
    fireflyCount: 360,
    rainCount: 1500,
    butterflyCount: 40,
    fogScale: 0.78,
  },
};

export const COLLECTIBLE_TOTAL_LABELS: Record<CollectibleKind, string> = {
  golden_leaf: 'Golden Leaves',
  flower: 'Blossom Flowers',
  coin: 'Garden Coins',
  bamboo: 'Fresh Bamboo',
  crystal: 'Rare Crystals',
};

export const DEFAULT_SETTINGS: GameSettings = {
  quality: 'medium',
  muted: false,
  volume: 0.6,
  timeOfDay: 'morning',
  weather: 'clear',
  autoCycleTime: true,
  cameraSensitivity: 1,
  invertY: false,
  showZunoEmotion: true,
};
