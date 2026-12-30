import { clamp, smoothstep } from './characterMath';
import { SeededRng, fractalNoise2 } from './random';
import type { QualityTier, Vec2, Vec3 } from './types';

/**
 * MONKEY PARADISE — Tropical Rainforest Ecosystem
 * Pure core layout, stream/waterfall masks, wooden bridges, 5 subregions,
 * deterministic climbable banana/papaya trees, swingable vine anchors,
 * collectible fruits, hidden sanctuary & quests.
 * Zero Three.js or DOM imports so everything stays deterministic and testable in Node.
 *
 * Placement rationale:
 * Centered at (210, -12), radius 56:
 * - Completely unoccupied East Tropical Rainforest valley.
 * - Far from Bamboo Kingdom (64, -14, r=52 -> 42m scenic trail gap),
 *   Enchanted Forest (165, -135, r=68 -> 7.6m gap),
 *   Wild Savannah (155, 105, r=74 -> 2m rim clearance).
 * - Farthest eastern edge at 266m, comfortably inside outer rim mountains (310m) & WORLD_RADIUS (380m).
 * - Walkable on foot straight east from Bamboo Kingdom (no ferry needed) + fast travel once discovered.
 */
export const MONKEY_PARADISE_CENTER = { x: 210, z: -12 } as const;
export const MONKEY_PARADISE_RADIUS = 56;
export const MONKEY_STREAM_WATER_Y = -0.35;

export const MONKEY_PALETTE = {
  canopyDeep: '#1b4730',
  canopyBright: '#3f8a3c',
  bananaLeaf: '#58b347',
  bananaRipe: '#f7c934',
  bananaGreen: '#82b941',
  papayaRipe: '#f38424',
  papayaGreen: '#6ea843',
  soilRich: '#4b3b28',
  trailWarm: '#b89462',
  woodBridge: '#7c5332',
  waterTurquoise: '#2eb8b0',
  waterFoam: '#d9f8f4',
  mistWarm: '#e7f4dc',
  hibiscus: '#f25757',
  orchid: '#e056c2',
  birdOfParadise: '#ff9626',
  heliconia: '#ffd038',
  sanctuaryGold: '#f7be59',
  sunShaft: '#ffe29e',
} as const;

export type MonkeySubregionId =
  | 'canopy_trail'
  | 'banana_grove'
  | 'papaya_terrace'
  | 'twin_falls_gorge'
  | 'hidden_sanctuary';

export interface MonkeySubregionDef {
  id: MonkeySubregionId;
  name: string;
  subtitle: string;
  center: Vec2;
  radius: number;
  accentColor: string;
}

export const MONKEY_SUBREGIONS: readonly MonkeySubregionDef[] = [
  {
    id: 'canopy_trail',
    name: 'Canopy Gate Trail',
    subtitle: 'Winding fern-lined entrance trail & swaying vine arch',
    center: { x: 170, z: -12 },
    radius: 17,
    accentColor: '#84cc16',
  },
  {
    id: 'banana_grove',
    name: 'Golden Banana Grove',
    subtitle: 'Dense banana palms heavy with ripe bunches & playful monkeys',
    center: { x: 196, z: 4 },
    radius: 22,
    accentColor: '#facc15',
  },
  {
    id: 'papaya_terrace',
    name: 'Papaya Terrace',
    subtitle: 'Sun-dappled hillside orchard of tall papaya trees & tropical blooms',
    center: { x: 204, z: -34 },
    radius: 21,
    accentColor: '#fb923c',
  },
  {
    id: 'twin_falls_gorge',
    name: 'Twin Falls Gorge',
    subtitle: 'Sparkling jungle waterfalls, turquoise stream & wooden bridges',
    center: { x: 224, z: -12 },
    radius: 19,
    accentColor: '#2dd4bf',
  },
  {
    id: 'hidden_sanctuary',
    name: 'Hidden Monkey Sanctuary',
    subtitle: 'Secret lantern-lit clearing guarded by ferns & the Golden Langur',
    center: { x: 243, z: 12 },
    radius: 16,
    accentColor: '#fbbf24',
  },
];

