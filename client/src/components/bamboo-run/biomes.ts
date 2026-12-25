import type { BiomeId } from './types';

export interface BiomePalette {
  id: BiomeId;
  name: string;
  skyTop: string;
  skyMid: string;
  skyBottom: string;
  floorNear: string;
  floorFar: string;
  pathNear: string;
  pathFar: string;
  rail: string;
  hill: string;
  stalkLight: string;
  stalkMid: string;
  stalkDark: string;
  fog: string;
  leaf: string;
}

export const BIOME_SEGMENT_METERS = 300;
export const BIOME_ORDER: BiomeId[] = [
  'bamboo_forest',
  'ancient_temple',
  'mountain_bridge',
  'waterfall_valley',
  'dark_jungle',
];

export const LIGHT_BIOMES: Record<BiomeId, BiomePalette> = {
  bamboo_forest: {
    id: 'bamboo_forest',
    name: 'Bamboo Forest',
    skyTop: '#86efac',
    skyMid: '#dcfce7',
    skyBottom: '#fef9c3',
    floorNear: '#11522a',
    floorFar: '#4ade80',
    pathNear: '#9d7c50',
    pathFar: '#e5d0ab',
    rail: '#15803d',
    hill: '#6ee7b7',
    stalkLight: '#4ade80',
    stalkMid: '#16a34a',
    stalkDark: '#14532d',
    fog: '#dcfce7',
    leaf: '#16a34a',
  },
  ancient_temple: {
    id: 'ancient_temple',
    name: 'Ancient Temple',
    skyTop: '#fde68a',
    skyMid: '#fef3c7',
    skyBottom: '#d9f99d',
    floorNear: '#2f3e2e',
    floorFar: '#84a98c',
    pathNear: '#78716c',
    pathFar: '#d6d3d1',
    rail: '#57534e',
    hill: '#a3b18a',
    stalkLight: '#a8a29e',
    stalkMid: '#78716c',
    stalkDark: '#44403c',
    fog: '#fef3c7',
    leaf: '#65a30d',
  },
  mountain_bridge: {
    id: 'mountain_bridge',
    name: 'Mountain Bridge',
    skyTop: '#7dd3fc',
    skyMid: '#bae6fd',
    skyBottom: '#e0f2fe',
    floorNear: '#1e3a5f',
    floorFar: '#60a5fa',
    pathNear: '#78350f',
    pathFar: '#d97706',
    rail: '#92400e',
    hill: '#94a3b8',
    stalkLight: '#d6b88d',
    stalkMid: '#b45309',
    stalkDark: '#78350f',
    fog: '#e0f2fe',
    leaf: '#22c55e',
  },
  waterfall_valley: {
    id: 'waterfall_valley',
    name: 'Waterfall Valley',
    skyTop: '#5eead4',
    skyMid: '#ccfbf1',
    skyBottom: '#e0f2fe',
    floorNear: '#0f4c5c',
    floorFar: '#2dd4bf',
    pathNear: '#475569',
    pathFar: '#cbd5e1',
    rail: '#0f766e',
    hill: '#5eead4',
    stalkLight: '#38bdf8',
    stalkMid: '#0ea5e9',
    stalkDark: '#0369a1',
    fog: '#ccfbf1',
    leaf: '#10b981',
  },
  dark_jungle: {
    id: 'dark_jungle',
    name: 'Dark Jungle',
    skyTop: '#06140e',
    skyMid: '#0d261b',
    skyBottom: '#1c4430',
    floorNear: '#06100b',
    floorFar: '#123020',
    pathNear: '#2a372e',
    pathFar: '#17231b',
    rail: '#1f6a37',
    hill: '#133a24',
    stalkLight: '#3fa35b',
    stalkMid: '#1f6a37',
    stalkDark: '#0b2915',
    fog: '#143322',
    leaf: '#3fa35b',
  },
};

