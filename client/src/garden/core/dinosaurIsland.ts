import { smoothstep } from './characterMath';
import { fractalNoise2 } from './random';
import type { Vec2 } from './types';

/**
 * DINOSAUR ISLAND — Pure core layout, masks, subregions, discoveries & quests.
 * Zero Three.js or DOM imports so everything is deterministic and unit-testable in Node.
 *
 * Placement rationale:
 * Centered at (-200, -140), radius ~60:
 * - Outer edge sits at ~304m from origin, cleanly inside the outer rim mountains (310m) & WORLD_RADIUS (380m).
 * - Separated from Ancient Wilderness (-72, -84, r=56) by ~27m of open turquoise sea strait.
 * - Separated from Misty Mountains (16, -175, r=78) by ~84m of open sea framing majestic vistas.
 * - Zero overlap or shrinking of any of the 10 existing Garden regions.
 */
export const DINOSAUR_ISLAND_CENTER = { x: -200, z: -140 } as const;
export const DINOSAUR_ISLAND_RADIUS = 60;

export const ISLAND_PALETTE = {
  deepJungle: '#204A3B',
  fern: '#78A653',
  ancientStone: '#777B70',
  amber: '#E4A34D',
  turquoise: '#4EAFB7',
  darkBasalt: '#444D52',
  sunlight: '#FFD89C',
} as const;

export type DinosaurSubregionId =
  | 'amber_cove'
  | 'prehistoric_jungle'
  | 'sauropod_valley'
  | 'fossil_canyon'
  | 'volcanic_ridge'
  | 'raptor_forest'
  | 'waterfall_lagoon';

export interface IslandSubregionDef {
  id: DinosaurSubregionId;
  name: string;
  subtitle: string;
  center: Vec2;
  radius: number;
  accentColor: string;
}

export const ISLAND_SUBREGIONS: readonly IslandSubregionDef[] = [
  {
    id: 'amber_cove',
    name: 'Amber Cove',
    subtitle: 'Arrival dock, sandy beach, giant driftwood & fossil cliffs',
    center: { x: -158, z: -124 },
    radius: 20,
    accentColor: '#E4A34D',
  },
  {
    id: 'prehistoric_jungle',
    name: 'Prehistoric Jungle',
    subtitle: 'Towering ferns, cycads, ancient conifers & dappled mist',
    center: { x: -178, z: -108 },
    radius: 20,
    accentColor: '#78A653',
  },
  {
    id: 'sauropod_valley',
    name: 'Sauropod Valley',
    subtitle: 'Sunlit grassy bowl with gentle giant herds & overlook',
    center: { x: -196, z: -138 },
    radius: 24,
    accentColor: '#91B965',
  },
  {
    id: 'fossil_canyon',
    name: 'Fossil Canyon',
    subtitle: 'Layered strata, giant skeletons, amber & excavation puzzle',
    center: { x: -176, z: -170 },
    radius: 20,
    accentColor: '#E4A34D',
  },
  {
    id: 'volcanic_ridge',
    name: 'Volcanic Ridge',
    subtitle: 'Extinct basalt caldera, rising steam & panoramic peak',
    center: { x: -230, z: -170 },
    radius: 22,
    accentColor: '#6E7A80',
  },
  {
    id: 'raptor_forest',
    name: 'Raptor Forest',
    subtitle: 'Dense woodland with cautious raptors & safe lookout',
    center: { x: -232, z: -120 },
    radius: 21,
    accentColor: '#204A3B',
  },
  {
    id: 'waterfall_lagoon',
    name: 'Waterfall Lagoon',
    subtitle: 'Cascading prehistoric fall, stepping stones & crystal cave',
    center: { x: -206, z: -98 },
    radius: 19,
    accentColor: '#4EAFB7',
  },
];