export interface MonkeyBridgeDef {
  id: string;
  start: Vec2;
  end: Vec2;
  width: number;
  baseY: number;
  archHeight: number;
}

export const MONKEY_BRIDGES: readonly MonkeyBridgeDef[] = [
  {
    // Main trail bridge crossing the winding jungle stream toward Twin Falls Gorge
    id: 'monkey-bridge-main',
    start: { x: 211, z: -12 },
    end: { x: 225, z: -12 },
    width: 3.1,
    baseY: 0.72,
    archHeight: 1.05,
  },
  {
    // Mossy stepping-plank bridge leading across the lower stream into the Hidden Sanctuary
    id: 'monkey-bridge-sanctuary',
    start: { x: 223, z: 6 },
    end: { x: 235, z: 10 },
    width: 2.6,
    baseY: 0.65,
    archHeight: 0.78,
  },
];

export const MONKEY_LANDMARKS = {
  entranceArch: { x: 158, z: -12 },
  welcomeSign: { x: 164, z: -8.5 },
  waterfallTopA: { x: 226.5, y: 9.2, z: -31.5 },
  waterfallBottomA: { x: 224.2, y: MONKEY_STREAM_WATER_Y, z: -27.5 },
  waterfallTopB: { x: 219.5, y: 8.6, z: -32.2 },
  waterfallBottomB: { x: 219.0, y: MONKEY_STREAM_WATER_Y, z: -27.8 },
  upperPoolCenter: { x: 222.0, z: -24.0, radiusX: 8.5, radiusZ: 6.2 },
  lowerPoolCenter: { x: 226.5, z: 16.5, radiusX: 6.8, radiusZ: 5.5 },
  sanctuaryCenter: { x: 243.0, z: 12.0 },
  sanctuaryTotem: { x: 246.5, z: 13.5 },
  sanctuaryBowl: { x: 242.5, z: 11.2 },
  mainTrailBridge: MONKEY_BRIDGES[0],
  sanctuaryBridge: MONKEY_BRIDGES[1],
} as const;

/** Winding rainforest stream centerline running from Twin Falls north down to lower lagoon pool. */
export const MONKEY_STREAM_POINTS: ReadonlyArray<Vec2> = [
  { x: 222.0, z: -25.0 },
  { x: 220.0, z: -18.5 },
  { x: 218.0, z: -12.0 },
  { x: 220.5, z: -4.5 },
  { x: 225.5, z: 2.5 },
  { x: 229.0, z: 8.0 },
  { x: 227.0, z: 16.5 },
];

/** Winding forest trails connecting Bamboo Kingdom -> Monkey Paradise -> every grove & clearing. */
export const MONKEY_PARADISE_PATHS: ReadonlyArray<ReadonlyArray<Vec2>> = [
  // Main scenic approach trail from Bamboo Kingdom east edge straight through Canopy Gate
  [
    { x: 64, z: -14 },
    { x: 96, z: -13 },
    { x: 128, z: -12 },
    { x: 158, z: -12 },
    { x: 174, z: -12 },
    { x: 188, z: -10 },
    { x: 202, z: -11 },
    { x: 211, z: -12 },
    { x: 225, z: -12 },
    { x: 236, z: -10 },
  ],
  // South loop through Golden Banana Grove to Sanctuary bridge & Hidden Clearing
  [
    { x: 174, z: -12 },
    { x: 184, z: -1 },
    { x: 196, z: 4 },
    { x: 211, z: 5 },
    { x: 223, z: 6 },
    { x: 235, z: 10 },
    { x: 243, z: 12 },
  ],
  // North loop up to Papaya Terrace overlooking Twin Falls
  [
    { x: 188, z: -10 },
    { x: 192, z: -24 },
    { x: 204, z: -34 },
    { x: 214, z: -28 },
  ],
  // East gorge overlook connecting back down toward Hidden Sanctuary side approach
  [
    { x: 236, z: -10 },
    { x: 241, z: -1 },
    { x: 243, z: 12 },
  ],
];

