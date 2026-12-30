import type { GardenAreaDef, GardenAreaId, Vec2 } from './types';
import { distToPolyline } from './characterMath';
import {
  DINOSAUR_ISLAND_CENTER,
  DINOSAUR_ISLAND_RADIUS,
  ISLAND_LANDMARKS,
  ISLAND_PATHS,
  sampleDinosaurIslandMask,
} from './dinosaurIsland';
import {
  FROSTBOUND_ISLAND_CENTER,
  FROSTBOUND_ISLAND_RADIUS,
  FROSTBOUND_PATHS,
  FROST_LANDMARKS,
  sampleFrostboundIslandMask,
} from './frostboundIsland';
import {
  MONKEY_PARADISE_CENTER,
  MONKEY_PARADISE_PATHS,
  MONKEY_PARADISE_RADIUS,
  sampleMonkeyParadiseMask,
} from './monkeyParadise';

export const WORLD_RADIUS = 380;
export const WATER_LEVEL = -0.35;

/**
 * Ten massive seamlessly connected geographical regions forming a huge
 * chunk-streamed fantasy open world. Core hub landmarks stay anchored while
 * far regions create genuine long-distance exploration & discovery.
 */
export const GARDEN_AREAS: readonly GardenAreaDef[] = [
  {
    id: 'entrance',
    name: 'Grand Flower Valley',
    subtitle: 'Colorful rolling flower meadows, welcome arch & fountain',
    center: { x: 0, z: 18 },
    radius: 36,
    accentColor: '#f472b6',
  },
  {
    id: 'grasslands',
    name: 'Emerald Grasslands',
    subtitle: 'Expansive green fields with deer & highland cow herds',
    center: { x: 56, z: 46 },
    radius: 48,
    accentColor: '#34d399',
  },
  {
    id: 'waterfall',
    name: 'Waterfall Valley',
    subtitle: 'Grand cascade, reflective lake, river & cedar bridge',
    center: { x: -42, z: -4 },
    radius: 38,
    accentColor: '#38bdf8',
  },
  {
    id: 'bamboo',
    name: 'Bamboo Kingdom',
    subtitle: "Zuno's deep sunlit bamboo forest & Ancient Coding Cave",
    center: { x: 64, z: -14 },
    radius: 52,
    accentColor: '#a3e635',
  },
  {
    id: 'treehouse',
    name: 'Treehouse Village',
    subtitle: "Main settlement, canopy decks & Zuno's personal home",
    center: { x: 8, z: -28 },
    radius: 26,
    accentColor: '#fbbf24',
  },
  {
    id: 'secret',
    name: 'Ancient Wilderness',
    subtitle: 'Overgrown temple ruins, glowing rune puzzle & vault',
    center: { x: -72, z: -84 },
    radius: 56,
    accentColor: '#c084fc',
    locked: true,
  },
  {
    id: 'mountain',
    name: 'Misty Mountains',
    subtitle: 'Towering alpine ridges, cliffs & panoramic sky trails',
    center: { x: 16, z: -175 },
    radius: 78,
    accentColor: '#93c5fd',
  },
  {
    id: 'savannah',
    name: 'Wild Savannah',
    subtitle: 'Golden sunlit plains & remote lion territory',
    center: { x: 155, z: 105 },
    radius: 74,
    accentColor: '#f59e0b',
  },
  {
    id: 'islands',
    name: 'Hidden Islands',
    subtitle: 'Remote sandy archipelago with secret coastal coves',
    center: { x: -165, z: 120 },
    radius: 68,
    accentColor: '#2dd4bf',
  },
  {
    id: 'enchanted',
    name: 'Enchanted Forest',
    subtitle: 'Bioluminescent twilight groves & ancient starlight glades',
    center: { x: 165, z: -135 },
    radius: 68,
    accentColor: '#e879f9',
  },
  {
    id: 'dinosaur_island',
    name: 'Dinosaur Island',
    subtitle: 'Prehistoric wildlife sanctuary across Amber Cove strait',
    center: { x: DINOSAUR_ISLAND_CENTER.x, z: DINOSAUR_ISLAND_CENTER.z },
    radius: DINOSAUR_ISLAND_RADIUS + 4,
    accentColor: '#e4a34d',
  },
  {
    id: 'frostbound_island',
    name: 'Frostbound Island',
    subtitle: 'The Ice Age · Glacial peaks, igloos, mammoths & auroras',
    center: { x: FROSTBOUND_ISLAND_CENTER.x, z: FROSTBOUND_ISLAND_CENTER.z },
    radius: FROSTBOUND_ISLAND_RADIUS + 4,
    accentColor: '#7cc4e8',
  },
  {
    id: 'monkey_paradise',
    name: 'Monkey Paradise',
    subtitle: 'Lush tropical jungle with banana groves, waterfalls & playful monkeys',
    center: { x: MONKEY_PARADISE_CENTER.x, z: MONKEY_PARADISE_CENTER.z },
    radius: MONKEY_PARADISE_RADIUS,
    accentColor: '#facc15',
  },
];

