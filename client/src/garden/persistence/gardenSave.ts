import {
  DEFAULT_SETTINGS,
  GardenSaveSchema,
  SAVE_VERSION,
  type GardenSaveData,
} from '../core/types';
import { WORLD_LANDMARKS } from '../core/worldLayout';
import { DEFAULT_WORLD_SEED, groundHeightAt } from '../core/terrain';

const SAVE_KEY = 'roadcode.garden.save.v1';

export function createInitialSaveData(seed = DEFAULT_WORLD_SEED): GardenSaveData {
  const spawnY = groundHeightAt(WORLD_LANDMARKS.spawn.x, WORLD_LANDMARKS.spawn.z, seed);
  return {
    version: SAVE_VERSION,
    seed,
    player: {
      x: WORLD_LANDMARKS.spawn.x,
      y: spawnY,
      z: WORLD_LANDMARKS.spawn.z,
      yaw: WORLD_LANDMARKS.spawn.yaw,
    },
    zuno: {
      x: WORLD_LANDMARKS.spawn.x + 2.2,
      z: WORLD_LANDMARKS.spawn.z - 1.6,
      commandMode: 'follow',
      bond: 20,
      happiness: 82,
      hunger: 75,
      petCount: 0,
      feedCount: 0,
      playCount: 0,
      callCount: 0,
    },
    collectedIds: [],
    bambooStock: 3,
    discoveredAreas: ['entrance'],
    completedQuestIds: [],
    unlockedAchievementIds: [],
    secretUnlocked: false,
    totalSteps: 0,
    openedChestIds: [],
    discoveredCaveIds: [],
    runeSteps: { 'rune-1': 2, 'rune-2': 1, 'rune-3': 3 },
    puzzleSolved: false,
    visitedHome: false,
    parkourBestTimes: {},
    discoveredSpecies: [],
    photographedSpecies: [],
    customization: {
      scarf: 'emerald',
      hat: 'none',
      backpack: 'none',
      aura: 'none',
    },
    homeDecor: ['cozy_rug'],
    settings: { ...DEFAULT_SETTINGS },
    updatedAt: new Date().toISOString(),
  };
}

export function hasSavedGardenGame(): boolean {
  try {
    return Boolean(window.localStorage.getItem(SAVE_KEY));
  } catch {
    return false;
  }
}

export function loadGardenSave(): GardenSaveData | null {
  try {
    const raw = window.localStorage.getItem(SAVE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    const result = GardenSaveSchema.safeParse(parsed);
    if (!result.success) return null;
    return result.data;
  } catch {
    return null;
  }
}

export function saveGardenProgress(data: GardenSaveData): void {
  try {
    const payload: GardenSaveData = {
      ...data,
      updatedAt: new Date().toISOString(),
    };
    window.localStorage.setItem(SAVE_KEY, JSON.stringify(payload));
  } catch {
    // Ignore storage quota or private-mode errors gracefully
  }
}

export function clearGardenSave(): void {
  try {
    window.localStorage.removeItem(SAVE_KEY);
  } catch {
    // Ignore storage errors
  }
}
