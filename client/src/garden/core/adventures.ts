import type { GardenAreaId } from './types';

export interface TreasureChestDef {
  id: string;
  label: string;
  areaId: GardenAreaId;
  x: number;
  z: number;
  yOffset?: number;
  clue: string;
  rewardText: string;
  rewardBamboo: number;
  rewardBond: number;
  codingThemed?: boolean;
  requiresPuzzle?: boolean;
}

export interface SecretCaveDef {
  id: string;
  name: string;
  areaId: GardenAreaId;
  entranceX: number;
  entranceZ: number;
  interiorX: number;
  interiorZ: number;
  hint: string;
  codingThemed?: boolean;
}

export interface RunePillarDef {
  id: string;
  label: string;
  x: number;
  z: number;
  targetStep: number; // 0..3 rotation alignment
  glyph: string;
}

export const SECRET_CAVES: readonly SecretCaveDef[] = [
  {
    id: 'waterfall-cavern',
    name: 'Whispering Waterfall Cavern',
    areaId: 'waterfall',
    entranceX: -31.8,
    entranceZ: -4.8,
    interiorX: -34.2,
    interiorZ: -4.8,
    hint: 'Step behind the misty curtain of the waterfall.',
  },
  {
    id: 'coding-cave',
    name: 'Ancient Coding Cave',
    areaId: 'bamboo',
    entranceX: 33.0,
    entranceZ: -10.5,
    interiorX: 35.8,
    interiorZ: -12.0,
    hint: 'Look past the eastern glowing bamboo stalks where cyan runes shimmer.',
    codingThemed: true,
  },
];

export const TREASURE_CHESTS: readonly TreasureChestDef[] = [
  {
    id: 'chest-meadow',
    label: 'Welcome Meadow Chest',
    areaId: 'entrance',
    x: -11.2,
    z: 18.8,
    clue: 'Rest beside the cozy wooden cabin, tucked behind its blooming side.',
    rewardText: '+3 Fresh Bamboo & +12 Zuno Bond',
    rewardBamboo: 3,
    rewardBond: 12,
  },
  {
    id: 'chest-waterfall-cave',
    label: 'Mist Grotto Chest',
    areaId: 'waterfall',
    x: -34.0,
    z: -4.8,
    clue: 'Hidden where rushing water meets the mossy stone cliff.',
    rewardText: '+3 Bamboo, +15 Bond & Rare Discovery',
    rewardBamboo: 3,
    rewardBond: 15,
  },
  {
    id: 'chest-coding-cave',
    label: 'Developer Relic Chest',
    areaId: 'bamboo',
    x: 34.8,
    z: -11.6,
    clue: 'Enter the glowing Coding Cave past the eastern bamboo forest.',
    rewardText: 'Unlocks Roadcode Cyber Pack & +18 Bond',
    rewardBamboo: 4,
    rewardBond: 18,
    codingThemed: true,
  },
  {
    id: 'chest-treehouse',
    label: "Zuno's Attic Chest",
    areaId: 'treehouse',
    x: 8.6,
    z: -27.2,
    yOffset: 3.45,
    clue: 'Climb the ramp into Treehouse Village and peek behind Zuno’s home.',
    rewardText: '+3 Bamboo & +15 Zuno Bond',
    rewardBamboo: 3,
    rewardBond: 15,
  },
  {
    id: 'chest-ancient-vault',
    label: 'Ancient Sanctuary Vault',
    areaId: 'secret',
    x: -25.5,
    z: -39.2,
    clue: 'Align all three glowing Rune Pillars in the Ancient Mystery Garden.',
    rewardText: 'Unlocks Mystic Rune Hat & +25 Bond',
    rewardBamboo: 5,
    rewardBond: 25,
    requiresPuzzle: true,
  },
];

/** Three rotating rune pillars inside the Secret Garden. Align all 3 to glyph "✦" (step 0). */
export const RUNE_PILLARS: readonly RunePillarDef[] = [
  { id: 'rune-1', label: 'Alpha Rune Pillar', x: -29.0, z: -34.2, targetStep: 0, glyph: '<>' },
  { id: 'rune-2', label: 'Logic Rune Pillar', x: -25.5, z: -30.5, targetStep: 0, glyph: '{ }' },
  { id: 'rune-3', label: 'Loop Rune Pillar', x: -21.8, z: -34.2, targetStep: 0, glyph: '∞' },
];

export const INITIAL_RUNE_STEPS: Record<string, number> = {
  'rune-1': 2,
  'rune-2': 1,
  'rune-3': 3,
};

export function isRunePuzzleSolved(steps: Record<string, number>): boolean {
  return RUNE_PILLARS.every((p) => ((steps[p.id] ?? 0) % 4) === p.targetStep);
}

export const DEVELOPER_CABIN_LORE = {
  x: -13.5,
  z: 13.5,
  title: "Developer's Cabin Log",
  notes: [
    '“Every great roadmap begins with a single curiosity-driven step.”',
    '“Secret Tip: Press E near the glowing pillars in the Mystery Garden to align their code runes.”',
    '“Zuno loves the eastern Bamboo Forest — listen closely for the humming Coding Cave!”',
  ],
};

export const PANDA_HOME_POS = {
  x: 4.5,
  z: -24.8,
  y: 3.4,
};
