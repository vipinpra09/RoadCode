import type { GardenAreaDef, GardenAreaId, Vec2 } from './types';
import { distToPolyline } from './characterMath';

export const WORLD_RADIUS = 148;
export const WATER_LEVEL = -0.35;

/**
 * Seven seamlessly connected open-world regions forming a vast fantasy nature adventure.
 * Existing core coordinates stay grounded while rolling valleys, grasslands, rivers,
 * and alpine mountains dramatically expand exploration scale.
 */
export const GARDEN_AREAS: readonly GardenAreaDef[] = [
  {
    id: 'entrance',
    name: 'Grand Flower Valley',
    subtitle: 'Colorful blossom fields, welcome arch & tranquil fountain',
    center: { x: 0, z: 18 },
    radius: 26,
    accentColor: '#f472b6',
  },
  {
    id: 'grasslands',
    name: 'Emerald Grasslands',
    subtitle: 'Wide sunlit rolling meadows, fences & open skies',
    center: { x: 42, z: 38 },
    radius: 30,
    accentColor: '#34d399',
  },
  {
    id: 'waterfall',
    name: 'Waterfall & Lake Valley',
    subtitle: 'Grand cascade, reflective lake, river & cedar bridge',
    center: { x: -28, z: -2 },
    radius: 24,
    accentColor: '#38bdf8',
  },
  {
    id: 'bamboo',
    name: 'Bamboo Forest',
    subtitle: "Zuno's favorite sunlit grove & hidden Coding Cave",
    center: { x: 28, z: 2 },
    radius: 24,
    accentColor: '#a3e635',
  },
  {
    id: 'treehouse',
    name: 'Treehouse Village',
    subtitle: "Elevated canopy decks, sky bridges & Zuno's personal home",
    center: { x: 6, z: -26 },
    radius: 18,
    accentColor: '#fbbf24',
  },
  {
    id: 'secret',
    name: 'Ancient Forest & Ruins',
    subtitle: 'Overgrown stone temple, glowing runes & sanctuary vault',
    center: { x: -26, z: -36 },
    radius: 20,
    accentColor: '#c084fc',
    locked: true,
  },
  {
    id: 'mountain',
    name: 'Mountain & Sky Region',
    subtitle: 'Alpine ridges, drifting mist & panoramic world viewpoint',
    center: { x: 8, z: -78 },
    radius: 34,
    accentColor: '#93c5fd',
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
  // Treehouse Village -> Mountain & Sky Region panoramic trail
  [
    { x: 12, z: -26 },
    { x: 16, z: -38 },
    { x: 14, z: -52 },
    { x: 8, z: -66 },
    { x: 6, z: -78 },
    { x: -6, z: -86 },
  ],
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

/** Returns area definition if the player/Zuno is inside one of the 5 areas. */
export function detectAreaAt(x: number, z: number): GardenAreaDef {
  let best: GardenAreaDef = GARDEN_AREAS[0];
  let bestScore = Infinity;
  for (const area of GARDEN_AREAS) {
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
