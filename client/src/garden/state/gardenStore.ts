import { useSyncExternalStore } from 'react';
import {
  DEFAULT_SETTINGS,
  type CollectibleKind,
  type GameSettings,
  type GardenAreaId,
  type InteractablePrompt,
  type NotificationToast,
  type ZunoCommandMode,
  type ZunoEmotion,
  type ZunoProgress,
  type ZunoState,
} from '../core/types';
import {
  DEFAULT_CUSTOMIZATION,
  type HomeDecorId,
  type ZunoCustomization,
} from '../core/customization';
import { INITIAL_RUNE_STEPS } from '../core/adventures';
import { evaluateQuests, type QuestStatus } from '../core/quests';
import type { readGardenSave } from '../persistence/gardenSave';

export type GardenScreenMode = 'menu' | 'playing' | 'paused';

export interface GardenHudState {
  mode: GardenScreenMode;
  saveStatus: ReturnType<typeof readGardenSave>['status'];
  saveFailed: boolean;
  currentAreaId: GardenAreaId;
  currentAreaName: string;
  currentAreaSubtitle: string;
  collectedCounts: Record<CollectibleKind, number>;
  bambooStock: number;
  discoveredAreas: GardenAreaId[];
  quests: QuestStatus[];
  unlockedAchievements: string[];
  secretUnlocked: boolean;
  nearbyPrompt: InteractablePrompt | null;
  zunoMenuOpen: boolean;
  zunoState: ZunoState;
  zunoEmotion: ZunoEmotion;
  zunoCommandMode: ZunoCommandMode;
  zunoDistance: number;
  zunoProgress: ZunoProgress;
  settings: GameSettings;
  toasts: NotificationToast[];
  activePanel: 'none' | 'settings' | 'controls' | 'quests' | 'customize' | 'map' | 'wildlife';
  debugStats: { calls: number; triangles: number; fps: number } | null;
  // Adventure expansion state
  openedChestIds: string[];
  discoveredCaveIds: string[];
  runeSteps: Record<string, number>;
  puzzleSolved: boolean;
  visitedHome: boolean;
  parkourBestTimes: Record<string, number>;
  customization: ZunoCustomization;
  homeDecor: HomeDecorId[];
  activeParkour: { courseId: string; name: string; elapsed: number; checkpoint: number } | null;
  mapCoords: { px: number; pz: number; zx: number; zz: number };
  discoveredSpecies: string[];
  photographedSpecies: string[];
  lionWarning: boolean;
  wildlifeWarning: { species: string; title: string; subtitle: string } | null;
  ferryTransition: { active: boolean; label: string } | null;
  islandDiscoveryIds: string[];
  excavationSteps: Record<string, number>;
  islandPuzzleSolved: boolean;
  islandCaveFound: boolean;
  visitedOverlook: boolean;
  frostDiscoveryIds: string[];
  frostTreasureIds: string[];
  frostCavernFound: boolean;
  visitedYetiPeak: boolean;
  bananaStock: number;
  papayaStock: number;
  collectedFruitIds: string[];
  monkeyFedCount: number;
  monkeySanctuaryFound: boolean;
  currentSubregionName: string | null;
}

const initialCounts: Record<CollectibleKind, number> = {
  golden_leaf: 0,
  flower: 0,
  coin: 0,
  bamboo: 0,
  crystal: 0,
};

const initialQuests = evaluateQuests({
  collectedIds: new Set(),
  discoveredAreas: new Set(['entrance']),
  zunoFeedCount: 0,
  secretUnlocked: false,
});

function createInitialState(): GardenHudState {
  return {
    mode: 'menu',
    saveStatus: 'missing',
    saveFailed: false,
    currentAreaId: 'entrance',
    currentAreaName: 'Entrance Garden',
    currentAreaSubtitle: 'Blossom arch, tranquil fountain & welcoming meadow',
    collectedCounts: { ...initialCounts },
    bambooStock: 3,
    discoveredAreas: ['entrance'],
    quests: initialQuests,
    unlockedAchievements: [],
    secretUnlocked: false,
    nearbyPrompt: null,
    zunoMenuOpen: false,
    zunoState: 'IDLE',
    zunoEmotion: 'happy',
    zunoCommandMode: 'follow',
    zunoDistance: 2.6,
    zunoProgress: {
      bond: 20,
      happiness: 82,
      hunger: 75,
      petCount: 0,
      feedCount: 0,
      playCount: 0,
      callCount: 0,
    },
    settings: { ...DEFAULT_SETTINGS },
    toasts: [],
    activePanel: 'none',
    debugStats: null,
    openedChestIds: [],
    discoveredCaveIds: [],
    runeSteps: { ...INITIAL_RUNE_STEPS },
    puzzleSolved: false,
    visitedHome: false,
    parkourBestTimes: {},
    customization: { ...DEFAULT_CUSTOMIZATION },
    homeDecor: ['cozy_rug'],
    activeParkour: null,
    mapCoords: { px: 0, pz: 24, zx: 2.2, zz: 22.4 },
    discoveredSpecies: [],
    photographedSpecies: [],
    lionWarning: false,
    wildlifeWarning: null,
    ferryTransition: null,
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
    currentSubregionName: null,
  };
}

let state: GardenHudState = createInitialState();
const listeners = new Set<() => void>();
let nextToastId = 1;

function emit(): void {
  listeners.forEach((l) => l());
}

export const gardenStore = {
  getState: (): GardenHudState => state,
  subscribe: (listener: () => void): (() => void) => {
    listeners.add(listener);
    return () => listeners.delete(listener);
  },
  patch: (partial: Partial<GardenHudState>): void => {
    state = { ...state, ...partial };
    emit();
  },
  pushToast: (toast: Omit<NotificationToast, 'id'>): void => {
    const id = nextToastId++;
    const next = [...state.toasts.slice(-2), { ...toast, id }];
    state = { ...state, toasts: next };
    emit();
    window.setTimeout(() => {
      state = { ...state, toasts: state.toasts.filter((t) => t.id !== id) };
      emit();
    }, 3600);
  },
  resetForMount: (): void => {
    state = createInitialState();
    emit();
  },
};

export function useGardenSelector<T>(selector: (s: GardenHudState) => T): T {
  return useSyncExternalStore(
    gardenStore.subscribe,
    () => selector(gardenStore.getState()),
    () => selector(gardenStore.getState()),
  );
}