/** Organic mask [0..1] for the Monkey Paradise tropical valley basin. */
export function sampleMonkeyParadiseMask(x: number, z: number, seed = 202604): number {
  const dx = x - MONKEY_PARADISE_CENTER.x;
  const dz = z - MONKEY_PARADISE_CENTER.z;
  const r = Math.hypot(dx * 0.96, dz * 1.02);
  if (r > MONKEY_PARADISE_RADIUS + 20) return 0;

  const ang = Math.atan2(dz, dx);
  const wobble =
    4.5 * Math.sin(ang * 3 + 0.4) +
    2.8 * Math.cos(ang * 5 - 0.8) +
    (fractalNoise2(x * 0.035, z * 0.035, seed + 5123, 2) - 0.5) * 5.0;

  const effR = r - wobble;
  return 1 - smoothstep(MONKEY_PARADISE_RADIUS - 14, MONKEY_PARADISE_RADIUS + 8, effR);
}

function pointToSegmentDistSq(
  px: number,
  pz: number,
  ax: number,
  az: number,
  bx: number,
  bz: number,
): number {
  const abx = bx - ax;
  const abz = bz - az;
  const lenSq = abx * abx + abz * abz || 1;
  const t = clamp(((px - ax) * abx + (pz - az) * abz) / lenSq, 0, 1);
  const qx = ax + abx * t;
  const qz = az + abz * t;
  return (px - qx) * (px - qx) + (pz - qz) * (pz - qz);
}

/** Smooth mask [0..1] for the jungle stream and waterfall pools (1 = submerged channel). */
export function sampleMonkeyStreamMask(x: number, z: number): number {
  if (Math.hypot(x - MONKEY_PARADISE_CENTER.x, z - MONKEY_PARADISE_CENTER.z) > 68) {
    return 0;
  }

  let minD = Infinity;
  for (let i = 0; i < MONKEY_STREAM_POINTS.length - 1; i++) {
    const a = MONKEY_STREAM_POINTS[i];
    const b = MONKEY_STREAM_POINTS[i + 1];
    const d = Math.sqrt(pointToSegmentDistSq(x, z, a.x, a.z, b.x, b.z));
    if (d < minD) minD = d;
  }
  let mask = 1 - smoothstep(1.85, 4.15, minD);

  // Upper plunge pool right below Twin Falls
  const up = MONKEY_LANDMARKS.upperPoolCenter;
  const upR = Math.hypot((x - up.x) / up.radiusX, (z - up.z) / up.radiusZ);
  mask = Math.max(mask, 1 - smoothstep(0.65, 1.15, upR));

  // Lower lagoon pool beside Hidden Sanctuary
  const lp = MONKEY_LANDMARKS.lowerPoolCenter;
  const lpR = Math.hypot((x - lp.x) / lp.radiusX, (z - lp.z) / lp.radiusZ);
  mask = Math.max(mask, 1 - smoothstep(0.65, 1.15, lpR));

  return clamp(mask, 0, 1);
}

/** Deck height helper for a single wooden jungle bridge at normalized span s in [0..1]. */
export function monkeyBridgeDeckY(bridge: MonkeyBridgeDef, s: number): number {
  const c = clamp(s, 0, 1);
  return bridge.baseY + 4 * c * (1 - c) * bridge.archHeight;
}

/** Checks if (x, z) lies on either walkable wooden bridge inside Monkey Paradise. */
export function sampleMonkeyBridgeHeight(x: number, z: number): number | null {
  for (const b of MONKEY_BRIDGES) {
    const abx = b.end.x - b.start.x;
    const abz = b.end.z - b.start.z;
    const len = Math.hypot(abx, abz);
    const lenSq = len * len || 1;
    const t = ((x - b.start.x) * abx + (z - b.start.z) * abz) / lenSq;
    if (t < -0.04 || t > 1.04) continue;
    const clampedT = clamp(t, 0, 1);
    const qx = b.start.x + abx * clampedT;
    const qz = b.start.z + abz * clampedT;
    const perp = Math.hypot(x - qx, z - qz);
    if (perp <= b.width * 0.54) {
      return monkeyBridgeDeckY(b, clampedT);
    }
  }
  return null;
}

