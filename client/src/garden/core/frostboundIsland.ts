import { smoothstep } from './characterMath';
import { fractalNoise2 } from './random';
import type { Vec2 } from './types';

/**
 * FROSTBOUND ISLAND — THE ICE AGE
 * Pure core layout, masks, 7 distinct subregions, igloos, caves, footprints,
 * discoveries, treasures & quests. Zero Three.js or DOM imports so everything
 * stays deterministic and unit-testable in Node.
 *
 * Placement rationale:
 * Centered at (-4, 204), radius ~62:
 * - Unoccupied south-central sea quadrant (far from Dinosaur Island NW, Enchanted NE,
 *   Hidden Islands SW, Savannah SE, and Misty Mountains N).
 * - Farthest south rim at ~266m from origin, cleanly inside outer rim mountains (310m)
 *   and WORLD_RADIUS (380m).
 * - Separated from Grand Flower Valley south coast (~z=122) by ~26m of icy sea strait.
 */
export const FROSTBOUND_ISLAND_CENTER = { x: -4, z: 204 } as const;
export const FROSTBOUND_ISLAND_RADIUS = 62;

export const FROST_PALETTE = {
  snowLight: '#eef5fc',
  snowShade: '#bfd3e8',
  glacierIce: '#7cc4e8',
  deepGlacier: '#2b6f9e',
  frostRock: '#6b7b8c',
  pineDark: '#1d3c42',
  pineSnow: '#dceaf6',
  warmHearth: '#ffb55a',
  iglooBlock: '#e4eff8',
  auroraGreen: '#4ef2b8',
  auroraCyan: '#3ec7f5',
  auroraViolet: '#8c6eff',
} as const;

export type FrostboundSubregionId =
  | 'frosthaven_village'
  | 'mammoth_valley'
  | 'sabertooth_forest'
  | 'frozen_crystal_lake'
  | 'glacier_mountains'
  | 'crystal_caverns'
  | 'yetis_peak';

export interface FrostSubregionDef {
  id: FrostboundSubregionId;
  name: string;
  subtitle: string;
  center: Vec2;
  radius: number;
  accentColor: string;
}

export const FROSTBOUND_SUBREGIONS: readonly FrostSubregionDef[] = [
  {
    id: 'frosthaven_village',
    name: 'Frosthaven Village',
    subtitle: 'Cozy snow igloos with glowing hearths, lanterns & arrival dock',
    center: { x: -4, z: 164 },
    radius: 20,
    accentColor: '#93c5fd',
  },
  {
    id: 'mammoth_valley',
    name: 'Mammoth Valley',
    subtitle: 'Expansive snow-swept plains with roaming woolly mammoth herds',
    center: { x: -28, z: 196 },
    radius: 24,
    accentColor: '#cbd5e1',
  },
  {
    id: 'sabertooth_forest',
    name: 'Sabertooth Forest',
    subtitle: 'Frosted pine groves, snow boulders & hidden stalking trails',
    center: { x: 24, z: 184 },
    radius: 22,
    accentColor: '#5eead4',
  },
  {
    id: 'frozen_crystal_lake',
    name: 'Frozen Crystal Lake',
    subtitle: 'Translucent glacial ice, shoreline drifts & frozen waterfall',
    center: { x: 20, z: 214 },
    radius: 20,
    accentColor: '#38bdf8',
  },
  {
    id: 'glacier_mountains',
    name: 'Glacier Mountains',
    subtitle: 'Towering blue glaciers, ice spires & winding alpine passes',
    center: { x: -10, z: 230 },
    radius: 21,
    accentColor: '#60a5fa',
  },
  {
    id: 'crystal_caverns',
    name: 'Crystal Caverns',
    subtitle: 'Explorable ice caves sparkling with crystals & frozen fossils',
    center: { x: 6, z: 238 },
    radius: 15,
    accentColor: '#67e8f9',
  },
  {
    id: 'yetis_peak',
    name: "Yeti's Peak",
    subtitle: 'Misty high summit with giant footprints & a rare mythical encounter',
    center: { x: -34, z: 236 },
    radius: 19,
    accentColor: '#e0f2fe',
  },
];

