import { fractalNoise2 } from './random';
import { smoothstep, clamp } from './characterMath';
import {
  WATER_LEVEL,
  WORLD_LANDMARKS,
  WORLD_RADIUS,
  sampleBridgeHeight,
  samplePondMask,
  sampleRoadDistance,
  sampleTreehouseHeight,
} from './worldLayout';

export const DEFAULT_WORLD_SEED = 202604;

/**
 * Single source of truth for natural terrain height (excluding bridge & treehouse deck).
 * Used identically for terrain vertices, scatter grounding, Zuno, and camera floor clamp.
 */
export function groundHeightAt(x: number, z: number, seed = DEFAULT_WORLD_SEED): number {
  // Base gentle rolling meadow hills
  const n1 = fractalNoise2(x * 0.028, z * 0.028, seed, 4) - 0.5;
  const n2 = fractalNoise2(x * 0.075, z * 0.075, seed + 511, 2) - 0.5;
  let h = n1 * 3.4 + n2 * 0.45 + 0.55;

  // Flatten the Entrance Garden plaza around the fountain & spawn
  const entranceDist = Math.hypot(x - WORLD_LANDMARKS.fountain.x, z - 18.5);
  const entranceFlat = 1 - smoothstep(6, 15, entranceDist);
  h = h * (1 - entranceFlat) + 0.35 * entranceFlat;

  // Gentle rise toward the Bamboo Forest east hills
  const bambooDist = Math.hypot(x - 26, z - 1);
  const bambooRise = (1 - smoothstep(5, 22, bambooDist)) * 0.9;
  h += bambooRise;

  // Slight elevation around the Treehouse base
  const thDist = Math.hypot(x - WORLD_LANDMARKS.treehouse.x, z - WORLD_LANDMARKS.treehouse.z);
  const thFlat = 1 - smoothstep(4, 12, thDist);
  h = h * (1 - thFlat) + 0.65 * thFlat;

  // Cozy Secret Garden sanctuary basin
  const secretDist = Math.hypot(x - WORLD_LANDMARKS.secretShrine.x, z - WORLD_LANDMARKS.secretShrine.z);
  const secretFlat = 1 - smoothstep(5, 13, secretDist);
  h = h * (1 - secretFlat) + 1.1 * secretFlat;

  // Carve smooth Waterfall Valley pond bed below WATER_LEVEL
  const pond = samplePondMask(x, z);
  if (pond > 0) {
    h = h * (1 - pond) + (WATER_LEVEL - 1.55) * pond;
  }

  // Waterfall cliff rising smoothly behind the west edge of the pond
  const cliffDx = x - -38.5;
  const cliffDz = z - -5.5;
  const cliffDist = Math.hypot(cliffDx * 0.72, cliffDz * 0.68);
  const cliffMask = 1 - smoothstep(4.2, 13.5, cliffDist);
  h += cliffMask * 8.6;

  // Smooth the dirt paths slightly so walking feels crisp
  const roadDist = sampleRoadDistance(x, z);
  if (roadDist < 2.8 && pond < 0.25) {
    const roadBlend = 1 - smoothstep(1.2, 2.8, roadDist);
    h = h * (1 - roadBlend * 0.35) + Math.max(h, 0.25) * (roadBlend * 0.35);
  }

  // Surrounding dramatic mountain rim & Mountain/Sky ridge framing the entire open world
  const mtnRidgeDist = Math.hypot((x - 4) * 0.72, z - -94);
  if (mtnRidgeDist < 42) {
    const ridge = 1 - smoothstep(10, 42, mtnRidgeDist);
    const ridgeNoise = 0.75 + 0.55 * fractalNoise2(x * 0.045, z * 0.045, seed + 2027, 4);
    h += ridge * ridge * 24.0 * ridgeNoise;
  }

  // Rolling Emerald Grasslands gentle vistas
  const glDist = Math.hypot(x - 42, z - 38);
  if (glDist < 36) {
    const glMask = 1 - smoothstep(10, 36, glDist);
    h += glMask * Math.sin(x * 0.08) * Math.cos(z * 0.07) * 2.1;
  }

  // Wide winding outer mountain horizon
  const edgeDist = Math.hypot(x, z);
  if (edgeDist > WORLD_RADIUS - 36) {
    const rim = smoothstep(WORLD_RADIUS - 36, WORLD_RADIUS + 8, edgeDist);
    const rimNoise = 0.7 + 0.6 * fractalNoise2(x * 0.04, z * 0.04, seed + 1337, 4);
    h += rim * rim * 32.0 * rimNoise;
  }

  return h;
}

/**
 * Walkable surface height including the arched wooden bridge and Treehouse deck/ramp.
 */
export function walkableHeightAt(
  x: number,
  z: number,
  currentY = 0,
  seed = DEFAULT_WORLD_SEED,
): number {
  let h = groundHeightAt(x, z, seed);

  const bridgeY = sampleBridgeHeight(x, z);
  if (bridgeY !== null && bridgeY > h) {
    h = bridgeY;
  }

  const thY = sampleTreehouseHeight(x, z);
  if (thY !== null && currentY >= thY - 1.55 && thY > h) {
    h = thY;
  }

  return h;
}

/** Finite-difference surface normal for slope checks & vertex lighting. */
export function groundNormalAt(
  x: number,
  z: number,
  seed = DEFAULT_WORLD_SEED,
): { x: number; y: number; z: number } {
  const eps = 0.45;
  const hL = groundHeightAt(x - eps, z, seed);
  const hR = groundHeightAt(x + eps, z, seed);
  const hD = groundHeightAt(x, z - eps, seed);
  const hU = groundHeightAt(x, z + eps, seed);
  const nx = hL - hR;
  const ny = 2 * eps;
  const nz = hD - hU;
  const len = Math.hypot(nx, ny, nz) || 1;
  return { x: nx / len, y: ny / len, z: nz / len };
}

export function isWalkableWater(x: number, z: number, seed = DEFAULT_WORLD_SEED): boolean {
  if (sampleBridgeHeight(x, z) !== null) return false;
  return groundHeightAt(x, z, seed) < WATER_LEVEL - 0.15;
}

export function clampToWorldBounds(x: number, z: number): { x: number; z: number } {
  const maxR = WORLD_RADIUS - 12;
  const r = Math.hypot(x, z);
  if (r <= maxR) return { x, z };
  const s = maxR / r;
  return { x: clamp(x * s, -maxR, maxR), z: clamp(z * s, -maxR, maxR) };
}