/** Returns which of the 5 Monkey Paradise subregions contains (x, z). */
export function detectMonkeySubregionAt(x: number, z: number): MonkeySubregionDef {
  let best = MONKEY_SUBREGIONS[0];
  let bestScore = Infinity;
  for (const sub of MONKEY_SUBREGIONS) {
    const score = Math.hypot(x - sub.center.x, z - sub.center.z) / sub.radius;
    if (score < bestScore) {
      bestScore = score;
      best = sub;
    }
  }
  return best;
}

/**
 * Climbable tree anchor shared by rendering AND monkey physics/state machine
 * so monkeys climb exact trunk exteriors and land on exact branch perches without
 * floating, teleporting, or clipping.
 */
export interface MonkeyTreeAnchor {
  id: string;
  kind: 'banana' | 'papaya';
  x: number;
  z: number;
  scale: number;
  yaw: number;
  trunkRadius: number;
  branchY: number; // height above terrain baseY
  hasRipeFruit: boolean;
  fruitOffsetAngle: number;
  neighbors: string[]; // nearby valid jumpable tree IDs
}

export interface MonkeyVineAnchor {
  id: string;
  fromTreeId: string;
  toTreeId: string;
  start: Vec3; // relative y offset added to resolved terrain in world build
  end: Vec3;
  midDip: number;
}

export interface TropicalFruitPickupDef {
  id: string;
  kind: 'banana' | 'papaya';
  label: string;
  x: number;
  z: number;
  yOffset: number;
  subregion: MonkeySubregionId;
}

export const TROPICAL_FRUIT_PICKUPS: readonly TropicalFruitPickupDef[] = [
  // Bananas (players can collect & offer to friendly monkeys!)
  { id: 'fruit-banana-1', kind: 'banana', label: 'Ripe Banana Bunch', x: 171.5, z: -9.5, yOffset: 0.72, subregion: 'canopy_trail' },
  { id: 'fruit-banana-2', kind: 'banana', label: 'Golden Grove Banana', x: 192.2, z: 2.8, yOffset: 0.72, subregion: 'banana_grove' },
  { id: 'fruit-banana-3', kind: 'banana', label: 'Sunlit Banana Bunch', x: 201.5, z: 7.5, yOffset: 0.72, subregion: 'banana_grove' },
  { id: 'fruit-banana-4', kind: 'banana', label: 'Bridge-Side Banana', x: 210.0, z: 2.0, yOffset: 0.72, subregion: 'banana_grove' },
  { id: 'fruit-banana-5', kind: 'banana', label: 'Sanctuary Banana Offering', x: 241.0, z: 8.8, yOffset: 0.72, subregion: 'hidden_sanctuary' },
  // Papayas (ripe orange tropical fruit)
  { id: 'fruit-papaya-1', kind: 'papaya', label: 'Ripe Orange Papaya', x: 194.0, z: -26.5, yOffset: 0.72, subregion: 'papaya_terrace' },
  { id: 'fruit-papaya-2', kind: 'papaya', label: 'Terrace Papaya', x: 205.5, z: -32.2, yOffset: 0.72, subregion: 'papaya_terrace' },
  { id: 'fruit-papaya-3', kind: 'papaya', label: 'Waterfall Papaya', x: 214.2, z: -24.5, yOffset: 0.72, subregion: 'twin_falls_gorge' },
  { id: 'fruit-papaya-4', kind: 'papaya', label: 'Hidden Orchard Papaya', x: 237.5, z: -4.2, yOffset: 0.72, subregion: 'hidden_sanctuary' },
];

export const MONKEY_QUEST_IDS = [
  'monkey-arrive',
  'monkey-fruits',
  'monkey-feed',
  'monkey-sanctuary',
  'monkey-photo',
] as const;

export const MONKEY_SPECIES_IDS = ['tropical_monkey', 'golden_langur'] as const;

export function isMonkeySpecies(id: string): boolean {
  return (MONKEY_SPECIES_IDS as readonly string[]).includes(id);
}