/** Explicit safe ferry docks and landing points (never teleport blindly to region center). */
export const ISLAND_LANDMARKS = {
  mainlandDock: { x: -116, z: -98, yaw: Math.atan2(-147 - -116, -121 - -98) },
  mainlandLanding: { x: -112, z: -95.5 },
  islandDock: { x: -147, z: -121, yaw: Math.atan2(-116 - -147, -98 - -121) },
  islandLanding: { x: -154.5, z: -125.0 },
  bridgeStart: { x: -118, z: -86 },
  bridgeEnd: { x: -158, z: -110 },
  bridgeCenter: {
    x: (-118 + -158) * 0.5,
    z: (-86 + -110) * 0.5,
    yaw: Math.atan2(-158 - -118, -110 - -86),
    length: Math.hypot(-158 - -118, -110 - -86),
    width: 3.6,
    startY: 0.85,
    endY: 2.17,
    archHeight: 2.6,
  },
  observationDeck: { x: -176, z: -134, platformY: 5.5, radius: 4.0 },
  observationRampStart: { x: -165.4, z: -130.0 },
  observationRampEnd: { x: -172.6, z: -132.8 },
  lagoonCenter: { x: -206, z: -98, radiusX: 11.5, radiusZ: 8.5 },
  waterfallTop: { x: -214.5, y: 7.6, z: -102.5 },
  waterfallBottom: { x: -210.2, y: -0.35, z: -100.0 },
  crystalCave: { x: -215.0, z: -93.5 },
  volcanoPeak: { x: -230, z: -170 },
  fossilSkeleton: { x: -176, z: -172 },
  raptorLookout: { x: -218, z: -124 },
  coveSign: { x: -156.5, z: -120.5 },
} as const;

export const ISLAND_PATHS: ReadonlyArray<ReadonlyArray<Vec2>> = [
  // Mainland coastal trail connecting Ancient Wilderness to Mainland Ferry Dock
  [
    { x: -72, z: -84 },
    { x: -88, z: -89 },
    { x: -104, z: -93 },
    { x: -112, z: -95.5 },
  ],
  // Mainland spur branching to the Amber Strait Bridge -> island trail
  [
    { x: -104, z: -93 },
    { x: -112, z: -87 },
    { x: -118, z: -86 },
  ],
  // Island bridgehead connecting straight into Prehistoric Jungle trail
  [
    { x: -158, z: -110 },
    { x: -164, z: -116 },
  ],
  // Amber Cove -> Prehistoric Jungle -> Waterfall Lagoon
  [
    { x: -154, z: -125 },
    { x: -164, z: -116 },
    { x: -178, z: -108 },
    { x: -194, z: -102 },
    { x: -206, z: -98 },
  ],
  // Amber Cove -> Observation Overlook -> Sauropod Valley
  [
    { x: -154, z: -125 },
    { x: -164, z: -129 },
    { x: -168.5, z: -131.5 },
    { x: -178, z: -136 },
    { x: -196, z: -138 },
  ],
  // Sauropod Valley -> Fossil Canyon -> Volcanic Ridge
  [
    { x: -196, z: -138 },
    { x: -186, z: -154 },
    { x: -176, z: -170 },
    { x: -198, z: -176 },
    { x: -222, z: -172 },
    { x: -230, z: -170 },
  ],
  // Volcanic Ridge -> Raptor Forest -> Waterfall Lagoon loop
  [
    { x: -230, z: -170 },
    { x: -232, z: -148 },
    { x: -232, z: -120 },
    { x: -218, z: -110 },
    { x: -206, z: -98 },
  ],
];

/**
 * Non-circular organic Dinosaur Island mask [0..1]:
 * 1.0 = solid interior, 0.0 = open sea surrounding the island.
 */
export function sampleDinosaurIslandMask(x: number, z: number, seed = 202604): number {
  const dx = x - DINOSAUR_ISLAND_CENTER.x;
  const dz = z - DINOSAUR_ISLAND_CENTER.z;
  const r = Math.hypot(dx * 0.94, dz * 1.04);
  if (r > DINOSAUR_ISLAND_RADIUS + 24) return 0;

  // Deterministic multi-lobe organic coastline with natural coves & headlands
  const ang = Math.atan2(dz, dx);
  const wobble =
    7.5 * Math.sin(ang * 3 + 0.65) +
    4.6 * Math.cos(ang * 5 - 1.1) +
    (fractalNoise2(x * 0.045, z * 0.045, seed + 8812, 2) - 0.5) * 9.0;

  // Slight cove indentation on SE shore for Amber Cove dock
  const coveDx = x - -145;
  const coveDz = z - -119;
  const coveCut = (1 - smoothstep(4, 15, Math.hypot(coveDx, coveDz))) * 10.5;

  const effR = r + coveCut - wobble;
  return 1 - smoothstep(DINOSAUR_ISLAND_RADIUS - 14, DINOSAUR_ISLAND_RADIUS + 5, effR);
}

/**
 * Surrounding sea strait mask separating Dinosaur Island from the mainland.
 * Returns [0..1] where 1.0 = submerged sea channel below WATER_LEVEL.
 */
