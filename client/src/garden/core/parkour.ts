import type { GardenAreaId } from './types';

export type ParkourDifficulty = 'Beginner' | 'Intermediate' | 'Advanced' | 'Expert';

export interface ParkourPlatform {
  id: string;
  x: number;
  y: number;
  z: number;
  w: number;
  d: number;
  style: 'wood' | 'stone' | 'bamboo' | 'crystal';
  checkpoint?: boolean;
  finish?: boolean;
  moveAxis?: 'x' | 'y' | 'z';
  moveAmp?: number;
  moveSpeed?: number;
  phase?: number;
}

export interface ParkourCourseDef {
  id: string;
  name: string;
  areaId: GardenAreaId;
  difficulty: ParkourDifficulty;
  start: { x: number; y: number; z: number };
  rewardText: string;
  platforms: ParkourPlatform[];
}

export const PARKOUR_COURSES: readonly ParkourCourseDef[] = [
  {
    id: 'welcome-hops',
    name: 'Meadow Stepping Stones',
    areaId: 'entrance',
    difficulty: 'Beginner',
    start: { x: -8.5, y: 0.6, z: 24.5 },
    rewardText: 'Unlocks Golden Crown & Home Trophy',
    platforms: [
      { id: 'w1', x: -8.5, y: 1.0, z: 21.8, w: 2.3, d: 2.3, style: 'wood', checkpoint: true },
      { id: 'w2', x: -9.8, y: 1.55, z: 19.1, w: 2.0, d: 2.0, style: 'stone' },
      { id: 'w3', x: -8.0, y: 2.15, z: 16.5, w: 2.0, d: 2.0, style: 'wood', checkpoint: true },
      { id: 'w4', x: -6.2, y: 2.75, z: 14.0, w: 2.2, d: 2.2, style: 'stone', finish: true },
    ],
  },
  {
    id: 'bamboo-canopy',
    name: 'Bamboo Skyway',
    areaId: 'bamboo',
    difficulty: 'Intermediate',
    start: { x: 18.0, y: 1.2, z: -4.5 },
    rewardText: '+20 Zuno Bond & Bamboo Reward',
    platforms: [
      { id: 'b1', x: 18.0, y: 1.9, z: -7.0, w: 2.2, d: 2.2, style: 'bamboo', checkpoint: true },
      { id: 'b2', x: 20.4, y: 2.6, z: -8.8, w: 1.9, d: 1.9, style: 'bamboo', moveAxis: 'x', moveAmp: 1.4, moveSpeed: 1.15, phase: 0 },
      { id: 'b3', x: 22.8, y: 3.3, z: -6.6, w: 2.1, d: 2.1, style: 'wood', checkpoint: true },
      { id: 'b4', x: 24.8, y: 4.1, z: -4.2, w: 2.4, d: 2.4, style: 'bamboo', finish: true },
    ],
  },
  {
    id: 'waterfall-leap',
    name: 'Cascade Crossing',
    areaId: 'waterfall',
    difficulty: 'Advanced',
    start: { x: -16.2, y: 0.7, z: -7.5 },
    rewardText: 'Unlocks Waterfall Glory reward',
    platforms: [
      { id: 'wf1', x: -18.5, y: 1.5, z: -9.2, w: 1.9, d: 1.9, style: 'stone', checkpoint: true },
      { id: 'wf2', x: -21.2, y: 2.2, z: -10.8, w: 1.75, d: 1.75, style: 'stone', moveAxis: 'y', moveAmp: 0.65, moveSpeed: 1.3, phase: 0.6 },
      { id: 'wf3', x: -24.0, y: 2.9, z: -10.4, w: 1.9, d: 1.9, style: 'wood', checkpoint: true },
      { id: 'wf4', x: -26.8, y: 3.6, z: -11.8, w: 2.3, d: 2.3, style: 'stone', finish: true },
    ],
  },
  {
    id: 'ancient-ascent',
    name: 'Sanctuary Spire',
    areaId: 'secret',
    difficulty: 'Expert',
    start: { x: -29.5, y: 1.2, z: -29.5 },
    rewardText: 'Master Parkour glory & Mystery reward',
    platforms: [
      { id: 'a1', x: -31.8, y: 2.1, z: -31.8, w: 1.75, d: 1.75, style: 'crystal', checkpoint: true },
      { id: 'a2', x: -33.2, y: 3.0, z: -34.4, w: 1.65, d: 1.65, style: 'crystal', moveAxis: 'z', moveAmp: 1.5, moveSpeed: 1.4, phase: 1.2 },
      { id: 'a3', x: -30.8, y: 3.9, z: -36.8, w: 1.75, d: 1.75, style: 'crystal', checkpoint: true },
      { id: 'a4', x: -28.0, y: 4.8, z: -36.5, w: 2.2, d: 2.2, style: 'crystal', finish: true },
    ],
  },
];

export function samplePlatformPosition(
  p: ParkourPlatform,
  elapsed: number,
): { x: number; y: number; z: number } {
  if (!p.moveAxis || !p.moveAmp || !p.moveSpeed) {
    return { x: p.x, y: p.y, z: p.z };
  }
  const offset = Math.sin(elapsed * p.moveSpeed + (p.phase ?? 0)) * p.moveAmp;
  return {
    x: p.x + (p.moveAxis === 'x' ? offset : 0),
    y: p.y + (p.moveAxis === 'y' ? offset : 0),
    z: p.z + (p.moveAxis === 'z' ? offset : 0),
  };
}

/**
 * Checks if player feet (px, py, pz) stand on top of any parkour platform.
 * Returns the platform & live surface Y when supported.
 */
export function findSupportingParkourPlatform(
  px: number,
  py: number,
  pz: number,
  elapsed: number,
): { course: ParkourCourseDef; platform: ParkourPlatform; surfaceY: number } | null {
  for (const course of PARKOUR_COURSES) {
    for (const platform of course.platforms) {
      const pos = samplePlatformPosition(platform, elapsed);
      const halfW = platform.w * 0.5 + 0.32;
      const halfD = platform.d * 0.5 + 0.32;
      if (Math.abs(px - pos.x) <= halfW && Math.abs(pz - pos.z) <= halfD) {
        if (py >= pos.y - 0.65 && py <= pos.y + 0.55) {
          return { course, platform, surfaceY: pos.y };
        }
      }
    }
  }
  return null;
}