/** Population limit scaled strictly by graphics quality tier for smooth low-end FPS. */
export const MONKEY_POPULATION_BY_QUALITY: Record<QualityTier, number> = {
  low: 5,
  medium: 8,
  high: 11,
  ultra: 12,
};

/**
 * Hero climbable trees + swingable vine network used by both the 3D scene builder
 * and the pure monkey AI state machine. Placed along clear sightlines around the
 * trails, Banana Grove, Papaya Terrace, Twin Falls, and Hidden Sanctuary.
 */
export function buildMonkeyTreeAndVineGraph(seed = 202604): {
  trees: MonkeyTreeAnchor[];
  vines: MonkeyVineAnchor[];
} {
  const rng = new SeededRng(seed + 4199);

  // Curated hero tree positions framing trails & monkey sightlines (never inside stream/bridges)
  const rawTrees: Array<{
    id: string;
    kind: 'banana' | 'papaya';
    x: number;
    z: number;
    scale: number;
    ripe: boolean;
  }> = [
    // Entrance Canopy Gate framing pair
    { id: 't-gate-1', kind: 'banana', x: 168.5, z: -16.8, scale: 1.08, ripe: true },
    { id: 't-gate-2', kind: 'banana', x: 175.0, z: -7.0, scale: 1.02, ripe: true },
    { id: 't-gate-3', kind: 'papaya', x: 180.5, z: -17.5, scale: 1.12, ripe: true },
    // Golden Banana Grove cluster (rich jump & swing playground right along main loop!)
    { id: 't-ban-1', kind: 'banana', x: 189.0, z: 4.5, scale: 1.12, ripe: true },
    { id: 't-ban-2', kind: 'banana', x: 194.5, z: 9.8, scale: 1.06, ripe: true },
    { id: 't-ban-3', kind: 'banana', x: 200.5, z: 1.2, scale: 1.16, ripe: true },
    { id: 't-ban-4', kind: 'banana', x: 205.5, z: 8.8, scale: 1.1, ripe: true },
    { id: 't-ban-5', kind: 'banana', x: 197.0, z: 15.2, scale: 1.04, ripe: false },
    { id: 't-ban-6', kind: 'banana', x: 209.5, z: -4.2, scale: 1.08, ripe: true },
    // Papaya Terrace orchard cluster
    { id: 't-pap-1', kind: 'papaya', x: 191.5, z: -20.5, scale: 1.14, ripe: true },
    { id: 't-pap-2', kind: 'papaya', x: 198.5, z: -27.5, scale: 1.22, ripe: true },
    { id: 't-pap-3', kind: 'papaya', x: 205.0, z: -23.0, scale: 1.1, ripe: true },
    { id: 't-pap-4', kind: 'papaya', x: 207.8, z: -36.5, scale: 1.18, ripe: true },
    { id: 't-pap-5', kind: 'papaya', x: 199.0, z: -38.5, scale: 1.08, ripe: false },
    { id: 't-pap-6', kind: 'banana', x: 211.5, z: -21.0, scale: 1.06, ripe: true },
    // Twin Falls Gorge canopy framing stream
    { id: 't-gorge-1', kind: 'banana', x: 229.5, z: -16.5, scale: 1.14, ripe: true },
    { id: 't-gorge-2', kind: 'papaya', x: 232.0, z: -7.5, scale: 1.18, ripe: true },
    { id: 't-gorge-3', kind: 'banana', x: 214.0, z: -4.5, scale: 1.02, ripe: true },
    // Hidden Monkey Sanctuary sacred grove
    { id: 't-sanc-1', kind: 'banana', x: 238.5, z: 16.5, scale: 1.16, ripe: true },
    { id: 't-sanc-2', kind: 'banana', x: 248.0, z: 7.5, scale: 1.14, ripe: true },
    { id: 't-sanc-3', kind: 'papaya', x: 248.8, z: 17.5, scale: 1.24, ripe: true },
    { id: 't-sanc-4', kind: 'banana', x: 237.5, z: 6.0, scale: 1.08, ripe: true },
  ];

  const trees: MonkeyTreeAnchor[] = rawTrees.map((t) => ({
    id: t.id,
    kind: t.kind,
    x: t.x,
    z: t.z,
    scale: t.scale,
    yaw: rng.range(0, Math.PI * 2),
    trunkRadius: (t.kind === 'banana' ? 0.34 : 0.24) * t.scale,
    branchY: (t.kind === 'banana' ? 3.55 : 4.55) * t.scale,
    hasRipeFruit: t.ripe,
    fruitOffsetAngle: rng.range(0, Math.PI * 2),
    neighbors: [],
  }));

  // Connect nearby jumpable pairs (3.5m..12.8m) so monkeys always leap cleanly between valid trees
  const treeMap = new Map(trees.map((t) => [t.id, t]));
  for (let i = 0; i < trees.length; i++) {
    for (let j = i + 1; j < trees.length; j++) {
      const a = trees[i];
      const b = trees[j];
      const d = Math.hypot(a.x - b.x, a.z - b.z);
      if (d >= 3.5 && d <= 12.8) {
        a.neighbors.push(b.id);
        b.neighbors.push(a.id);
      }
    }
  }

  // Hand-curated swingable vine pairs across scenic jungle gaps & trails
  const vinePairs: Array<[string, string, number]> = [
    ['t-gate-1', 't-gate-2', 1.5],
    ['t-gate-2', 't-gate-3', 1.4],
    ['t-ban-1', 't-ban-3', 1.6],
    ['t-ban-2', 't-ban-4', 1.7],
    ['t-ban-3', 't-ban-6', 1.5],
    ['t-ban-1', 't-ban-2', 1.2],
    ['t-pap-1', 't-pap-2', 1.6],
    ['t-pap-2', 't-pap-3', 1.4],
    ['t-pap-3', 't-pap-6', 1.5],
    ['t-pap-2', 't-pap-4', 1.6],
    ['t-gorge-1', 't-gorge-2', 1.5],
    ['t-gorge-3', 't-ban-6', 1.3],
    ['t-sanc-1', 't-sanc-2', 1.8],
    ['t-sanc-2', 't-sanc-3', 1.4],
    ['t-sanc-4', 't-sanc-1', 1.4],
  ];

  const vines: MonkeyVineAnchor[] = [];
  for (let i = 0; i < vinePairs.length; i++) {
    const [fromId, toId, dip] = vinePairs[i];
    const from = treeMap.get(fromId);
    const to = treeMap.get(toId);
    if (!from || !to) continue;
    vines.push({
      id: `vine-${i + 1}`,
      fromTreeId: fromId,
      toTreeId: toId,
      start: { x: from.x, y: from.branchY + 0.1, z: from.z },
      end: { x: to.x, y: to.branchY + 0.1, z: to.z },
      midDip: dip,
    });
  }

  return { trees, vines };
}