export interface IglooDef {
  id: string;
  label: string;
  x: number;
  z: number;
  radius: number;
  doorYaw: number; // Direction the arched entrance tunnel faces (0 = +Z)
}

/** Three walkable cozy igloos in Frosthaven Village with glowing amber interiors. */
export const FROST_IGLOOS: readonly IglooDef[] = [
  { id: 'igloo-hearth', label: 'Hearth Igloo', x: -10.5, z: 165.0, radius: 3.7, doorYaw: Math.PI * 0.18 },
  { id: 'igloo-lodge', label: 'Explorer Igloo', x: 5.5, z: 163.5, radius: 3.4, doorYaw: -Math.PI * 0.25 },
  { id: 'igloo-den', label: "Zuno's Cozy Igloo", x: -3.5, z: 173.0, radius: 3.1, doorYaw: Math.PI },
];

export const FROST_LANDMARKS = {
  mainlandDock: { x: -4, z: 118, yaw: 0 }, // Faces +Z toward Frostbound Island
  mainlandLanding: { x: -4, z: 113.5 },
  islandDock: { x: -4, z: 147, yaw: Math.PI }, // Faces -Z back toward Mainland
  islandLanding: { x: -4, z: 154.5 },
  bridgeStart: { x: 6, z: 112 },
  bridgeEnd: { x: 6, z: 152 },
  bridgeCenter: {
    x: 6,
    z: 132,
    yaw: Math.atan2(6 - 6, 152 - 112),
    length: 40,
    width: 3.6,
    startY: 0.72,
    endY: 2.64,
    archHeight: 2.6,
  },
  villageSign: { x: 1.5, z: 158.0 },
  villageCampfire: { x: -2.0, z: 164.5 },
  mammothOverlook: { x: -16.5, z: 186.5 },
  frozenLakeCenter: { x: 20, z: 214, radiusX: 13.0, radiusZ: 10.0 },
  frozenWaterfallTop: { x: 24.5, y: 11.2, z: 226.0 },
  frozenWaterfallBottom: { x: 22.8, y: 0.45, z: 220.5 },
  cavernEntrance: { x: 6.0, z: 231.5 },
  cavernInterior: { x: 6.5, z: 238.0 },
  yetiPeak: { x: -34.0, z: 236.0 },
  yetiLookout: { x: -28.0, z: 222.5 },
  glacierArch: { x: -12.0, z: 222.5 },
} as const;

export const FROSTBOUND_PATHS: ReadonlyArray<ReadonlyArray<Vec2>> = [
  // Mainland southern expedition trail from Grand Flower Valley to Frostbound Ferry Dock
  [
    { x: 0, z: 32 },
    { x: -1, z: 54 },
    { x: -2.5, z: 78 },
    { x: -3.5, z: 98 },
    { x: -4, z: 113.5 },
  ],
  // Mainland spur connecting ferry dock promenade to the Frostbound Strait Bridge
  [
    { x: -3.5, z: 98 },
    { x: 2, z: 106 },
    { x: 6, z: 112 },
  ],
  // Island bridgehead descending smoothly into Frosthaven Village
  [
    { x: 6, z: 152 },
    { x: 2, z: 158 },
    { x: -4, z: 163.5 },
  ],
  // Frosthaven Arrival -> Hearth Village -> Mammoth Valley
  [
    { x: -4, z: 154.5 },
    { x: -4, z: 163.5 },
    { x: -13, z: 174 },
    { x: -21, z: 186 },
    { x: -28, z: 196 },
  ],
  // Frosthaven -> Sabertooth Forest -> Frozen Crystal Lake
  [
    { x: -4, z: 163.5 },
    { x: 8, z: 170 },
    { x: 20, z: 178 },
    { x: 24, z: 192 },
    { x: 20, z: 204 },
  ],
  // Mammoth Valley -> Glacier Pass -> Yeti's Peak (giant footprint trail!)
  [
    { x: -28, z: 196 },
    { x: -25, z: 210 },
    { x: -28, z: 222 },
    { x: -32, z: 230 },
    { x: -34, z: 236 },
  ],
  // Frozen Crystal Lake -> Crystal Caverns -> Glacier Pass loop
  [
    { x: 20, z: 223 },
    { x: 12, z: 228 },
    { x: 6, z: 231.5 },
    { x: -4, z: 228 },
    { x: -14, z: 223 },
    { x: -25, z: 216 },
  ],
];