export const AREA_BY_ID: Record<GardenAreaId, GardenAreaDef> = Object.fromEntries(
  GARDEN_AREAS.map((a) => [a.id, a]),
) as Record<GardenAreaId, GardenAreaDef>;

/** Key landmarks and interactive world coordinates shared across terrain, visuals, collision & AI. */
export const WORLD_LANDMARKS = {
  spawn: { x: 0, z: 24, yaw: Math.PI },
  entranceArch: { x: 0, z: 29 },
  fountain: { x: 0, z: 15, radius: 2.35 },
  welcomeSign: { x: 4.5, z: 22.5 },
  pondCenter: { x: -24, z: -2 },
  pondRadiusX: 10.5,
  pondRadiusZ: 7.5,
  waterfallTop: { x: -33.5, y: 7.8, z: -5.5 },
  waterfallBottom: { x: -30.5, y: WATER_LEVEL, z: -4.2 },
  bridgeStart: { x: -16.8, z: 3.4 },
  bridgeEnd: { x: -26.5, z: -8.6 },
  bridgeCenter: { x: -21.6, z: -2.6, yaw: Math.atan2(-26.5 - -16.8, -8.6 - 3.4), length: 15.6, width: 2.6 },
  cabin: { x: -13.5, z: 13.5, yaw: 0.72 },
  treehouse: { x: 6, z: -26, platformY: 3.4, radius: 4.2 },
  treehouseRampStart: { x: 5.5, z: -16.2 },
  treehouseRampEnd: { x: 5.8, z: -22.2 },
  secretGate: { x: -18.5, z: -21.2, yaw: 0.35, radius: 3.2 },
  secretShrine: { x: -25.5, z: -34.5 },
  mainlandDock: ISLAND_LANDMARKS.mainlandDock,
  islandDock: ISLAND_LANDMARKS.islandDock,
  dinoBridgeStart: ISLAND_LANDMARKS.bridgeStart,
  dinoBridgeEnd: ISLAND_LANDMARKS.bridgeEnd,
  dinoBridgeCenter: ISLAND_LANDMARKS.bridgeCenter,
  dinoObservationDeck: ISLAND_LANDMARKS.observationDeck,
  dinoWaterfallTop: ISLAND_LANDMARKS.waterfallTop,
  dinoWaterfallBottom: ISLAND_LANDMARKS.waterfallBottom,
  dinoCave: ISLAND_LANDMARKS.crystalCave,
  dinoVolcanoPeak: ISLAND_LANDMARKS.volcanoPeak,
  frostMainlandDock: FROST_LANDMARKS.mainlandDock,
  frostIslandDock: FROST_LANDMARKS.islandDock,
  frostBridgeStart: FROST_LANDMARKS.bridgeStart,
  frostBridgeEnd: FROST_LANDMARKS.bridgeEnd,
  frostBridgeCenter: FROST_LANDMARKS.bridgeCenter,
  frostLakeCenter: FROST_LANDMARKS.frozenLakeCenter,
  frostCavern: FROST_LANDMARKS.cavernEntrance,
  frostYetiPeak: FROST_LANDMARKS.yetiPeak,
} as const;