/** Sample a point along a sagging jungle vine curve (relative height offsets). */
export function sampleVinePoint(
  startX: number,
  startY: number,
  startZ: number,
  endX: number,
  endY: number,
  endZ: number,
  midDip: number,
  t: number,
): Vec3 {
  const c = clamp(t, 0, 1);
  return {
    x: startX + (endX - startX) * c,
    y: startY + (endY - startY) * c - 4 * c * (1 - c) * midDip,
    z: startZ + (endZ - startZ) * c,
  };
}

/** True when (x, z) is clear of stream water, bridge decks, waterfalls, and sanctuary totem. */
export function isClearForMonkeyFlora(x: number, z: number): boolean {
  if (sampleMonkeyStreamMask(x, z) > 0.08) return false;
  if (sampleMonkeyBridgeHeight(x, z) !== null) return false;
  if (Math.hypot(x - MONKEY_LANDMARKS.entranceArch.x, z - MONKEY_LANDMARKS.entranceArch.z) < 4.5) return false;
  if (Math.hypot(x - MONKEY_LANDMARKS.sanctuaryTotem.x, z - MONKEY_LANDMARKS.sanctuaryTotem.z) < 3.5) return false;
  if (Math.hypot(x - MONKEY_LANDMARKS.sanctuaryCenter.x, z - MONKEY_LANDMARKS.sanctuaryCenter.z) < 5.5) return false;
  return true;
}