/** Giant Yeti footprint trail markers leading up toward Yeti's Peak. */
export const YETI_TRACK_WAYPOINTS: ReadonlyArray<{ x: number; z: number; yaw: number }> = [
  { x: -25.2, z: 211.0, yaw: -0.2 },
  { x: -26.0, z: 214.2, yaw: -0.16 },
  { x: -26.8, z: 217.5, yaw: -0.24 },
  { x: -27.9, z: 220.6, yaw: -0.32 },
  { x: -29.2, z: 223.8, yaw: -0.35 },
  { x: -30.5, z: 226.9, yaw: -0.32 },
  { x: -31.8, z: 230.0, yaw: -0.28 },
  { x: -33.0, z: 232.8, yaw: -0.25 },
];

/**
 * Non-circular organic Frostbound Island mask [0..1]:
 * 1.0 = solid snowy island interior, 0.0 = icy open sea surrounding the island.
 */
export function sampleFrostboundIslandMask(x: number, z: number, seed = 202604): number {
  const dx = x - FROSTBOUND_ISLAND_CENTER.x;
  const dz = z - FROSTBOUND_ISLAND_CENTER.z;
  const r = Math.hypot(dx * 0.92, dz * 1.05);
  if (r > FROSTBOUND_ISLAND_RADIUS + 26) return 0;

  const ang = Math.atan2(dz, dx);
  const wobble =
    6.8 * Math.sin(ang * 3 - 0.9) +
    4.2 * Math.cos(ang * 4 + 0.5) +
    (fractalNoise2(x * 0.04, z * 0.04, seed + 9321, 2) - 0.5) * 8.5;

  // Natural cove indentation on north shore for Frosthaven Ferry Dock
  const coveDx = x - -4;
  const coveDz = z - 144;
  const coveCut = (1 - smoothstep(4, 15, Math.hypot(coveDx, coveDz))) * 9.5;

  const effR = r + coveCut - wobble;
  return 1 - smoothstep(FROSTBOUND_ISLAND_RADIUS - 14, FROSTBOUND_ISLAND_RADIUS + 6, effR);
}

/**
 * Icy sea strait mask separating Frostbound Island from the southern mainland coast.
 * Returns [0..1] where 1.0 = submerged sea channel below WATER_LEVEL.
 */
export function sampleFrostboundSeaMask(x: number, z: number, seed = 202604): number {
  const dx = x - FROSTBOUND_ISLAND_CENTER.x;
  const dz = z - FROSTBOUND_ISLAND_CENTER.z;
  const dist = Math.hypot(dx, dz);
  if (dist > 110) return 0;

  const islandMask = sampleFrostboundIslandMask(x, z, seed);
  const outerFade = 1 - smoothstep(82, 110, dist);
  // Keep mainland trail & dock approach dry north of z = 122
  const mainlandShore = 1 - smoothstep(115, 131, z);
  return Math.max(0, (1 - islandMask) * outerFade * (1 - mainlandShore * 0.97));
}

/** Deck height along the Frostbound Strait Bridge for normalized span parameter s in [0..1]. */
export function frostboundBridgeDeckY(s: number): number {
  const b = FROST_LANDMARKS.bridgeCenter;
  const clamped = Math.max(0, Math.min(1, s));
  return b.startY + (b.endY - b.startY) * clamped + 4 * clamped * (1 - clamped) * b.archHeight;
}

/**
 * Checks whether (x, z) is on the walkable Frostbound Strait Bridge connecting
 * the mainland ferry coast to Frosthaven Village. Returns deck height or null.
 */
