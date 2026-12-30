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
    islandDiscoveryIds: [],
    excavationSteps: { 'exc-1': 1, 'exc-2': 2, 'exc-3': 3 },
    islandPuzzleSolved: false,
    islandCaveFound: false,
    visitedOverlook: false,
    frostDiscoveryIds: [],
    frostTreasureIds: [],
    frostCavernFound: false,
    visitedYetiPeak: false,
    bananaStock: 0,
    papayaStock: 0,
    collectedFruitIds: [],
    monkeyFedCount: 0,
    monkeySanctuaryFound: false,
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

function saveKey(accountId?: string): string {
  return accountId ? `${SAVE_KEY}.account.${accountId}` : SAVE_KEY;
}

export function readGardenSave(accountId?: string):
  | { status: 'missing' | 'corrupt' | 'unavailable'; data: null }
  | { status: 'saved'; data: GardenSaveData } {
  let raw: string | null;
  try {
    raw = window.localStorage.getItem(saveKey(accountId));
  } catch {
    return { status: 'unavailable', data: null };
  }
  if (raw === null) return { status: 'missing', data: null };
  try {
    const result = GardenSaveSchema.safeParse(JSON.parse(raw));
    if (result.success) return { status: 'saved', data: result.data };
  } catch {
    // Storage contained invalid JSON.
  }
  return { status: 'corrupt', data: null };
}

export function saveGardenProgress(data: GardenSaveData, accountId?: string): boolean {
  try {
    const payload = { ...data, updatedAt: new Date().toISOString() };
    window.localStorage.setItem(saveKey(accountId), JSON.stringify(payload));
    return true;
  } catch {
    return false;
  }
}

export function removeGardenSave(accountId: string): void {
  if (!accountId || typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(saveKey(accountId));
  } catch {
    // ignore storage errors
  }
}
