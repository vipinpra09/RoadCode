import { useCallback, useEffect, useState } from 'react';
import type { BambooJungleMode, BambooTimeOfDay } from './types';

export const BAMBOO_PREFS_STORAGE_KEY = 'roadcode-bamboo-jungle-mode';
export const BAMBOO_PREFS_EVENT = 'roadcode:bamboo-prefs-change';
export const BAMBOO_CELEBRATE_EVENT = 'roadcode:bamboo-celebrate';

const VALID_MODES: BambooJungleMode[] = ['auto', 'header', 'edge', 'off'];

export function readBambooJungleMode(): BambooJungleMode {
  if (typeof window === 'undefined') return 'header';
  try {
    const raw = window.localStorage.getItem(BAMBOO_PREFS_STORAGE_KEY);
    if (raw && VALID_MODES.includes(raw as BambooJungleMode)) {
      return raw as BambooJungleMode;
    }
  } catch {
    // ignore storage errors
  }
  return 'header';
}

export function writeBambooJungleMode(mode: BambooJungleMode): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(BAMBOO_PREFS_STORAGE_KEY, mode);
    window.dispatchEvent(new CustomEvent<BambooJungleMode>(BAMBOO_PREFS_EVENT, { detail: mode }));
  } catch {
    // ignore storage errors
  }
}

/**
 * Syncs the Bamboo Jungle display mode across AppShell, LandingPage, and Settings.
 */
export function useBambooJungleMode(): [BambooJungleMode, (next: BambooJungleMode) => void] {
  const [mode, setModeState] = useState<BambooJungleMode>(readBambooJungleMode);

  useEffect(() => {
    const onCustom = (ev: Event) => {
      const detail = (ev as CustomEvent<BambooJungleMode>).detail;
      if (detail && VALID_MODES.includes(detail)) {
        setModeState(detail);
      } else {
        setModeState(readBambooJungleMode());
      }
    };
    const onStorage = (ev: StorageEvent) => {
      if (ev.key === BAMBOO_PREFS_STORAGE_KEY) {
        setModeState(readBambooJungleMode());
      }
    };
    window.addEventListener(BAMBOO_PREFS_EVENT, onCustom);
    window.addEventListener('storage', onStorage);
    return () => {
      window.removeEventListener(BAMBOO_PREFS_EVENT, onCustom);
      window.removeEventListener('storage', onStorage);
    };
  }, []);

  const setMode = useCallback((next: BambooJungleMode) => {
    setModeState(next);
    writeBambooJungleMode(next);
  }, []);

  return [mode, setMode];
}

/**
 * Notify the Bamboo Jungle panda to celebrate a learning win with a hop & leaf shower.
 */
export function dispatchBambooCelebrate(): void {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new CustomEvent(BAMBOO_CELEBRATE_EVENT));
}

export function getBambooTimeOfDay(date: Date = new Date()): BambooTimeOfDay {
  const hour = date.getHours();
  if (hour >= 22 || hour < 6) return 'night';
  if (hour < 11) return 'morning';
  return 'day';
}