/** Winding dirt/stone pathways connecting every garden area. */
export const GARDEN_PATHS: ReadonlyArray<ReadonlyArray<Vec2>> = [
  // Entrance -> Fountain -> north crossroads
  [
    { x: 0, z: 32 },
    { x: 0, z: 25 },
    { x: 0, z: 19 },
  ],
  // Fountain ring around plaza
  [
    { x: 0, z: 19 },
    { x: 3.8, z: 17.6 },
    { x: 4.4, z: 14.5 },
    { x: 2.4, z: 11.4 },
    { x: -2.4, z: 11.4 },
    { x: -4.4, z: 14.5 },
    { x: -3.8, z: 17.6 },
    { x: 0, z: 19 },
  ],
  // Crossroads -> Waterfall Valley (leads straight across the bridge!)
  [
    { x: -3.5, z: 13.5 },
    { x: -9.5, z: 10.2 },
    { x: -14.2, z: 6.4 },
    { x: -17.0, z: 3.2 },
    { x: -21.6, z: -2.6 },
    { x: -26.5, z: -8.6 },
    { x: -28.0, z: -13.0 },
  ],
  // Crossroads -> Bamboo Forest
  [
    { x: 3.8, z: 14.2 },
    { x: 10.5, z: 11.5 },
    { x: 16.5, z: 7.2 },
    { x: 22.0, z: 3.8 },
    { x: 27.0, z: 1.0 },
    { x: 28.5, z: -5.0 },
    { x: 24.0, z: -10.5 },
  ],
  // Fountain north -> Treehouse ramp
  [
    { x: 0, z: 11.4 },
    { x: 1.8, z: 4.5 },
    { x: 4.2, z: -3.5 },
    { x: 5.5, z: -11.0 },
    { x: 5.5, z: -16.2 },
  ],
  // Bamboo Forest -> Treehouse loop
  [
    { x: 24.0, z: -10.5 },
    { x: 17.5, z: -14.0 },
    { x: 10.5, z: -15.2 },
    { x: 5.5, z: -16.2 },
  ],
  // Waterfall north bank -> Secret Garden gate -> Sanctuary
  [
    { x: -28.0, z: -13.0 },
    { x: -22.5, z: -17.5 },
    { x: -18.5, z: -21.2 },
    { x: -21.5, z: -27.5 },
    { x: -25.0, z: -33.5 },
  ],
  // Grand Flower Valley -> Emerald Grasslands country trail
  [
    { x: 4.4, z: 17.5 },
    { x: 14.0, z: 23.5 },
    { x: 25.0, z: 30.0 },
    { x: 38.0, z: 36.0 },
    { x: 52.0, z: 34.0 },
    { x: 54.0, z: 20.0 },
    { x: 42.0, z: 8.0 },
    { x: 28.5, z: 1.5 },
  ],
  // Flower Valley south-west meadow loop
  [
    { x: 0, z: 32 },
    { x: -12, z: 38 },
    { x: -26, z: 36 },
    { x: -34, z: 24 },
    { x: -22, z: 14 },
    { x: -10, z: 10 },
  ],
  // Treehouse Village -> Misty Mountains panoramic trail
  [
    { x: 12, z: -26 },
    { x: 16, z: -38 },
    { x: 14, z: -52 },
    { x: 8, z: -66 },
    { x: 10, z: -102 },
    { x: 14, z: -140 },
    { x: 16, z: -175 },
  ],
  // Emerald Grasslands -> Wild Savannah long expedition trail
  [
    { x: 52, z: 34 },
    { x: 84, z: 54 },
    { x: 118, z: 80 },
    { x: 155, z: 105 },
  ],
  // Grand Flower Valley -> Hidden Islands coastal trail
  [
    { x: -26, z: 36 },
    { x: -64, z: 62 },
    { x: -115, z: 92 },
    { x: -165, z: 120 },
  ],
  // Bamboo Kingdom -> Enchanted Forest twilight trail
  [
    { x: 42, z: -4 },
    { x: 82, z: -42 },
    { x: 125, z: -88 },
    { x: 165, z: -135 },
  ],
  ...ISLAND_PATHS,
  ...FROSTBOUND_PATHS,
  ...MONKEY_PARADISE_PATHS,
];

/** Signed-ish unsigned distance to the nearest garden path centerline. */
export function sampleRoadDistance(x: number, z: number): number {
  let best = Infinity;
  for (let i = 0; i < GARDEN_PATHS.length; i++) {
    const d = distToPolyline(x, z, GARDEN_PATHS[i]);
    if (d < best) best = d;
  }
  return best;
}

/** Normalized [0..1] pond basin mask (1 = deep center, 0 = outside pond). */
export function samplePondMask(x: number, z: number): number {
  const dx = (x - WORLD_LANDMARKS.pondCenter.x) / WORLD_LANDMARKS.pondRadiusX;
  const dz = (z - WORLD_LANDMARKS.pondCenter.z) / WORLD_LANDMARKS.pondRadiusZ;
  // Slightly organic bean shape
  const wobble = 0.08 * Math.sin(Math.atan2(dz, dx) * 3 + 0.7);
  const r = Math.hypot(dx, dz) + wobble;
  if (r >= 1.15) return 0;
  if (r <= 0.65) return 1;
  const t = 1 - (r - 0.65) / 0.5;
  return t * t * (3 - 2 * t);
}