export function sampleDinosaurSeaMask(x: number, z: number, seed = 202604): number {
  const dx = x - DINOSAUR_ISLAND_CENTER.x;
  const dz = z - DINOSAUR_ISLAND_CENTER.z;
  const dist = Math.hypot(dx, dz);
  if (dist > 106) return 0;

  const islandMask = sampleDinosaurIslandMask(x, z, seed);
  // Keep mainland dock & everything east/south of (-122, -98) dry on mainland side
  const outerFade = 1 - smoothstep(78, 106, dist);
  // Preserve mainland trail & dock approach
  const mainlandShore = smoothstep(-132, -114, x) * smoothstep(-110, -90, z);
  return Math.max(0, (1 - islandMask) * outerFade * (1 - mainlandShore * 0.96));
}

/** Waterfall Lagoon carved basin inside Dinosaur Island. */
export function sampleIslandLagoonMask(x: number, z: number): number {
  const lc = ISLAND_LANDMARKS.lagoonCenter;
  const dx = (x - lc.x) / lc.radiusX;
  const dz = (z - lc.z) / lc.radiusZ;
  const r = Math.hypot(dx, dz) + 0.08 * Math.sin(Math.atan2(dz, dx) * 3 - 0.5);
  if (r >= 1.15) return 0;
  if (r <= 0.62) return 1;
  const t = 1 - (r - 0.62) / 0.53;
  return t * t * (3 - 2 * t);
}

/** Deck height along the Amber Strait Bridge for normalized span parameter s in [0..1]. */
export function dinosaurBridgeDeckY(s: number): number {
  const b = ISLAND_LANDMARKS.bridgeCenter;
  const clamped = Math.max(0, Math.min(1, s));
  return b.startY + (b.endY - b.startY) * clamped + 4 * clamped * (1 - clamped) * b.archHeight;
}

/**
 * Checks whether (x, z) is on the walkable Amber Strait Bridge connecting the mainland
 * to Dinosaur Island. Returns deck height when on the bridge, or null otherwise.
 */
export function sampleDinosaurBridgeHeight(x: number, z: number): number | null {
  const b = ISLAND_LANDMARKS.bridgeCenter;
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
    return dinosaurBridgeDeckY(s);
  }
  return null;
}

/** Elevated Sauropod Valley observation deck & climbing ramp height (or null). */
export function sampleIslandObservationHeight(x: number, z: number): number | null {
  const d = ISLAND_LANDMARKS.observationDeck;
  if (Math.hypot(x - d.x, z - d.z) <= d.radius) {
    return d.platformY;
  }
  const rs = ISLAND_LANDMARKS.observationRampStart;
  const re = ISLAND_LANDMARKS.observationRampEnd;
  const abx = re.x - rs.x;
  const abz = re.z - rs.z;
  const abLenSq = abx * abx + abz * abz;
  const t = ((x - rs.x) * abx + (z - rs.z) * abz) / abLenSq;
  if (t >= -0.05 && t <= 1.1) {
    const ct = Math.max(0, Math.min(1, t));
    const px = rs.x + abx * ct;
    const pz = rs.z + abz * ct;
    if (Math.hypot(x - px, z - pz) <= 1.45) {
      return 1.6 + (d.platformY - 1.6) * ct;
    }
  }
  return null;
}

/** Returns which of the 7 island subregions contains (x, z). */
export function detectIslandSubregionAt(x: number, z: number): IslandSubregionDef {
  let best = ISLAND_SUBREGIONS[0];
  let bestScore = Infinity;
  for (const sub of ISLAND_SUBREGIONS) {
    const score = Math.hypot(x - sub.center.x, z - sub.center.z) / sub.radius;
    if (score < bestScore) {
      bestScore = score;
      best = sub;
    }
  }
  return best;
}

export type IslandDiscoveryKind = 'fossil' | 'amber' | 'footprint' | 'eggshell';

export interface IslandDiscoveryDef {
  id: string;
  kind: IslandDiscoveryKind;
  label: string;
  subregion: DinosaurSubregionId;
  x: number;
  z: number;
  yOffset: number;
  description: string;
}

