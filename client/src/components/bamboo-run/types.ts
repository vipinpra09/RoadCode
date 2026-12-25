export type GamePhase = 'READY' | 'PLAYING' | 'PAUSED' | 'GAME_OVER';

export type Lane = -1 | 0 | 1;

export type ObstacleKind = 'log' | 'gate' | 'boulder';

export type CollectibleKind = 'shoot' | 'scroll' | 'shield';

export interface ObstacleEntity {
  id: number;
  kind: ObstacleKind;
  lane: Lane;
  /** Normalized depth: 1.0 = far horizon, 0.0 = player plane, < 0 = behind player */
  z: number;
  hit: boolean;
}

export interface CollectibleEntity {
  id: number;
  kind: CollectibleKind;
  lane: Lane;
  z: number;
  bobOffset: number;
  collected: boolean;
}

export interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  life: number;
  maxLife: number;
  color: string;
}

export interface Firefly {
  x: number;
  y: number;
  r: number;
  phase: number;
  speed: number;
  warm: boolean;
}

export interface BambooRunHudSnapshot {
  phase: GamePhase;
  score: number;
  highScore: number;
  distanceMeters: number;
  multiplier: number;
  shootsCollected: number;
  hasShield: boolean;
  /** 0 = panda right behind you (danger!), 1 = safe lead */
  chaseLead: number;
  isNewBest: boolean;
}

export const BAMBOO_RUN_HIGH_SCORE_KEY = 'roadcode-bamboo-run-highscore';
export const BAMBOO_RUN_MUTED_KEY = 'roadcode-bamboo-run-muted';

export function readHighScore(): number {
  if (typeof window === 'undefined') return 0;
  try {
    const raw = window.localStorage.getItem(BAMBOO_RUN_HIGH_SCORE_KEY);
    const val = raw ? Number(raw) : 0;
    return Number.isFinite(val) && val > 0 ? Math.floor(val) : 0;
  } catch {
    return 0;
  }
}

export function writeHighScore(score: number): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(BAMBOO_RUN_HIGH_SCORE_KEY, String(Math.floor(score)));
  } catch {
    // ignore storage errors
  }
}

export function readMuted(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return window.localStorage.getItem(BAMBOO_RUN_MUTED_KEY) === 'true';
  } catch {
    return false;
  }
}

export function writeMuted(muted: boolean): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(BAMBOO_RUN_MUTED_KEY, muted ? 'true' : 'false');
  } catch {
    // ignore storage errors
  }
}