/** Data-driven world map extents derived from all registered regions (no hardcoded magic bounds). */
export function getWorldMapBounds(pad = 24): {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  width: number;
  height: number;
} {
  let minX = Infinity;
  let maxX = -Infinity;
  let minZ = Infinity;
  let maxZ = -Infinity;
  for (const a of GARDEN_AREAS) {
    minX = Math.min(minX, a.center.x - a.radius);
    maxX = Math.max(maxX, a.center.x + a.radius);
    minZ = Math.min(minZ, a.center.z - a.radius);
    maxZ = Math.max(maxZ, a.center.z + a.radius);
  }
  minX -= pad;
  maxX += pad;
  minZ -= pad;
  maxZ += pad;
  return { minX, maxX, minZ, maxZ, width: maxX - minX, height: maxZ - minZ };
}

/** Returns area definition if the player/Zuno is inside one of the 12 areas. */
export function detectAreaAt(x: number, z: number): GardenAreaDef {
  if (sampleDinosaurIslandMask(x, z) > 0.22) {
    return AREA_BY_ID.dinosaur_island;
  }
  if (sampleFrostboundIslandMask(x, z) > 0.22) {
    return AREA_BY_ID.frostbound_island;
  }
  if (sampleMonkeyParadiseMask(x, z) > 0.28) {
    return AREA_BY_ID.monkey_paradise;
  }
  let best: GardenAreaDef = GARDEN_AREAS[0];
  let bestScore = Infinity;
  for (const area of GARDEN_AREAS) {
    if (
      area.id === 'dinosaur_island' ||
      area.id === 'frostbound_island' ||
      area.id === 'monkey_paradise'
    ) continue;
    const d = Math.hypot(x - area.center.x, z - area.center.z);
    if (d <= area.radius) {
      const score = d / area.radius;
      if (score < bestScore) {
        bestScore = score;
        best = area;
      }
    }
  }
  return best;
}

/**
 * Checks whether (x, z) is on the arched cedar bridge deck over the pond.
 * Returns bridge deck height when on the bridge, or null otherwise.
 */
export function sampleBridgeHeight(x: number, z: number): number | null {
  const b = WORLD_LANDMARKS.bridgeCenter;
  const dx = x - b.x;
  const dz = z - b.z;
  const cos = Math.cos(-b.yaw);
  const sin = Math.sin(-b.yaw);
  // localZ runs along the bridge length; localX across its width
  const localX = dx * cos - dz * sin;
  const localZ = dx * sin + dz * cos;
  const halfLen = b.length * 0.5;
  const halfW = b.width * 0.52;
  if (Math.abs(localX) <= halfW && Math.abs(localZ) <= halfLen) {
    const t = localZ / halfLen; // -1..1
    const arch = Math.max(0, 1 - t * t) * 1.45;
    return 0.35 + arch;
  }
  return null;
}

/**
 * Checks whether (x, z) is on the elevated Treehouse platform or its climbing ramp.
 */
export function sampleTreehouseHeight(x: number, z: number): number | null {
  const th = WORLD_LANDMARKS.treehouse;
  const distToDeck = Math.hypot(x - th.x, z - th.z);
  if (distToDeck <= th.radius) {
    return th.platformY;
  }
  // Ramp leading from z=-16.2 (ground ~0.85) up to z=-22.2 (platformY=3.4)
  const rStart = WORLD_LANDMARKS.treehouseRampStart;
  const rEnd = WORLD_LANDMARKS.treehouseRampEnd;
  const abx = rEnd.x - rStart.x;
  const abz = rEnd.z - rStart.z;
  const abLenSq = abx * abx + abz * abz;
  const t = ((x - rStart.x) * abx + (z - rStart.z) * abz) / abLenSq;
  if (t >= -0.05 && t <= 1.1) {
    const clampedT = Math.max(0, Math.min(1, t));
    const px = rStart.x + abx * clampedT;
    const pz = rStart.z + abz * clampedT;
    const perp = Math.hypot(x - px, z - pz);
    if (perp <= 1.45) {
      return 0.65 + (th.platformY - 0.65) * clampedT;
    }
  }
  return null;
}