/** Island-specific discoveries (no stealing from active nests — empty fossilized eggshells only!). */
export const ISLAND_DISCOVERIES: readonly IslandDiscoveryDef[] = [
  {
    id: 'dino-fossil-1',
    kind: 'fossil',
    label: 'Spiral Ammonite Fossil',
    subregion: 'amber_cove',
    x: -162,
    z: -120,
    yOffset: 0.75,
    description: 'Ancient stone shell embedded near the Amber Cove cliff.',
  },
  {
    id: 'dino-fossil-2',
    kind: 'fossil',
    label: 'Sauropod Rib Fragment',
    subregion: 'fossil_canyon',
    x: -172,
    z: -168,
    yOffset: 0.85,
    description: 'Mineralized giant rib resting along Fossil Canyon strata.',
  },
  {
    id: 'dino-fossil-3',
    kind: 'fossil',
    label: 'Ceratopsian Horn Core',
    subregion: 'fossil_canyon',
    x: -182,
    z: -175,
    yOffset: 0.85,
    description: 'Preserved prehistoric horn fossil uncovered by wind.',
  },
  {
    id: 'dino-amber-1',
    kind: 'amber',
    label: 'Golden Resin Amber',
    subregion: 'prehistoric_jungle',
    x: -174,
    z: -110,
    yOffset: 0.8,
    description: 'Translucent sunlit amber shimmering beside ancient tree ferns.',
  },
  {
    id: 'dino-amber-2',
    kind: 'amber',
    label: 'Canyon Amber Cluster',
    subregion: 'fossil_canyon',
    x: -180,
    z: -165,
    yOffset: 0.85,
    description: 'Warm glowing amber vein caught in layered sedimentary stone.',
  },
  {
    id: 'dino-amber-3',
    kind: 'amber',
    label: 'Volcanic Glass Amber',
    subregion: 'volcanic_ridge',
    x: -222,
    z: -164,
    yOffset: 0.85,
    description: 'Rare warm amber glistening beside dark hexagonal basalt.',
  },
  {
    id: 'dino-print-1',
    kind: 'footprint',
    label: 'Brachiosaurus Trackway',
    subregion: 'sauropod_valley',
    x: -190,
    z: -136,
    yOffset: 0.12,
    description: 'Enormous rounded footprint pressed into valley soil.',
  },
  {
    id: 'dino-print-2',
    kind: 'footprint',
    label: 'Three-Toed Raptor Print',
    subregion: 'raptor_forest',
    x: -220,
    z: -118,
    yOffset: 0.12,
    description: 'Quick slender track preserved beside the woodland trail.',
  },
  {
    id: 'dino-egg-1',
    kind: 'eggshell',
    label: 'Fossilized Eggshell Shard',
    subregion: 'prehistoric_jungle',
    x: -184,
    z: -112,
    yOffset: 0.45,
    description: 'Long-hatched empty stone eggshell fragment resting quietly in moss.',
  },
  {
    id: 'dino-egg-2',
    kind: 'eggshell',
    label: 'Lagoon Eggshell Fragment',
    subregion: 'waterfall_lagoon',
    x: -198,
    z: -101,
    yOffset: 0.45,
    description: 'Smooth weathered eggshell shard near the waterfall mist.',
  },
];

export interface ExcavationPedestalDef {
  id: string;
  label: string;
  x: number;
  z: number;
  targetStep: number;
}

/** Small excavation-site alignment puzzle in Fossil Canyon (all 3 -> step 0). */
export const EXCAVATION_PEDESTALS: readonly ExcavationPedestalDef[] = [
  { id: 'exc-1', label: 'Strata Marker Alpha', x: -171, z: -173, targetStep: 0 },
  { id: 'exc-2', label: 'Strata Marker Beta', x: -176, z: -165, targetStep: 0 },
  { id: 'exc-3', label: 'Strata Marker Gamma', x: -182, z: -172, targetStep: 0 },
];

export const INITIAL_EXCAVATION_STEPS: Record<string, number> = {
  'exc-1': 1,
  'exc-2': 2,
  'exc-3': 3,
};

export function isExcavationPuzzleSolved(steps: Record<string, number>): boolean {
  return EXCAVATION_PEDESTALS.every((p) => ((steps[p.id] ?? 0) % 4) === p.targetStep);
}

export const ISLAND_QUEST_IDS = [
  'island-arrive',
  'island-discover-3',
  'island-photo-dinos',
  'island-fossils',
  'island-cave-excavation',
] as const;

export const PREHISTORIC_SPECIES_IDS = [
  'brachiosaurus',
  'triceratops',
  'stegosaurus',
  'tyrannosaurus',
  'velociraptor',
  'pteranodon',
] as const;

export function isPrehistoricSpecies(id: string): boolean {
  return (PREHISTORIC_SPECIES_IDS as readonly string[]).includes(id);
}

export function isDinosaurOnlySpecies(id: string): boolean {
  return isPrehistoricSpecies(id) && id !== 'pteranodon';
}
