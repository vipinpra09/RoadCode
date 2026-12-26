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
import { evaluateQuests, type QuestStatus } from '../core/quests';
import { hasSavedGardenGame } from '../persistence/gardenSave';

export type GardenScreenMode = 'menu' | 'playing' | 'paused';

export interface GardenHudState {
  mode: GardenScreenMode;
  hasSave: boolean;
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
  activePanel: 'none' | 'settings' | 'controls' | 'quests';
  debugStats: { calls: number; triangles: number; fps: number } | null;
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
    hasSave: hasSavedGardenGame(),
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