export const DARK_BIOMES: Record<BiomeId, BiomePalette> = {
  bamboo_forest: {
    id: 'bamboo_forest',
    name: 'Bamboo Forest',
    skyTop: '#040d09',
    skyMid: '#0b2016',
    skyBottom: '#193c28',
    floorNear: '#06100b',
    floorFar: '#102619',
    pathNear: '#313d34',
    pathFar: '#142019',
    rail: '#1f6a37',
    hill: '#143824',
    stalkLight: '#3fa35b',
    stalkMid: '#1f6a37',
    stalkDark: '#0b2915',
    fog: '#10281a',
    leaf: '#3da35d',
  },
  ancient_temple: {
    id: 'ancient_temple',
    name: 'Ancient Temple',
    skyTop: '#14110b',
    skyMid: '#262015',
    skyBottom: '#332d1f',
    floorNear: '#12100c',
    floorFar: '#27231b',
    pathNear: '#44403c',
    pathFar: '#1c1917',
    rail: '#57534e',
    hill: '#292524',
    stalkLight: '#a8a29e',
    stalkMid: '#57534e',
    stalkDark: '#292524',
    fog: '#262015',
    leaf: '#65a30d',
  },
  mountain_bridge: {
    id: 'mountain_bridge',
    name: 'Mountain Bridge',
    skyTop: '#07111f',
    skyMid: '#0f233b',
    skyBottom: '#1c3b5e',
    floorNear: '#08121f',
    floorFar: '#152b44',
    pathNear: '#5c3317',
    pathFar: '#29170a',
    rail: '#78350f',
    hill: '#1e293b',
    stalkLight: '#b45309',
    stalkMid: '#78350f',
    stalkDark: '#451a03',
    fog: '#132a45',
    leaf: '#3da35d',
  },
  waterfall_valley: {
    id: 'waterfall_valley',
    name: 'Waterfall Valley',
    skyTop: '#041418',
    skyMid: '#0a2930',
    skyBottom: '#12414a',
    floorNear: '#051519',
    floorFar: '#0d3138',
    pathNear: '#334155',
    pathFar: '#0f172a',
    rail: '#0d9488',
    hill: '#115e59',
    stalkLight: '#2dd4bf',
    stalkMid: '#0f766e',
    stalkDark: '#042f2e',
    fog: '#0d3138',
    leaf: '#2dd4bf',
  },
  dark_jungle: {
    id: 'dark_jungle',
    name: 'Dark Jungle',
    skyTop: '#020806',
    skyMid: '#071911',
    skyBottom: '#103020',
    floorNear: '#030a07',
    floorFar: '#0a1f15',
    pathNear: '#202b24',
    pathFar: '#0f1812',
    rail: '#22c55e',
    hill: '#0b2217',
    stalkLight: '#4ade80',
    stalkMid: '#15803d',
    stalkDark: '#052e16',
    fog: '#0c2418',
    leaf: '#4ade80',
  },
};

function parseHex(hex: string): [number, number, number] {
  const clean = hex.replace('#', '');
  const num = parseInt(clean, 16);
  return [(num >> 16) & 255, (num >> 8) & 255, num & 255];
}

export function lerpHex(a: string, b: string, t: number): string {
  const clamped = Math.min(1, Math.max(0, t));
  const [ar, ag, ab] = parseHex(a);
  const [br, bg, bb] = parseHex(b);
  const r = Math.round(ar + (br - ar) * clamped);
  const g = Math.round(ag + (bg - ag) * clamped);
  const bl = Math.round(ab + (bb - ab) * clamped);
  return `rgb(${r}, ${g}, ${bl})`;
}

export function getBlendedBiomePalette(
  distanceMeters: number,
  isDark: boolean,
): BiomePalette {
  const table = isDark ? DARK_BIOMES : LIGHT_BIOMES;
  const segmentFloat = distanceMeters / BIOME_SEGMENT_METERS;
  const idx = Math.floor(segmentFloat) % BIOME_ORDER.length;
  const nextIdx = (idx + 1) % BIOME_ORDER.length;
  const localT = segmentFloat - Math.floor(segmentFloat);

  // Hold biome cleanly for first 78% of segment, smoothly cross-fade last 22%
  const blend = localT > 0.78 ? (localT - 0.78) / 0.22 : 0;
  const curr = table[BIOME_ORDER[idx]];
  if (blend <= 0) return curr;

  const next = table[BIOME_ORDER[nextIdx]];
  return {
    id: blend > 0.5 ? next.id : curr.id,
    name: blend > 0.5 ? next.name : curr.name,
    skyTop: lerpHex(curr.skyTop, next.skyTop, blend),
    skyMid: lerpHex(curr.skyMid, next.skyMid, blend),
    skyBottom: lerpHex(curr.skyBottom, next.skyBottom, blend),
    floorNear: lerpHex(curr.floorNear, next.floorNear, blend),
    floorFar: lerpHex(curr.floorFar, next.floorFar, blend),
    pathNear: lerpHex(curr.pathNear, next.pathNear, blend),
    pathFar: lerpHex(curr.pathFar, next.pathFar, blend),
    rail: lerpHex(curr.rail, next.rail, blend),
    hill: lerpHex(curr.hill, next.hill, blend),
    stalkLight: lerpHex(curr.stalkLight, next.stalkLight, blend),
    stalkMid: lerpHex(curr.stalkMid, next.stalkMid, blend),
    stalkDark: lerpHex(curr.stalkDark, next.stalkDark, blend),
    fog: lerpHex(curr.fog, next.fog, blend),
    leaf: lerpHex(curr.leaf, next.leaf, blend),
  };
}