export function sampleFrostboundBridgeHeight(x: number, z: number): number | null {
  const b = FROST_LANDMARKS.bridgeCenter;
  const dx = x - b.x;
  const dz = z - b.z;
  const cos = Math.cos(b.yaw);
  const sin = Math.sin(b.yaw);
  const localX = dx * cos - dz * sin;
  const localZ = dx * sin + dz * cos;
  const halfLen = b.length * 0.5 + 0.6;
  const halfW = b.width * 0.54;
  if (Math.abs(localX) <= halfW && Math.abs(localZ) <= halfLen) {
    const s = (localZ + b.length * 0.5) / b.length;
    return frostboundBridgeDeckY(s);
  }
  return null;
}

/** Frozen Crystal Lake flat walkable ice basin mask [0..1]. */
export function sampleFrozenLakeMask(x: number, z: number): number {
  const lc = FROST_LANDMARKS.frozenLakeCenter;
  const dx = (x - lc.x) / lc.radiusX;
  const dz = (z - lc.z) / lc.radiusZ;
  const r = Math.hypot(dx, dz) + 0.07 * Math.sin(Math.atan2(dz, dx) * 3 + 0.4);
  if (r >= 1.15) return 0;
  if (r <= 0.65) return 1;
  const t = 1 - (r - 0.65) / 0.5;
  return t * t * (3 - 2 * t);
}

/** Returns which of the 7 Frostbound Island subregions contains (x, z). */
export function detectFrostboundSubregionAt(x: number, z: number): FrostSubregionDef {
  let best = FROSTBOUND_SUBREGIONS[0];
  let bestScore = Infinity;
  for (const sub of FROSTBOUND_SUBREGIONS) {
    const score = Math.hypot(x - sub.center.x, z - sub.center.z) / sub.radius;
    if (score < bestScore) {
      bestScore = score;
      best = sub;
    }
  }
  return best;
}

/** Checks whether (x, z) is inside one of Frosthaven Village's cozy igloos. */
export function findIglooAt(x: number, z: number): IglooDef | null {
  for (const ig of FROST_IGLOOS) {
    if (Math.hypot(x - ig.x, z - ig.z) < ig.radius - 0.25) return ig;
  }
  return null;
}

/**
 * Resolves soft circular igloo wall collisions while leaving each arched doorway
 * wide open so both the player and Zuno can walk right inside by the warm hearth!
 */
export function resolveIglooWallCollision(
  x: number,
  z: number,
  radius = 0.42,
): { x: number; z: number } {
  let rx = x;
  let rz = z;
  for (const ig of FROST_IGLOOS) {
    const dx = rx - ig.x;
    const dz = rz - ig.z;
    const dist = Math.hypot(dx, dz);
    if (dist > ig.radius + 0.6 || dist < 0.01) continue;
    // Allow passing cleanly through the doorway sector (+/- 0.52 rad around doorYaw)
    const ang = Math.atan2(dx, dz);
    let diff = ((ang - ig.doorYaw + Math.PI) % (Math.PI * 2)) - Math.PI;
    if (diff < -Math.PI) diff += Math.PI * 2;
    if (Math.abs(diff) < 0.5) continue;

    // Keep player inside or outside the thin snow shell wall
    const wallR = ig.radius - 0.1;
    const halfThick = 0.35 + radius;
    if (Math.abs(dist - wallR) < halfThick) {
      const target = dist < wallR ? wallR - halfThick : wallR + halfThick;
      rx = ig.x + (dx / dist) * target;
      rz = ig.z + (dz / dist) * target;
    }
  }
  return { x: rx, z: rz };
}

export type FrostDiscoveryKind = 'fossil' | 'crystal' | 'track' | 'relic';

export interface FrostDiscoveryDef {
  id: string;
  kind: FrostDiscoveryKind;
  label: string;
  subregion: FrostboundSubregionId;
  x: number;
  z: number;
  yOffset: number;
  description: string;
}

