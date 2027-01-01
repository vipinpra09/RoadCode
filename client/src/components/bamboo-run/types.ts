export type GamePhase = 'READY' | 'PLAYING' | 'PAUSED' | 'GAME_OVER';

export type Lane = -1 | 0 | 1;

export type BiomeId =
  | 'bamboo_forest'
  | 'ancient_temple'
  | 'mountain_bridge'
  | 'waterfall_valley'
  | 'dark_jungle';

export type GraphicsQuality = 'high' | 'medium' | 'low';

export type ObstacleKind =
  | 'log'
  | 'gate'
  | 'boulder'
  | 'bridge_gap'
  | 'falling_bamboo'
  | 'swinging_log'
  | 'rolling_boulder'
  | 'fire_trap'
  | 'water_gap'
  | 'temple_gate'
  | 'low_branch'
  | 'spinner'
  | 'moving_platform';

export type CollectibleKind =
  | 'shoot'
  | 'golden_bamboo'
  | 'scroll'
  | 'shield'
  | 'magnet'
  | 'double_score'
  | 'speed_boost'
  | 'invincibility'
  | 'glider'
  | 'revive';

export type PowerUpKind =
  | 'magnet'
  | 'double_score'
  | 'speed_boost'
  | 'invincibility'
  | 'glider';

export interface ActivePowerUp {
  kind: PowerUpKind;
  remaining: number;
  duration: number;
}

export type PandaChaseMood = 'calm' | 'focused' | 'excited' | 'aggressive' | 'pounce';

export interface ObstacleEntity {
  id: number;
  kind: ObstacleKind;
  lane: Lane;
  /** Normalized depth: 1.0 = far horizon, 0.0 = player plane, < 0 = behind player */
  z: number;
  phaseOffset: number;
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
  active: boolean;
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  life: number;
  maxLife: number;
  color: string;
}

export interface FloatingText {
  active: boolean;
  x: number;
  y: number;
  vy: number;
  text: string;
  color: string;
  life: number;
  maxLife: number;
}

export interface Firefly {
  x: number;
  y: number;
  r: number;
  phase: number;
  speed: number;
  warm: boolean;
}

export interface AchievementBadge {
  id: string;
  label: string;
}

export interface BambooRunHudSnapshot {
  phase: GamePhase;
  score: number;
  highScore: number;
  distanceMeters: number;
  multiplier: number;
  shootsCollected: number;
  collectStreak: number;
  hasShield: boolean;
  revivesLeft: number;
  /** 0 = panda right behind you (danger!), 1 = safe lead */
  chaseLead: number;
  pandaMood: PandaChaseMood;
  biomeId: BiomeId;
  biomeName: string;
  activePowerUps: ActivePowerUp[];
  milestoneText: string | null;
  achievementToast: AchievementBadge | null;
  unlockedAchievements: string[];
  isNewBest: boolean;
}

export const BAMBOO_RUN_HIGH_SCORE_KEY = 'roadcode-bamboo-run-highscore';
export const BAMBOO_RUN_MUTED_KEY = 'roadcode-bamboo-run-muted';
export const BAMBOO_RUN_AMBIENCE_MUTED_KEY = 'roadcode-bamboo-run-ambience-muted';
export const BAMBOO_RUN_QUALITY_KEY = 'roadcode-bamboo-run-quality';
export const BAMBOO_RUN_ACHIEVEMENTS_KEY = 'roadcode-bamboo-run-achievements';

export function bambooRunHighScoreKey(accountId?: string): string {
  return accountId ? `${BAMBOO_RUN_HIGH_SCORE_KEY}.account.${accountId}` : BAMBOO_RUN_HIGH_SCORE_KEY;
}

export function bambooRunAchievementsKey(accountId?: string): string {
  return accountId
    ? `${BAMBOO_RUN_ACHIEVEMENTS_KEY}.account.${accountId}`
    : BAMBOO_RUN_ACHIEVEMENTS_KEY;
}

export function readHighScore(accountId?: string): number {
  if (typeof window === 'undefined') return 0;
  try {
    const raw = window.localStorage.getItem(bambooRunHighScoreKey(accountId));
    const val = raw ? Number(raw) : 0;
    return Number.isFinite(val) && val > 0 ? Math.floor(val) : 0;
  } catch {
    return 0;
  }
}

export function writeHighScore(score: number, accountId?: string): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(bambooRunHighScoreKey(accountId), String(Math.floor(score)));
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

export function readAmbienceMuted(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return window.localStorage.getItem(BAMBOO_RUN_AMBIENCE_MUTED_KEY) === 'true';
  } catch {
    return false;
  }
}

export function writeAmbienceMuted(muted: boolean): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(BAMBOO_RUN_AMBIENCE_MUTED_KEY, muted ? 'true' : 'false');
  } catch {
    // ignore storage errors
  }
}

export function readQuality(): GraphicsQuality {
  if (typeof window === 'undefined') return 'high';
  try {
    const raw = window.localStorage.getItem(BAMBOO_RUN_QUALITY_KEY);
    if (raw === 'low' || raw === 'medium' || raw === 'high') return raw;
  } catch {
    // ignore storage errors
  }
  return 'high';
}

export function writeQuality(quality: GraphicsQuality): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(BAMBOO_RUN_QUALITY_KEY, quality);
  } catch {
    // ignore storage errors
  }
}

export function readUnlockedAchievements(accountId?: string): string[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(bambooRunAchievementsKey(accountId));
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((x) => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

export function writeUnlockedAchievements(ids: string[], accountId?: string): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(bambooRunAchievementsKey(accountId), JSON.stringify(ids));
  } catch {
    // ignore storage errors
  }
}

export function removeBambooRunAccountData(accountId: string): void {
  if (!accountId || typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(bambooRunHighScoreKey(accountId));
    window.localStorage.removeItem(bambooRunAchievementsKey(accountId));
  } catch {
    // ignore storage errors
  }
}
