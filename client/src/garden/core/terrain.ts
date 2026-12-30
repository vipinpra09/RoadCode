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
import {
  DINOSAUR_ISLAND_CENTER,
  ISLAND_LANDMARKS,
  sampleDinosaurBridgeHeight,
  sampleDinosaurIslandMask,
  sampleDinosaurSeaMask,
  sampleIslandLagoonMask,
  sampleIslandObservationHeight,
} from './dinosaurIsland';
import {
  FROSTBOUND_ISLAND_CENTER,
  FROST_LANDMARKS,
  sampleFrostboundBridgeHeight,
  sampleFrostboundIslandMask,
  sampleFrostboundSeaMask,
  sampleFrozenLakeMask,
} from './frostboundIsland';
import {
  MONKEY_LANDMARKS,
  MONKEY_STREAM_WATER_Y,
  sampleMonkeyBridgeHeight,
  sampleMonkeyParadiseMask,
  sampleMonkeyStreamMask,
} from './monkeyParadise';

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

  // Surrounding dramatic Misty Mountains alpine range
  const mtnRidgeDist = Math.hypot((x - 16) * 0.65, z - -175);
  if (mtnRidgeDist < 85) {
    const ridge = 1 - smoothstep(18, 85, mtnRidgeDist);
    const ridgeNoise = 0.72 + 0.58 * fractalNoise2(x * 0.032, z * 0.032, seed + 2027, 4);
    h += ridge * ridge * 38.0 * ridgeNoise;
  }

  // Wild Savannah warm rolling plateau
  const savDist = Math.hypot(x - 155, z - 105);
  if (savDist < 72) {
    const savMask = 1 - smoothstep(20, 72, savDist);
    h += savMask * (1.8 + Math.sin(x * 0.04) * Math.cos(z * 0.04) * 1.4);
  }

  // Enchanted Forest undulating mystical hills
  const enchDist = Math.hypot(x - 165, z - -135);
  if (enchDist < 70) {
    const enchMask = 1 - smoothstep(18, 70, enchDist);
    h += enchMask * (2.6 + fractalNoise2(x * 0.05, z * 0.05, seed + 4441, 3) * 3.8);
  }

  // Hidden Islands coastal lagoon & sandy island mounds
  const islDist = Math.hypot(x - -165, z - 120);
  if (islDist < 68) {
    const islLagoon = 1 - smoothstep(28, 68, islDist);
    const mound1 = 1 - smoothstep(8, 22, Math.hypot(x - -165, z - 120));
    const mound2 = 1 - smoothstep(6, 16, Math.hypot(x - -186, z - 106));
    h = h * (1 - islLagoon * 0.7) + (WATER_LEVEL - 0.8) * (islLagoon * 0.7);
    h += Math.max(mound1, mound2) * 3.6;
  }

  // Dinosaur Island: carve surrounding sea bed & sculpt 7 prehistoric subregions
  const seaMask = sampleDinosaurSeaMask(x, z, seed);
  if (seaMask > 0) {
    h = h * (1 - seaMask) + (WATER_LEVEL - 2.4) * seaMask;
  }

  const dinoMask = sampleDinosaurIslandMask(x, z, seed);
  if (dinoMask > 0) {
    const dNoise = fractalNoise2(x * 0.042, z * 0.042, seed + 6101, 3);
    const micro = fractalNoise2(x * 0.11, z * 0.11, seed + 6311, 2) - 0.5;
    let islandH = WATER_LEVEL + 0.3 + dinoMask * (2.6 + dNoise * 2.2) + micro * 0.55;

    // A. Amber Cove gentle sandy landing beach
    const coveFlat = 1 - smoothstep(6, 19, Math.hypot(x - -156, z - -124));
    islandH = islandH * (1 - coveFlat) + 0.72 * coveFlat;

    // C. Sauropod Valley broad panoramic meadow bowl
    const valFlat = 1 - smoothstep(10, 24, Math.hypot(x - -196, z - -138));
    islandH = islandH * (1 - valFlat * 0.75) + 1.55 * (valFlat * 0.75);

    // D. Fossil Canyon stepped mesa walls framing a flat excavation floor
    const canDist = Math.hypot((x - -176) * 0.9, z - -170);
    const canFloor = 1 - smoothstep(6, 13, canDist);
    const canWall = smoothstep(11, 18, canDist) * (1 - smoothstep(20, 27, canDist));
    islandH = islandH * (1 - canFloor * 0.8) + 2.2 * (canFloor * 0.8) + canWall * 4.4;

    // E. Volcanic Ridge dramatic extinct peak with gentle caldera depression
    const volcDist = Math.hypot(x - ISLAND_LANDMARKS.volcanoPeak.x, z - ISLAND_LANDMARKS.volcanoPeak.z);
    if (volcDist < 34) {
      const cone = 1 - smoothstep(4.5, 34, volcDist);
      const caldera = 1 - smoothstep(2.0, 7.5, volcDist);
      islandH += cone * cone * 19.5 - caldera * 3.8;
    }

    // G. Waterfall Lagoon carved turquoise basin + mossy waterfall cliff
    const lagMask = sampleIslandLagoonMask(x, z);
    if (lagMask > 0) {
      islandH = islandH * (1 - lagMask) + (WATER_LEVEL - 1.65) * lagMask;
    }
    const wfCliffDist = Math.hypot(x - -218.5, z - -105.5);
    const wfCliff = 1 - smoothstep(4.5, 13.5, wfCliffDist);
    islandH += wfCliff * 8.2;

    // Keep Observation ramp base smoothly grounded
    const obsDist = Math.hypot(x - -170, z - -132);
    const obsFlat = 1 - smoothstep(3, 9, obsDist);
    islandH = islandH * (1 - obsFlat * 0.6) + 1.6 * (obsFlat * 0.6);

    // Blend smoothly down into surrounding seabed at shoreline
    const shoreBlend = smoothstep(0.0, 0.36, dinoMask);
    const edgeDrop = Math.hypot(x - DINOSAUR_ISLAND_CENTER.x, z - DINOSAUR_ISLAND_CENTER.z) < 76 ? islandH : h;
    h = h * (1 - shoreBlend) + edgeDrop * shoreBlend;
  }

  // Frostbound Island — The Ice Age: icy sea strait & 7 snowy glacial subregions
  const frostSea = sampleFrostboundSeaMask(x, z, seed);
  if (frostSea > 0) {
    h = h * (1 - frostSea) + (WATER_LEVEL - 2.3) * frostSea;
  }

  // Keep mainland Frostbound ferry landing & adjacent bridgehead promenade dry and level
  const padT = Math.max(0, Math.min(1, ((x - -4) * 10 + (z - 113.5) * -1.5) / (10 * 10 + 1.5 * 1.5)));
  const padPx = -4 + padT * 10;
  const padPz = 113.5 + padT * -1.5;
  const fMainPad = 1 - smoothstep(4.0, 12.0, Math.hypot(x - padPx, z - padPz));
  if (fMainPad > 0) {
    h = h * (1 - fMainPad) + 0.72 * fMainPad;
  }

  const frostMask = sampleFrostboundIslandMask(x, z, seed);
  if (frostMask > 0) {
    const fNoise = fractalNoise2(x * 0.04, z * 0.04, seed + 7213, 3);
    const fMicro = fractalNoise2(x * 0.12, z * 0.12, seed + 7417, 2) - 0.5;
    let iceH = WATER_LEVEL + 0.45 + frostMask * (2.5 + fNoise * 2.1) + fMicro * 0.48;

    // 1. Frosthaven Village gentle snow-packed cove shelf for cozy igloos & campfire
    const vilFlat = 1 - smoothstep(8, 22, Math.hypot(x - -4, z - 165));
    iceH = iceH * (1 - vilFlat * 0.85) + 1.05 * (vilFlat * 0.85);

    // 2. Mammoth Valley broad windswept grazing bowl
    const valFlat = 1 - smoothstep(10, 26, Math.hypot(x - -28, z - 196));
    iceH = iceH * (1 - valFlat * 0.78) + 1.95 * (valFlat * 0.78);

    // 3. Sabertooth Forest rolling pine hills
    const forestDist = Math.hypot(x - 24, z - 184);
    if (forestDist < 24) {
      const fHill = 1 - smoothstep(5, 24, forestDist);
      iceH += fHill * (1.2 + fMicro * 1.1);
    }

    // 5. Glacier Mountains dramatic alpine ridge & spires across southern interior
    const glDist = Math.hypot((x - -8) * 0.78, z - 234);
    if (glDist < 34) {
      const glRise = 1 - smoothstep(7, 34, glDist);
      const glNoise = 0.78 + 0.45 * fractalNoise2(x * 0.05, z * 0.05, seed + 7823, 3);
      iceH += glRise * glRise * 12.5 * glNoise;
    }

    // 6. Crystal Caverns flat explorable entrance apron & interior chamber carved into glacier wall
    const cavDist = Math.hypot(x - FROST_LANDMARKS.cavernInterior.x, z - (FROST_LANDMARKS.cavernInterior.z - 2.2));
    const cavFlat = 1 - smoothstep(5.5, 11.5, cavDist);
    iceH = iceH * (1 - cavFlat * 0.9) + 3.2 * (cavFlat * 0.9);
    const cavEntFlat = 1 - smoothstep(4, 10, Math.hypot(x - FROST_LANDMARKS.cavernEntrance.x, z - FROST_LANDMARKS.cavernEntrance.z));
    iceH = iceH * (1 - cavEntFlat * 0.85) + 2.6 * (cavEntFlat * 0.85);

    // 7. Yeti's Peak commanding misty summit overlooking the entire snowy island
    const yetiDist = Math.hypot(x - FROST_LANDMARKS.yetiPeak.x, z - FROST_LANDMARKS.yetiPeak.z);
    if (yetiDist < 30) {
      const yCone = 1 - smoothstep(5.5, 30, yetiDist);
      const yFlat = 1 - smoothstep(2.5, 7.5, yetiDist);
      iceH += yCone * yCone * 16.5;
      iceH = iceH * (1 - yFlat * 0.35) + 17.5 * (yFlat * 0.35);
    }

    // Frozen waterfall cliff rising south-east of Frozen Crystal Lake
    const fwDist = Math.hypot(x - 25.5, z - 228.5);
    if (fwDist < 15) {
      const fw = 1 - smoothstep(4.5, 15, fwDist);
      iceH += fw * 9.8;
    }

    // 4. Frozen Crystal Lake — flatten AFTER mountain & cliff adjustments so the ice plane at y=0.45 is never buried!
    const lakeMask = sampleFrozenLakeMask(x, z);
    if (lakeMask > 0) {
      iceH = iceH * (1 - lakeMask) + 0.38 * lakeMask;
    }

    const shoreBlend = smoothstep(0.0, 0.34, frostMask);
    const edgeDrop = Math.hypot(x - FROSTBOUND_ISLAND_CENTER.x, z - FROSTBOUND_ISLAND_CENTER.z) < 78 ? iceH : h;
    h = h * (1 - shoreBlend) + edgeDrop * shoreBlend;
  }

  // Monkey Paradise — East Tropical Rainforest valley, stream, Twin Falls & Hidden Sanctuary
  const monkeyMask = sampleMonkeyParadiseMask(x, z, seed);
  if (monkeyMask > 0) {
    const jNoise = fractalNoise2(x * 0.045, z * 0.045, seed + 8821, 3);
    const jMicro = fractalNoise2(x * 0.11, z * 0.11, seed + 8941, 2) - 0.5;
    let jungleH = 0.65 + jNoise * 2.1 + jMicro * 0.35;

    // Flat sunny Golden Banana Grove clearing
    const banFlat = 1 - smoothstep(8, 22, Math.hypot(x - 196, z - 4));
    jungleH = jungleH * (1 - banFlat * 0.72) + 0.85 * (banFlat * 0.72);

    // Gentle terraced slope rising northward for Papaya Terrace orchard
    const papHill = 1 - smoothstep(8, 26, Math.hypot(x - 204, z - -34));
    jungleH += papHill * 3.1;

    // Twin Falls cliff rising cleanly north of upper plunge pool
    const cliffDist = Math.hypot((x - 223.0) * 0.72, z - -35.5);
    const cliffRise = 1 - smoothstep(5.0, 14.5, cliffDist);
    jungleH += cliffRise * 9.8;

    // Hidden Monkey Sanctuary tranquil elevated clearing
    const sancFlat = 1 - smoothstep(5, 13, Math.hypot(x - MONKEY_LANDMARKS.sanctuaryCenter.x, z - MONKEY_LANDMARKS.sanctuaryCenter.z));
    jungleH = jungleH * (1 - sancFlat * 0.85) + 1.08 * (sancFlat * 0.85);

    // Winding turquoise stream channel & waterfall plunge pools carved cleanly below water level
    const stream = sampleMonkeyStreamMask(x, z);
    if (stream > 0) {
      jungleH = jungleH * (1 - stream) + (MONKEY_STREAM_WATER_Y - 1.25) * stream;
    }

    const blend = smoothstep(0.0, 0.35, monkeyMask);
    h = h * (1 - blend) + jungleH * blend;
  }

  // Wide distant outer horizon mountains framing the entire open world
  const edgeDist = Math.hypot(x, z);
  if (edgeDist > WORLD_RADIUS - 70) {
    const rim = smoothstep(WORLD_RADIUS - 70, WORLD_RADIUS + 20, edgeDist);
    const rimNoise = 0.7 + 0.6 * fractalNoise2(x * 0.025, z * 0.025, seed + 1337, 4);
    h += rim * rim * 48.0 * rimNoise;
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

  const dinoBridgeY = sampleDinosaurBridgeHeight(x, z);
  if (dinoBridgeY !== null && dinoBridgeY > h) {
    h = dinoBridgeY;
  }

  const frostBridgeY = sampleFrostboundBridgeHeight(x, z);
  if (frostBridgeY !== null && frostBridgeY > h) {
    h = frostBridgeY;
  }

  const monkeyBridgeY = sampleMonkeyBridgeHeight(x, z);
  if (monkeyBridgeY !== null && monkeyBridgeY > h) {
    h = monkeyBridgeY;
  }

  const thY = sampleTreehouseHeight(x, z);
  if (thY !== null && currentY >= thY - 1.55 && thY > h) {
    h = thY;
  }

  const obsY = sampleIslandObservationHeight(x, z);
  if (obsY !== null && currentY >= obsY - 1.8 && obsY > h) {
    h = obsY;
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
  if (sampleDinosaurBridgeHeight(x, z) !== null) return false;
  if (sampleFrostboundBridgeHeight(x, z) !== null) return false;
  if (sampleMonkeyBridgeHeight(x, z) !== null) return false;
  if (sampleIslandObservationHeight(x, z) !== null) return false;
  return groundHeightAt(x, z, seed) < WATER_LEVEL - 0.15;
}

export function clampToWorldBounds(x: number, z: number): { x: number; z: number } {
  const maxR = WORLD_RADIUS - 12;
  const r = Math.hypot(x, z);
  if (r <= maxR) return { x, z };
  const s = maxR / r;
  return { x: clamp(x * s, -maxR, maxR), z: clamp(z * s, -maxR, maxR) };
}