export const FROST_DISCOVERIES: readonly FrostDiscoveryDef[] = [
  {
    id: 'frost-fossil-1',
    kind: 'fossil',
    label: 'Frozen Mammoth Molar',
    subregion: 'crystal_caverns',
    x: 4.5,
    z: 236.5,
    yOffset: 0.72,
    description: 'Ridged Pleistocene tooth preserved crystal-clear inside ancient blue ice.',
  },
  {
    id: 'frost-fossil-2',
    kind: 'fossil',
    label: 'Ice-Sealed Ivory Tusk Fragment',
    subregion: 'mammoth_valley',
    x: -36.0,
    z: 190.0,
    yOffset: 0.62,
    description: 'Weathered curved tusk tip emerging gently from a windswept snowdrift.',
  },
  {
    id: 'frost-fossil-3',
    kind: 'fossil',
    label: 'Glacial Cave Trilobite Slab',
    subregion: 'crystal_caverns',
    x: 8.8,
    z: 239.2,
    yOffset: 0.68,
    description: 'Ancient marine stone embedded beneath glowing stalactites inside Crystal Caverns.',
  },
  {
    id: 'frost-crystal-1',
    kind: 'crystal',
    label: 'Aurora Quartz Shard',
    subregion: 'frozen_crystal_lake',
    x: 26.5,
    z: 210.0,
    yOffset: 0.72,
    description: 'Translucent prism refracting pale glacial sunlight and nighttime northern lights.',
  },
  {
    id: 'frost-crystal-2',
    kind: 'crystal',
    label: 'Cavern Heart Ice Crystal',
    subregion: 'crystal_caverns',
    x: 6.2,
    z: 241.0,
    yOffset: 0.85,
    description: 'Deep sapphire crystal resonating softly with winter wind.',
  },
  {
    id: 'frost-track-1',
    kind: 'track',
    label: 'Smilodon Stalking Track',
    subregion: 'sabertooth_forest',
    x: 21.5,
    z: 181.0,
    yOffset: 0.14,
    description: 'Wide feline paw print pressed softly beneath snow-laden pine boughs.',
  },
  {
    id: 'frost-track-2',
    kind: 'track',
    label: 'Giant Yeti Footprint',
    subregion: 'yetis_peak',
    x: -28.0,
    z: 221.0,
    yOffset: 0.16,
    description: 'An impossibly huge five-toed footprint pointing directly toward the misty summit!',
  },
  {
    id: 'frost-relic-1',
    kind: 'relic',
    label: 'Frostbound Explorer Compass',
    subregion: 'glacier_mountains',
    x: -11.5,
    z: 222.5,
    yOffset: 0.72,
    description: 'Brass compass resting beneath the glacial arch, needle pointing softly toward the summit.',
  },
];

export interface FrostTreasureDef {
  id: string;
  label: string;
  x: number;
  z: number;
  rewardText: string;
  rewardBamboo: number;
  rewardBond: number;
}

export const FROST_TREASURES: readonly FrostTreasureDef[] = [
  {
    id: 'chest-frost-igloo',
    label: 'Frosthaven Hearth Chest',
    x: -11.8,
    z: 164.0,
    rewardText: '+3 Bamboo, +12 Bond & Glacial Crystal Lamp Decor',
    rewardBamboo: 3,
    rewardBond: 12,
  },
  {
    id: 'chest-frost-lake',
    label: 'Crystal Lake Shelf Chest',
    x: 28.0,
    z: 219.5,
    rewardText: '+4 Bamboo, +14 Bond & Glacial Crystal Lamp Decor',
    rewardBamboo: 4,
    rewardBond: 14,
  },
  {
    id: 'chest-frost-cavern',
    label: 'Ice Cavern Relic Chest',
    x: 6.5,
    z: 242.2,
    rewardText: '+5 Bamboo, +18 Bond & Glacial Crystal Lamp Decor',
    rewardBamboo: 5,
    rewardBond: 18,
  },
];

export const FROST_QUEST_IDS = [
  'frost-arrive',
  'frost-mammoth-watch',
  'frost-fossils',
  'frost-yeti-trail',
] as const;

export const ICE_AGE_SPECIES_IDS = [
  'woolly_mammoth',
  'smilodon',
  'woolly_rhinoceros',
  'arctic_fox',
  'snowy_owl',
  'yeti',
] as const;

export function isIceAgeSpecies(id: string): boolean {
  return (ICE_AGE_SPECIES_IDS as readonly string[]).includes(id);
}

export function isRealIceAgeSpecies(id: string): boolean {
  return isIceAgeSpecies(id) && id !== 'yeti';
}

export function isMythicalSpecies(id: string): boolean {
  return id === 'yeti';
}
