import { getBlendedBiomePalette, type BiomePalette } from './biomes';
import { playBambooRunSound, setBambooAmbienceActive, stopBambooAmbience } from './sound';
import {
  readHighScore,
  readUnlockedAchievements,
  writeHighScore,
  writeUnlockedAchievements,
  type AchievementBadge,
  type ActivePowerUp,
  type BambooRunHudSnapshot,
  type BiomeId,
  type CollectibleEntity,
  type CollectibleKind,
  type Firefly,
  type FloatingText,
  type GamePhase,
  type GraphicsQuality,
  type Lane,
  type ObstacleEntity,
  type ObstacleKind,
  type PandaChaseMood,
  type Particle,
  type PowerUpKind,
} from './types';

export interface BambooRunEngineCallbacks {
  accountId?: string;
  onHudUpdate: (snapshot: BambooRunHudSnapshot) => void;
  getIsDark: () => boolean;
  getIsMuted: () => boolean;
  getAmbienceMuted: () => boolean;
  getQuality: () => GraphicsQuality;
}

interface AmbientLeaf {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  rot: number;
  rotSpeed: number;
  phase: number;
}

const LANES: Lane[] = [-1, 0, 1];
const INITIAL_SPEED = 0.43;
const MAX_SPEED = 1.04;
const SPEED_RAMP = 0.009;
const JUMP_DURATION = 0.62;
const SLIDE_DURATION = 0.64;
const PLAYER_Z = 0.06;
const PARTICLE_POOL_SIZE = 110;
const FLOAT_TEXT_POOL_SIZE = 24;
const MILESTONES = [100, 250, 500, 750, 1000, 1500, 2000, 3000];

const POWERUP_DURATIONS: Record<PowerUpKind, number> = {
  magnet: 9,
  double_score: 10,
  speed_boost: 5,
  invincibility: 6,
  glider: 6.5,
};

function clamp(v: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, v));
}

function createFireflies(count: number): Firefly[] {
  return Array.from({ length: count }, (_, idx) => ({
    x: Math.random(),
    y: 0.08 + Math.random() * 0.68,
    r: 1.5 + Math.random() * 2.4,
    phase: Math.random() * Math.PI * 2,
    speed: 0.55 + Math.random() * 0.85,
    warm: idx % 3 === 0,
  }));
}

function createAmbientLeaves(count: number): AmbientLeaf[] {
  return Array.from({ length: count }, () => ({
    x: Math.random(),
    y: Math.random(),
    vx: -0.025 - Math.random() * 0.04,
    vy: 0.05 + Math.random() * 0.08,
    size: 5 + Math.random() * 6,
    rot: Math.random() * Math.PI * 2,
    rotSpeed: (Math.random() - 0.5) * 2.4,
    phase: Math.random() * Math.PI * 2,
  }));
}

function createParticlePool(size: number): Particle[] {
  return Array.from({ length: size }, () => ({
    active: false,
    x: 0,
    y: 0,
    vx: 0,
    vy: 0,
    size: 3,
    life: 0,
    maxLife: 0.4,
    color: '#4ade80',
  }));
}

function createFloatTextPool(size: number): FloatingText[] {
  return Array.from({ length: size }, () => ({
    active: false,
    x: 0,
    y: 0,
    vy: -50,
    text: '',
    color: '#ffffff',
    life: 0,
    maxLife: 0.85,
  }));
}

/**
 * Upgraded pseudo-3D Canvas 2D endless runner engine:
 * - 5 smoothly blended environments (Bamboo Forest, Ancient Temple, Mountain Bridge, Waterfall Valley, Dark Jungle)
 * - 13 fair, readable obstacle types with guaranteed navigable lane
 * - 10 collectibles & power-ups (including Magnet, Double Score, Speed Boost, Invincibility, Glider, Rescue Revive)
 * - Dynamic panda chase moods, object-pooled particles & floating text, achievements, milestones & ambience
 */
export class BambooRunEngine {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private callbacks: BambooRunEngineCallbacks;

  private rafId: number | null = null;
  private lastTime = 0;
  private width = 800;
  private height = 460;
  private dpr = 1;
  private handleVisibilityBound: () => void;

  // Game state
  private phase: GamePhase = 'READY';
  private score = 0;
  private highScore = 0;
  private distance = 0;
  private shootsCollected = 0;
  private collectStreak = 0;
  private multiplier = 1;
  private multiplierTimer = 0;
  private hasShield = false;
  private revivesLeft = 0;
  private isNewBest = false;
  private currentBiomeId: BiomeId = 'bamboo_forest';
  private currentBiomeName = 'Bamboo Forest';
  private nextMilestoneIdx = 0;
  private milestoneText: string | null = null;
  private milestoneTimer = 0;
  private achievementToast: AchievementBadge | null = null;
  private achievementTimer = 0;
  private unlockedAchievements = new Set<string>();

  // Active timed power-ups
  private powerUps: Record<PowerUpKind, number> = {
    magnet: 0,
    double_score: 0,
    speed_boost: 0,
    invincibility: 0,
    glider: 0,
  };

  // World & motion
  private speed = INITIAL_SPEED;
  private scrollOffset = 0;
  private runTime = 0;
  private spawnTimer = 0.8;
  private collectibleTimer = 0.45;
  private nextId = 1;
  private shakeTimer = 0;
  private shakeIntensity = 0;
  private hitStopTimer = 0;

  // Player state
  private targetLane: Lane = 0;
  private visualLane = 0;
  private laneLean = 0;
  private jumpTimer = 0;
  private wasJumping = false;
  private slideTimer = 0;
  private invulnTimer = 0;

  // Chasing Panda state (chaseLead: 0 = caught, 1 = far behind)
  private chaseLead = 0.68;
  private pandaLane = 0;
  private recoveryTimer = 0;
  private pounceProgress = 0;

  // Entities & object pools
  private obstacles: ObstacleEntity[] = [];
  private collectibles: CollectibleEntity[] = [];
  private particles: Particle[] = createParticlePool(PARTICLE_POOL_SIZE);
  private floatingTexts: FloatingText[] = createFloatTextPool(FLOAT_TEXT_POOL_SIZE);
  private fireflies: Firefly[] = createFireflies(22);
  private ambientLeaves: AmbientLeaf[] = createAmbientLeaves(10);
  private lastHudEmit = 0;

  constructor(canvas: HTMLCanvasElement, callbacks: BambooRunEngineCallbacks) {
    this.canvas = canvas;
    const context = canvas.getContext('2d');
    if (!context) {
      throw new Error('Could not initialize 2D rendering context');
    }
    this.ctx = context;
    this.callbacks = callbacks;
    this.highScore = readHighScore(callbacks.accountId);
    this.unlockedAchievements = new Set<string>(readUnlockedAchievements(callbacks.accountId));
    this.handleVisibilityBound = () => {
      if (document.visibilityState === 'hidden' && this.phase === 'PLAYING') {
        this.togglePause();
      }
    };
    document.addEventListener('visibilitychange', this.handleVisibilityBound);
    this.resize();
    this.emitHud(true);
    this.render();
  }

  public startLoop() {
    if (this.rafId !== null) return;
    this.lastTime = performance.now();
    const tick = (now: number) => {
      const dt = Math.min(0.05, Math.max(0.001, (now - this.lastTime) / 1000));
      this.lastTime = now;
      this.update(dt);
      this.render();
      this.rafId = window.requestAnimationFrame(tick);
    };
    this.rafId = window.requestAnimationFrame(tick);
  }

  public destroy() {
    if (this.rafId !== null) {
      window.cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    document.removeEventListener('visibilitychange', this.handleVisibilityBound);
    stopBambooAmbience();
  }

  public syncAmbience() {
    const active =
      this.phase === 'PLAYING' &&
      !this.callbacks.getIsMuted() &&
      !this.callbacks.getAmbienceMuted();
    setBambooAmbienceActive(active);
  }

  public resize() {
    const rect = this.canvas.parentElement?.getBoundingClientRect();
    const w = Math.max(280, Math.round(rect?.width || 800));
    const h = Math.max(300, Math.round(rect?.height || 460));
    const quality = this.callbacks.getQuality();
    this.dpr = Math.min(quality === 'high' ? 2 : 1.25, window.devicePixelRatio || 1);
    this.width = w;
    this.height = h;
    this.canvas.width = Math.round(w * this.dpr);
    this.canvas.height = Math.round(h * this.dpr);
    this.canvas.style.width = `${w}px`;
    this.canvas.style.height = `${h}px`;
    this.ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
  }

  public startGame() {
    this.phase = 'PLAYING';
    this.score = 0;
    this.distance = 0;
    this.shootsCollected = 0;
    this.collectStreak = 0;
    this.multiplier = 1;
    this.multiplierTimer = 0;
    this.hasShield = false;
    this.revivesLeft = 1; // 1 rescue revive available per run
    this.isNewBest = false;
    this.nextMilestoneIdx = 0;
    this.milestoneText = null;
    this.milestoneTimer = 0;
    this.achievementToast = null;
    this.achievementTimer = 0;
    this.powerUps = {
      magnet: 0,
      double_score: 0,
      speed_boost: 0,
      invincibility: 0,
      glider: 0,
    };
    this.speed = INITIAL_SPEED;
    this.spawnTimer = 0.72;
    this.collectibleTimer = 0.35;
    this.targetLane = 0;
    this.visualLane = 0;
    this.laneLean = 0;
    this.jumpTimer = 0;
    this.wasJumping = false;
    this.slideTimer = 0;
    this.invulnTimer = 0;
    this.chaseLead = 0.68;
    this.pandaLane = 0;
    this.recoveryTimer = 0;
    this.pounceProgress = 0;
    this.shakeTimer = 0;
    this.hitStopTimer = 0;
    this.obstacles = [];
    this.collectibles = [];
    for (const p of this.particles) p.active = false;
    for (const ft of this.floatingTexts) ft.active = false;
    this.syncAmbience();
    this.emitHud(true);
  }

  public useRevive() {
    if (this.phase !== 'GAME_OVER' || this.revivesLeft <= 0) return;
    this.revivesLeft -= 1;
    this.phase = 'PLAYING';
    this.chaseLead = 0.62;
    this.invulnTimer = 2.0;
    this.powerUps.invincibility = Math.max(this.powerUps.invincibility, 2.5);
    this.obstacles = this.obstacles.filter((o) => o.z > 0.35);
    const p = this.project(this.visualLane, PLAYER_Z);
    this.spawnBurst(p.x, p.y - 46, '#fde68a', 22);
    this.spawnFloatingText(p.x, p.y - 90, 'REVIVED!', '#fde68a');
    playBambooRunSound('revive', this.callbacks.getIsMuted());
    this.lastTime = performance.now();
    this.syncAmbience();
    this.emitHud(true);
  }

  public exitToReady() {
    this.phase = 'READY';
    this.obstacles = [];
    this.collectibles = [];
    this.syncAmbience();
    this.emitHud(true);
  }

  public togglePause() {
    if (this.phase === 'PLAYING') {
      this.phase = 'PAUSED';
      this.syncAmbience();
      this.emitHud(true);
    } else if (this.phase === 'PAUSED') {
      this.phase = 'PLAYING';
      this.lastTime = performance.now();
      this.syncAmbience();
      this.emitHud(true);
    }
  }

  public moveLeft() {
    if (this.phase !== 'PLAYING') return;
    if (this.targetLane > -1) {
      this.targetLane = (this.targetLane - 1) as Lane;
      playBambooRunSound('lane', this.callbacks.getIsMuted());
      const p = this.project(this.visualLane, PLAYER_Z);
      this.spawnDust(p.x, p.y, 4);
    }
  }

  public moveRight() {
    if (this.phase !== 'PLAYING') return;
    if (this.targetLane < 1) {
      this.targetLane = (this.targetLane + 1) as Lane;
      playBambooRunSound('lane', this.callbacks.getIsMuted());
      const p = this.project(this.visualLane, PLAYER_Z);
      this.spawnDust(p.x, p.y, 4);
    }
  }

  public jump() {
    if (this.phase === 'READY' || this.phase === 'GAME_OVER') {
      this.startGame();
      return;
    }
    if (this.phase !== 'PLAYING') return;
    if (this.jumpTimer <= 0) {
      this.jumpTimer = JUMP_DURATION;
      this.slideTimer = 0;
      playBambooRunSound('jump', this.callbacks.getIsMuted());
      const p = this.project(this.visualLane, PLAYER_Z);
      this.spawnDust(p.x, p.y, 7);
    }
  }

  public slide() {
    if (this.phase !== 'PLAYING') return;
    if (this.slideTimer <= 0) {
      this.slideTimer = SLIDE_DURATION;
      this.jumpTimer = 0;
      playBambooRunSound('slide', this.callbacks.getIsMuted());
      const p = this.project(this.visualLane, PLAYER_Z);
      this.spawnDust(p.x, p.y, 6);
    }
  }

  private getHorizonY(): number {
    const bob =
      this.phase === 'PLAYING' && this.jumpTimer <= 0 && this.powerUps.glider <= 0
        ? Math.sin(this.runTime * 15) * 1.8 * clamp(this.speed / MAX_SPEED, 0.4, 1)
        : 0;
    const jumpCam =
      this.jumpTimer > 0 ? Math.sin((1 - this.jumpTimer / JUMP_DURATION) * Math.PI) * 10 : 0;
    const glideCam = this.powerUps.glider > 0 ? 14 : 0;
    return this.height * 0.34 + bob + jumpCam + glideCam;
  }

  private project(laneOffset: number, z: number): { x: number; y: number; scale: number } {
    const horizonY = this.getHorizonY();
    const groundY = this.height * 0.96;
    const depth = clamp(z, -0.26, 1.08);
    const p = 1 / (1 + depth * 3.15);
    const scale = clamp(p * 1.18, 0.12, 1.4);
    const centerX = this.width * 0.5;
    const roadHalfWidth = Math.min(this.width * 0.45, 355);
    const laneSpacing = roadHalfWidth * 0.68;
    const x = centerX + laneOffset * laneSpacing * p * 1.26;
    const y = horizonY + (groundY - horizonY) * p;
    return { x, y, scale };
  }

  private spawnParticle(
    x: number,
    y: number,
    vx: number,
    vy: number,
    size: number,
    maxLife: number,
    color: string,
  ) {
    for (let i = 0; i < this.particles.length; i++) {
      const pt = this.particles[i];
      if (!pt.active) {
        pt.active = true;
        pt.x = x;
        pt.y = y;
        pt.vx = vx;
        pt.vy = vy;
        pt.size = size;
        pt.life = 0;
        pt.maxLife = maxLife;
        pt.color = color;
        return;
      }
    }
  }

  private spawnDust(x: number, y: number, count: number, color?: string) {
    const dark = this.callbacks.getIsDark();
    const dustColor = color ?? (dark ? 'rgba(184, 245, 196, 0.48)' : 'rgba(220, 200, 168, 0.72)');
    for (let i = 0; i < count; i++) {
      this.spawnParticle(
        x + (Math.random() - 0.5) * 22,
        y + (Math.random() - 0.5) * 8,
        (Math.random() - 0.5) * 115,
        -28 - Math.random() * 78,
        3 + Math.random() * 5,
        0.36 + Math.random() * 0.28,
        dustColor,
      );
    }
  }

  private spawnBurst(x: number, y: number, color: string, count = 12) {
    const scaled = this.callbacks.getQuality() === 'low' ? Math.ceil(count * 0.5) : count;
    for (let i = 0; i < scaled; i++) {
      const ang = (Math.PI * 2 * i) / scaled + Math.random() * 0.25;
      const spd = 65 + Math.random() * 130;
      this.spawnParticle(
        x,
        y,
        Math.cos(ang) * spd,
        Math.sin(ang) * spd - 45,
        3 + Math.random() * 4.5,
        0.44 + Math.random() * 0.26,
        color,
      );
    }
  }

  private spawnFloatingText(x: number, y: number, text: string, color: string) {
    for (let i = 0; i < this.floatingTexts.length; i++) {
      const ft = this.floatingTexts[i];
      if (!ft.active) {
        ft.active = true;
        ft.x = x;
        ft.y = y;
        ft.vy = -54;
        ft.text = text;
        ft.color = color;
        ft.life = 0;
        ft.maxLife = 0.85;
        return;
      }
    }
  }

  private unlockAchievement(id: string, label: string) {
    if (this.unlockedAchievements.has(id)) return;
    this.unlockedAchievements.add(id);
    writeUnlockedAchievements(Array.from(this.unlockedAchievements), this.callbacks.accountId);
    this.achievementToast = { id, label };
    this.achievementTimer = 3.2;
    playBambooRunSound('achievement', this.callbacks.getIsMuted());
  }

  private getPandaMood(): PandaChaseMood {
    if (this.phase === 'GAME_OVER') return 'pounce';
    if (this.chaseLead < 0.35) return 'aggressive';
    if (this.chaseLead < 0.58) return 'excited';
    if (this.phase === 'PLAYING') return 'focused';
    return 'calm';
  }

  private pickObstacleKind(): ObstacleKind {
    const r = Math.random();
    if (this.currentBiomeId === 'ancient_temple') {
      if (r < 0.28) return 'temple_gate';
      if (r < 0.52) return 'fire_trap';
      if (r < 0.72) return 'rolling_boulder';
      if (r < 0.86) return 'moving_platform';
      return 'boulder';
    }
    if (this.currentBiomeId === 'mountain_bridge') {
      if (r < 0.34) return 'bridge_gap';
      if (r < 0.6) return 'swinging_log';
      if (r < 0.8) return 'spinner';
      return 'log';
    }
    if (this.currentBiomeId === 'waterfall_valley') {
      if (r < 0.34) return 'water_gap';
      if (r < 0.6) return 'falling_bamboo';
      if (r < 0.8) return 'low_branch';
      return 'boulder';
    }
    if (r < 0.24) return 'log';
    if (r < 0.44) return 'gate';
    if (r < 0.62) return 'boulder';
    if (r < 0.76) return 'low_branch';
    if (r < 0.88) return 'swinging_log';
    return 'falling_bamboo';
  }

  private spawnObstacles() {
    const lanesPool = [...LANES];
    const primaryLane = lanesPool.splice(Math.floor(Math.random() * lanesPool.length), 1)[0];

    this.obstacles.push({
      id: this.nextId++,
      kind: this.pickObstacleKind(),
      lane: primaryLane,
      z: 1.04,
      phaseOffset: Math.random() * Math.PI * 2,
      hit: false,
    });

    // At higher speed, block at most 2 lanes so at least 1 lane is ALWAYS navigable
    if (this.speed > 0.56 && Math.random() < 0.36) {
      const secondaryLane = lanesPool[Math.floor(Math.random() * lanesPool.length)];
      this.obstacles.push({
        id: this.nextId++,
        kind: this.pickObstacleKind(),
        lane: secondaryLane,
        z: 1.04,
        phaseOffset: Math.random() * Math.PI * 2,
        hit: false,
      });
    }
  }

  private spawnCollectibles() {
    const lane = LANES[Math.floor(Math.random() * LANES.length)];
    const r = Math.random();
    if (r < 0.05 && !this.hasShield) {
      this.collectibles.push({
        id: this.nextId++,
        kind: 'shield',
        lane,
        z: 1.04,
        bobOffset: Math.random() * Math.PI * 2,
        collected: false,
      });
      return;
    }
    if (r < 0.095) {
      this.collectibles.push({
        id: this.nextId++,
        kind: 'magnet',
        lane,
        z: 1.04,
        bobOffset: Math.random() * Math.PI * 2,
        collected: false,
      });
      return;
    }
    if (r < 0.135) {
      this.collectibles.push({
        id: this.nextId++,
        kind: 'double_score',
        lane,
        z: 1.04,
        bobOffset: Math.random() * Math.PI * 2,
        collected: false,
      });
      return;
    }
    if (r < 0.17) {
      this.collectibles.push({
        id: this.nextId++,
        kind: 'glider',
        lane,
        z: 1.04,
        bobOffset: Math.random() * Math.PI * 2,
        collected: false,
      });
      return;
    }
    if (r < 0.2) {
      this.collectibles.push({
        id: this.nextId++,
        kind: 'speed_boost',
        lane,
        z: 1.04,
        bobOffset: Math.random() * Math.PI * 2,
        collected: false,
      });
      return;
    }
    if (r < 0.225) {
      this.collectibles.push({
        id: this.nextId++,
        kind: 'invincibility',
        lane,
        z: 1.04,
        bobOffset: Math.random() * Math.PI * 2,
        collected: false,
      });
      return;
    }
    if (r < 0.24 && this.revivesLeft === 0) {
      this.collectibles.push({
        id: this.nextId++,
        kind: 'revive',
        lane,
        z: 1.04,
        bobOffset: Math.random() * Math.PI * 2,
        collected: false,
      });
      return;
    }
    if (r < 0.34) {
      this.collectibles.push({
        id: this.nextId++,
        kind: 'scroll',
        lane,
        z: 1.04,
        bobOffset: Math.random() * Math.PI * 2,
        collected: false,
      });
      return;
    }
    if (r < 0.44) {
      this.collectibles.push({
        id: this.nextId++,
        kind: 'golden_bamboo',
        lane,
        z: 1.04,
        bobOffset: Math.random() * Math.PI * 2,
        collected: false,
      });
      return;
    }

    for (let i = 0; i < 3; i++) {
      this.collectibles.push({
        id: this.nextId++,
        kind: 'shoot',
        lane,
        z: 1.04 + i * 0.085,
        bobOffset: i * 0.6,
        collected: false,
      });
    }
  }

  private triggerHit() {
    if (
      this.invulnTimer > 0 ||
      this.powerUps.invincibility > 0 ||
      this.powerUps.speed_boost > 0
    ) {
      return;
    }

    const p = this.project(this.visualLane, PLAYER_Z);
    if (this.hasShield) {
      this.hasShield = false;
      this.invulnTimer = 0.85;
      this.shakeTimer = 0.24;
      this.shakeIntensity = 7;
      this.hitStopTimer = 0.04;
      this.spawnBurst(p.x, p.y - 46, '#4ade80', 18);
      this.spawnFloatingText(p.x, p.y - 84, 'BLOCKED!', '#86efac');
      playBambooRunSound('shield', this.callbacks.getIsMuted());
      this.emitHud(true);
      return;
    }

    this.invulnTimer = 0.95;
    this.shakeTimer = 0.34;
    this.shakeIntensity = 11;
    this.hitStopTimer = 0.055;
    this.chaseLead -= 0.48;
    this.recoveryTimer = 0;
    this.collectStreak = 0;
    this.multiplier = 1;
    this.multiplierTimer = 0;
    this.spawnBurst(p.x, p.y - 40, '#f87171', 16);
    this.spawnFloatingText(p.x, p.y - 84, 'STUMBLE!', '#fca5a5');

    if (this.chaseLead <= 0.05) {
      this.chaseLead = 0;
      this.phase = 'GAME_OVER';
      this.pounceProgress = 0;
      if (this.score > this.highScore) {
        this.highScore = Math.floor(this.score);
        this.isNewBest = true;
        writeHighScore(this.highScore, this.callbacks.accountId);
      }
      this.syncAmbience();
      playBambooRunSound('caught', this.callbacks.getIsMuted());
    } else {
      playBambooRunSound('stumble', this.callbacks.getIsMuted());
    }
    this.emitHud(true);
  }

  private update(dt: number) {
    this.runTime += dt;

    if (this.hitStopTimer > 0) {
      this.hitStopTimer = Math.max(0, this.hitStopTimer - dt);
      return;
    }

    const isLowQuality = this.callbacks.getQuality() === 'low';

    for (const f of this.fireflies) {
      f.phase += dt * f.speed;
      f.x -= dt * 0.014 * f.speed;
      if (f.x < -0.05) f.x = 1.05;
    }

    if (!isLowQuality) {
      for (const lf of this.ambientLeaves) {
        lf.phase += dt * 2.2;
        lf.x += (lf.vx + Math.sin(lf.phase) * 0.02) * dt;
        lf.y += lf.vy * dt * (this.phase === 'PLAYING' ? 1.25 : 0.7);
        lf.rot += lf.rotSpeed * dt;
        if (lf.y > 1.06 || lf.x < -0.08) {
          lf.x = 0.15 + Math.random() * 0.95;
          lf.y = -0.06;
        }
      }
    }

    for (let i = 0; i < this.particles.length; i++) {
      const pt = this.particles[i];
      if (!pt.active) continue;
      pt.life += dt;
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;
      pt.vy += 260 * dt;
      if (pt.life >= pt.maxLife) pt.active = false;
    }

    for (let i = 0; i < this.floatingTexts.length; i++) {
      const ft = this.floatingTexts[i];
      if (!ft.active) continue;
      ft.life += dt;
      ft.y += ft.vy * dt;
      ft.vy *= 0.94;
      if (ft.life >= ft.maxLife) ft.active = false;
    }

    if (this.shakeTimer > 0) this.shakeTimer = Math.max(0, this.shakeTimer - dt);
    if (this.milestoneTimer > 0) {
      this.milestoneTimer = Math.max(0, this.milestoneTimer - dt);
      if (this.milestoneTimer === 0) this.milestoneText = null;
    }
    if (this.achievementTimer > 0) {
      this.achievementTimer = Math.max(0, this.achievementTimer - dt);
      if (this.achievementTimer === 0) this.achievementToast = null;
    }

    if (this.phase === 'READY') {
      this.scrollOffset += dt * 0.25;
      return;
    }

    if (this.phase === 'GAME_OVER') {
      this.pounceProgress = Math.min(1, this.pounceProgress + dt * 2.6);
      return;
    }

    if (this.phase === 'PAUSED') return;

    // Tick power-up timers
    (Object.keys(this.powerUps) as PowerUpKind[]).forEach((k) => {
      if (this.powerUps[k] > 0) {
        this.powerUps[k] = Math.max(0, this.powerUps[k] - dt);
      }
    });

    const boostFactor = this.powerUps.speed_boost > 0 ? 1.48 : 1;
    const scoreDouble = this.powerUps.double_score > 0 ? 2 : 1;

    this.speed = Math.min(MAX_SPEED, this.speed + SPEED_RAMP * dt);
    const effectiveSpeed = this.speed * boostFactor;
    this.scrollOffset += dt * effectiveSpeed * 1.95;
    this.distance += dt * effectiveSpeed * 22;
    this.score += dt * effectiveSpeed * 14 * this.multiplier * scoreDouble;

    // Check biome progression
    const palette = getBlendedBiomePalette(this.distance, this.callbacks.getIsDark());
    if (palette.id !== this.currentBiomeId) {
      this.currentBiomeId = palette.id;
      this.currentBiomeName = palette.name;
      this.milestoneText = `Entering ${palette.name}`;
      this.milestoneTimer = 2.6;
      if (palette.id !== 'bamboo_forest') {
        this.unlockAchievement('biome_explorer', 'Biome Explorer');
      }
    }

    // Distance milestones
    const nextMs = MILESTONES[this.nextMilestoneIdx];
    if (nextMs && this.distance >= nextMs) {
      this.nextMilestoneIdx += 1;
      this.milestoneText = `${nextMs}m Milestone!`;
      this.milestoneTimer = 2.4;
      playBambooRunSound('milestone', this.callbacks.getIsMuted());
      if (nextMs >= 100) {
        this.unlockAchievement('first_steps', 'First 100m!');
      }
    }

    if (this.multiplierTimer > 0) {
      this.multiplierTimer -= dt;
      if (this.multiplierTimer <= 0) {
        this.multiplier = Math.max(1, this.multiplier - 1);
        if (this.multiplier > 1) this.multiplierTimer = 6;
      }
    }

    this.recoveryTimer += dt;
    if (this.recoveryTimer > 4.0 && this.chaseLead < 0.74) {
      this.chaseLead = Math.min(0.74, this.chaseLead + dt * 0.068);
    }

    const laneDiff = this.targetLane - this.visualLane;
    this.visualLane += laneDiff * Math.min(1, dt * 15);
    this.laneLean += (clamp(laneDiff * 0.42, -0.26, 0.26) - this.laneLean) * Math.min(1, dt * 12);
    this.pandaLane += (this.visualLane - this.pandaLane) * Math.min(1, dt * 6.5);

    if (this.jumpTimer > 0) {
      this.jumpTimer = Math.max(0, this.jumpTimer - dt);
      this.wasJumping = true;
    } else if (this.wasJumping) {
      this.wasJumping = false;
      playBambooRunSound('land', this.callbacks.getIsMuted());
      const p = this.project(this.visualLane, PLAYER_Z);
      this.spawnDust(p.x, p.y, 5);
    }

    if (this.slideTimer > 0) this.slideTimer = Math.max(0, this.slideTimer - dt);
    if (this.invulnTimer > 0) this.invulnTimer = Math.max(0, this.invulnTimer - dt);

    // Spawners
    this.spawnTimer -= dt;
    if (this.spawnTimer <= 0) {
      this.spawnObstacles();
      this.spawnTimer = clamp(1.36 - (this.speed - INITIAL_SPEED) * 1.1, 0.7, 1.36);
    }

    this.collectibleTimer -= dt;
    if (this.collectibleTimer <= 0) {
      this.spawnCollectibles();
      this.collectibleTimer = 1.0 + Math.random() * 0.75;
    }

    const isJumping = this.jumpTimer > 0;
    const isSliding = this.slideTimer > 0;
    const isGliding = this.powerUps.glider > 0;

    for (let i = this.obstacles.length - 1; i >= 0; i--) {
      const obs = this.obstacles[i];
      const obsSpeed = obs.kind === 'rolling_boulder' ? effectiveSpeed * 1.24 : effectiveSpeed;
      obs.z -= dt * obsSpeed;

      // Dynamic lane offset for moving platform / swinging log
      const effLane =
        obs.kind === 'moving_platform'
          ? Math.sin(this.runTime * 2.2 + obs.phaseOffset) * 0.9
          : obs.lane;

      if (!obs.hit && Math.abs(obs.z - PLAYER_Z) < 0.065) {
        if (Math.abs(effLane - this.visualLane) < 0.48) {
          const isLowJumpable =
            obs.kind === 'log' ||
            obs.kind === 'bridge_gap' ||
            obs.kind === 'water_gap' ||
            obs.kind === 'fire_trap' ||
            obs.kind === 'spinner';
          const isSlideable =
            obs.kind === 'gate' || obs.kind === 'temple_gate' || obs.kind === 'low_branch';

          const cleared =
            isGliding ||
            (isLowJumpable && isJumping) ||
            (isSlideable && isSliding);

          if (!cleared) {
            obs.hit = true;
            this.triggerHit();
          }
        }
      }

      if (obs.z < -0.26) this.obstacles.splice(i, 1);
    }

    const magnetActive = this.powerUps.magnet > 0;
    for (let i = this.collectibles.length - 1; i >= 0; i--) {
      const col = this.collectibles[i];
      col.z -= dt * effectiveSpeed;

      // Magnet pulls shoots & golden bamboo toward player lane
      if (
        magnetActive &&
        (col.kind === 'shoot' || col.kind === 'golden_bamboo') &&
        col.z < 0.55 &&
        col.z > -0.05
      ) {
        const pulled = Math.abs(col.lane - this.visualLane) < 1.35;
        if (pulled && Math.abs(col.z - PLAYER_Z) < 0.24) {
          col.collected = true;
          this.handleCollect(col.kind, this.targetLane);
          continue;
        }
      }

      if (!col.collected && Math.abs(col.z - PLAYER_Z) < 0.088) {
        if (Math.abs(col.lane - this.visualLane) < 0.58) {
          col.collected = true;
          this.handleCollect(col.kind, col.lane);
        }
      }

      if (col.collected || col.z < -0.22) this.collectibles.splice(i, 1);
    }

    if (!isJumping && !isGliding && Math.random() < dt * 10) {
      const p = this.project(this.visualLane, PLAYER_Z);
      this.spawnDust(p.x, p.y - 2, 1);
    }

    if (this.runTime - this.lastHudEmit > 0.075) {
      this.emitHud(false);
    }
  }

  private handleCollect(kind: CollectibleKind, lane: Lane) {
    const p = this.project(lane, PLAYER_Z);
    const doubleFactor = this.powerUps.double_score > 0 ? 2 : 1;

    if (kind === 'shoot') {
      this.shootsCollected += 1;
      this.collectStreak += 1;
      const pts = 10 * this.multiplier * doubleFactor;
      this.score += pts;
      this.spawnBurst(p.x, p.y - 46, '#4ade80', 10);
      this.spawnFloatingText(p.x, p.y - 72, `+${pts}`, '#bbf7d0');
      playBambooRunSound('shoot', this.callbacks.getIsMuted());
      if (this.shootsCollected >= 20) {
        this.unlockAchievement('shoot_collector', 'Bamboo Collector');
      }
      if (this.collectStreak >= 10) {
        this.unlockAchievement('streak_master', '10x Streak!');
      }
    } else if (kind === 'golden_bamboo') {
      this.shootsCollected += 3;
      this.collectStreak += 1;
      const pts = 35 * this.multiplier * doubleFactor;
      this.score += pts;
      this.spawnBurst(p.x, p.y - 48, '#facc15', 14);
      this.spawnFloatingText(p.x, p.y - 76, `+${pts}`, '#fef08a');
      playBambooRunSound('golden_bamboo', this.callbacks.getIsMuted());
    } else if (kind === 'scroll') {
      const pts = 50 * this.multiplier * doubleFactor;
      this.score += pts;
      this.multiplier = Math.min(5, this.multiplier + 1);
      this.multiplierTimer = 8;
      this.spawnBurst(p.x, p.y - 50, '#fbbf24', 18);
      this.spawnFloatingText(p.x, p.y - 80, `+${pts} · ${this.multiplier}x`, '#fde68a');
      playBambooRunSound('scroll', this.callbacks.getIsMuted());
    } else if (kind === 'shield') {
      this.hasShield = true;
      this.spawnBurst(p.x, p.y - 48, '#34d399', 16);
      this.spawnFloatingText(p.x, p.y - 80, 'SHIELD!', '#6ee7b7');
      playBambooRunSound('shield', this.callbacks.getIsMuted());
    } else if (kind === 'revive') {
      this.revivesLeft += 1;
      this.spawnBurst(p.x, p.y - 48, '#fde047', 18);
      this.spawnFloatingText(p.x, p.y - 82, '+1 REVIVE!', '#fef08a');
      playBambooRunSound('revive', this.callbacks.getIsMuted());
    } else {
      // Timed power-up
      this.powerUps[kind] = POWERUP_DURATIONS[kind];
      const labels: Record<PowerUpKind, { text: string; color: string }> = {
        magnet: { text: 'MAGNET!', color: '#93c5fd' },
        double_score: { text: '2X SCORE!', color: '#fde68a' },
        speed_boost: { text: 'DASH!', color: '#f9a8d4' },
        invincibility: { text: 'INVINCIBLE!', color: '#fef08a' },
        glider: { text: 'GLIDER!', color: '#6ee7b7' },
      };
      const meta = labels[kind];
      this.spawnBurst(p.x, p.y - 48, meta.color, 18);
      this.spawnFloatingText(p.x, p.y - 82, meta.text, meta.color);
      playBambooRunSound('powerup', this.callbacks.getIsMuted());
      if (kind === 'glider') {
        this.unlockAchievement('sky_glider', 'Sky Glider');
      }
    }
    this.emitHud(true);
  }

  private emitHud(force: boolean) {
    if (!force && this.runTime - this.lastHudEmit < 0.07) return;
    this.lastHudEmit = this.runTime;

    const activePowerUps: ActivePowerUp[] = [];
    (Object.keys(this.powerUps) as PowerUpKind[]).forEach((kind) => {
      const remaining = this.powerUps[kind];
      if (remaining > 0) {
        activePowerUps.push({
          kind,
          remaining,
          duration: POWERUP_DURATIONS[kind],
        });
      }
    });

    this.callbacks.onHudUpdate({
      phase: this.phase,
      score: Math.floor(this.score),
      highScore: Math.max(this.highScore, Math.floor(this.score)),
      distanceMeters: Math.floor(this.distance),
      multiplier: this.multiplier,
      shootsCollected: this.shootsCollected,
      collectStreak: this.collectStreak,
      hasShield: this.hasShield,
      revivesLeft: this.revivesLeft,
      chaseLead: this.chaseLead,
      pandaMood: this.getPandaMood(),
      biomeId: this.currentBiomeId,
      biomeName: this.currentBiomeName,
      activePowerUps,
      milestoneText: this.milestoneText,
      achievementToast: this.achievementToast,
      unlockedAchievements: Array.from(this.unlockedAchievements),
      isNewBest: this.isNewBest,
    });
  }

  private render() {
    const ctx = this.ctx;
    const w = this.width;
    const h = this.height;
    const dark = this.callbacks.getIsDark();
    const isLowQuality = this.callbacks.getQuality() === 'low';
    const horizonY = this.getHorizonY();
    const palette = getBlendedBiomePalette(this.distance, dark);

    ctx.save();
    if (this.shakeTimer > 0) {
      const amt = this.shakeIntensity * (this.shakeTimer / 0.34);
      ctx.translate((Math.random() - 0.5) * amt * 2, (Math.random() - 0.5) * amt * 2);
    }

    // 1. Blended Biome Sky Gradient
    const sky = ctx.createLinearGradient(0, 0, 0, horizonY + 80);
    sky.addColorStop(0, palette.skyTop);
    sky.addColorStop(0.5, palette.skyMid);
    sky.addColorStop(1, palette.skyBottom);
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, w, h);

    // Horizon sun / moon glow
    const sunGrad = ctx.createRadialGradient(
      w * 0.5,
      horizonY - 14,
      10,
      w * 0.5,
      horizonY - 14,
      w * 0.44,
    );
    if (dark || palette.id === 'dark_jungle') {
      sunGrad.addColorStop(0, 'rgba(167, 243, 208, 0.3)');
      sunGrad.addColorStop(1, 'rgba(4, 13, 9, 0)');
    } else {
      sunGrad.addColorStop(0, 'rgba(255, 253, 235, 0.9)');
      sunGrad.addColorStop(1, 'rgba(255, 253, 235, 0)');
    }
    ctx.fillStyle = sunGrad;
    ctx.fillRect(0, 0, w, h * 0.72);

    // 2. Distant misty mountain silhouettes
    ctx.fillStyle = palette.hill;
    ctx.globalAlpha = dark ? 0.55 : 0.6;
    ctx.beginPath();
    ctx.moveTo(0, horizonY + 12);
    ctx.quadraticCurveTo(w * 0.2, horizonY - 68, w * 0.42, horizonY - 14);
    ctx.quadraticCurveTo(w * 0.62, horizonY - 56, w * 0.82, horizonY - 22);
    ctx.quadraticCurveTo(w * 0.94, horizonY - 48, w, horizonY - 10);
    ctx.lineTo(w, horizonY + 12);
    ctx.closePath();
    ctx.fill();
    ctx.globalAlpha = 1;

    // 3. Biome-specific distant landmark (waterfalls in Waterfall Valley!)
    if (palette.id === 'waterfall_valley') {
      ctx.fillStyle = 'rgba(204, 251, 241, 0.32)';
      const drift = (this.runTime * 60) % 24;
      for (const fx of [w * 0.18, w * 0.82]) {
        ctx.fillRect(fx - 14, horizonY - 56, 28, 68);
        ctx.fillStyle = 'rgba(255,255,255,0.45)';
        ctx.fillRect(fx - 6, horizonY - 56 + drift * 0.5, 4, 22);
        ctx.fillStyle = 'rgba(204, 251, 241, 0.32)';
      }
    }

    // 4. Forest / canyon floor
    const floorGrad = ctx.createLinearGradient(0, horizonY, 0, h);
    floorGrad.addColorStop(0, palette.floorFar);
    floorGrad.addColorStop(1, palette.floorNear);
    ctx.fillStyle = floorGrad;
    ctx.fillRect(0, horizonY, w, h - horizonY);

    // 5. Ancient stone/timber 3-lane track
    this.renderTrack(ctx, palette, dark);

    // 6. Sunbeams / light shafts
    if (!isLowQuality) {
      this.renderLightShafts(ctx, w, h, dark);
    }

    // 7. Flanking bamboo/pillar corridor
    this.renderCorridor(ctx, palette);

    // 8. Obstacles & collectibles sorted far -> near
    const drawList: Array<{ z: number; draw: () => void }> = [];
    for (const col of this.collectibles) {
      if (!col.collected) {
        drawList.push({ z: col.z, draw: () => this.renderCollectible(ctx, col) });
      }
    }
    for (const obs of this.obstacles) {
      drawList.push({ z: obs.z, draw: () => this.renderObstacle(ctx, obs, dark) });
    }
    drawList.sort((a, b) => b.z - a.z);
    for (const item of drawList) {
      item.draw();
    }

    // 9. Runner & chasing Panda
    this.renderRunner(ctx);
    this.renderChasingPanda(ctx);

    // 10. Canopy foliage arch
    if (!isLowQuality) {
      ctx.save();
      ctx.fillStyle = dark ? 'rgba(6, 20, 12, 0.65)' : 'rgba(16, 78, 38, 0.28)';
      const sway = Math.sin(this.runTime * 1.4) * 5;
      for (const side of [-1, 1]) {
        const originX = side === -1 ? 0 : w;
        for (let i = 0; i < 4; i++) {
          ctx.save();
          ctx.translate(originX, 12 + i * 16);
          ctx.rotate(-side * (0.28 + i * 0.14) + sway * 0.008);
          ctx.beginPath();
          ctx.ellipse(-side * (56 + i * 18), 0, 74, 16, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }
      }
      ctx.restore();
    }

    // 11. Pooled particles
    for (let i = 0; i < this.particles.length; i++) {
      const pt = this.particles[i];
      if (!pt.active) continue;
      const alpha = Math.max(0, 1 - pt.life / pt.maxLife);
      ctx.globalAlpha = alpha;
      ctx.fillStyle = pt.color;
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, pt.size * alpha, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    // 12. Pooled floating score popups
    ctx.textAlign = 'center';
    for (let i = 0; i < this.floatingTexts.length; i++) {
      const ft = this.floatingTexts[i];
      if (!ft.active) continue;
      const alpha = Math.max(0, 1 - ft.life / ft.maxLife);
      ctx.globalAlpha = alpha;
      ctx.font = '700 16px "Plus Jakarta Sans", system-ui, sans-serif';
      ctx.strokeStyle = 'rgba(0,0,0,0.58)';
      ctx.lineWidth = 3;
      ctx.strokeText(ft.text, ft.x, ft.y);
      ctx.fillStyle = ft.color;
      ctx.fillText(ft.text, ft.x, ft.y);
    }
    ctx.globalAlpha = 1;

    // 13. Drifting leaves (high quality)
    if (!isLowQuality) {
      for (const lf of this.ambientLeaves) {
        ctx.save();
        ctx.translate(lf.x * w, lf.y * h);
        ctx.rotate(lf.rot);
        ctx.fillStyle = palette.leaf;
        ctx.globalAlpha = 0.56;
        ctx.beginPath();
        ctx.ellipse(0, 0, lf.size, lf.size * 0.34, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    }

    // 14. Fireflies (dark mode or Dark Jungle biome)
    if (dark || palette.id === 'dark_jungle') {
      for (const f of this.fireflies) {
        const pulse = 0.22 + 0.78 * Math.pow(0.5 + 0.5 * Math.sin(f.phase), 2);
        const fx = f.x * w;
        const fy = f.y * h + Math.sin(f.phase * 1.4) * 6;
        ctx.fillStyle = f.warm
          ? `rgba(253, 230, 138, ${pulse * 0.85})`
          : `rgba(184, 245, 196, ${pulse * 0.85})`;
        ctx.beginPath();
        ctx.arc(fx, fy, f.r, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // 15. Speed lines during fast run or speed boost
    if (this.phase === 'PLAYING' && (this.speed > 0.66 || this.powerUps.speed_boost > 0)) {
      const intensity = this.powerUps.speed_boost > 0 ? 0.38 : clamp((this.speed - 0.66) / 0.36, 0, 1) * 0.24;
      ctx.strokeStyle =
        this.powerUps.speed_boost > 0
          ? `rgba(249, 168, 212, ${intensity})`
          : `rgba(255, 255, 255, ${intensity})`;
      ctx.lineWidth = 2;
      for (let i = 0; i < 6; i++) {
        const side = i % 2 === 0 ? 0.06 + i * 0.03 : 0.94 - i * 0.03;
        const ly = (this.runTime * 480 + i * 110) % h;
        ctx.beginPath();
        ctx.moveTo(w * side, ly);
        ctx.lineTo(w * side, ly + 44);
        ctx.stroke();
      }
    }

    // 16. Tension edge vignette when panda is close
    if (this.phase === 'PLAYING' && this.chaseLead < 0.4) {
      const pulse = 0.55 + 0.45 * Math.sin(this.runTime * 9);
      const strength = clamp((0.4 - this.chaseLead) / 0.4, 0, 1) * 0.34 * pulse;
      const vig = ctx.createRadialGradient(
        w * 0.5,
        h * 0.5,
        Math.min(w, h) * 0.32,
        w * 0.5,
        h * 0.5,
        Math.max(w, h) * 0.72,
      );
      vig.addColorStop(0, 'rgba(0,0,0,0)');
      vig.addColorStop(1, `rgba(239, 68, 68, ${strength})`);
      ctx.fillStyle = vig;
      ctx.fillRect(0, 0, w, h);
    }

    ctx.restore();
  }

  private renderLightShafts(ctx: CanvasRenderingContext2D, w: number, h: number, dark: boolean) {
    ctx.save();
    for (let i = 0; i < 3; i++) {
      const drift = Math.sin(this.runTime * 0.4 + i * 2) * 24;
      const x = w * (0.28 + i * 0.22) + drift;
      const beam = ctx.createLinearGradient(x, 0, x - 90, h * 0.85);
      beam.addColorStop(0, dark ? 'rgba(134, 239, 172, 0.07)' : 'rgba(255, 253, 224, 0.26)');
      beam.addColorStop(1, 'rgba(255, 253, 224, 0)');
      ctx.fillStyle = beam;
      ctx.beginPath();
      ctx.moveTo(x - 18, 0);
      ctx.lineTo(x + 36, 0);
      ctx.lineTo(x - 50, h * 0.9);
      ctx.lineTo(x - 125, h * 0.9);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  }

  private renderTrack(ctx: CanvasRenderingContext2D, palette: BiomePalette, dark: boolean) {
    const horizonY = this.getHorizonY();
    const h = this.height;
    const farLeft = this.project(-1.58, 1.04);
    const farRight = this.project(1.58, 1.04);
    const nearLeft = this.project(-1.58, -0.08);
    const nearRight = this.project(1.58, -0.08);

    const pathGrad = ctx.createLinearGradient(0, horizonY, 0, h);
    pathGrad.addColorStop(0, palette.pathFar);
    pathGrad.addColorStop(1, palette.pathNear);
    ctx.fillStyle = pathGrad;
    ctx.beginPath();
    ctx.moveTo(farLeft.x, farLeft.y);
    ctx.lineTo(farRight.x, farRight.y);
    ctx.lineTo(nearRight.x, nearRight.y);
    ctx.lineTo(nearLeft.x, nearLeft.y);
    ctx.closePath();
    ctx.fill();

    // Flagstone / plank seams
    const numStripes = 14;
    const baseOffset = this.scrollOffset % 1;
    for (let i = 0; i < numStripes; i++) {
      const z = 1.02 - ((i + baseOffset) / numStripes) * 1.1;
      if (z < -0.06 || z > 1.02) continue;
      const l = this.project(-1.54, z);
      const r = this.project(1.54, z);
      const fade = clamp(1 - z * 0.85, 0.12, 1);

      ctx.strokeStyle = dark
        ? `rgba(134, 239, 172, ${0.14 * fade})`
        : `rgba(82, 52, 22, ${0.24 * fade})`;
      ctx.lineWidth = Math.max(1, l.scale * 2.2);
      ctx.beginPath();
      ctx.moveTo(l.x, l.y);
      ctx.lineTo(r.x, r.y);
      ctx.stroke();
    }

    // Lane dividers
    ctx.strokeStyle = dark ? 'rgba(134, 239, 172, 0.18)' : 'rgba(255, 248, 224, 0.42)';
    ctx.lineWidth = 2;
    for (const laneEdge of [-0.5, 0.5]) {
      const f = this.project(laneEdge, 1.04);
      const n = this.project(laneEdge, -0.08);
      ctx.beginPath();
      ctx.moveTo(f.x, f.y);
      ctx.lineTo(n.x, n.y);
      ctx.stroke();
    }

    // Raised side rails
    ctx.strokeStyle = palette.rail;
    ctx.lineWidth = 7;
    for (const side of [-1.58, 1.58]) {
      const f = this.project(side, 1.04);
      const n = this.project(side, -0.08);
      ctx.beginPath();
      ctx.moveTo(f.x, f.y);
      ctx.lineTo(n.x, n.y);
      ctx.stroke();
    }

    // Horizon mist fade
    const fog = ctx.createLinearGradient(0, horizonY, 0, horizonY + 52);
    fog.addColorStop(0, palette.fog);
    fog.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.globalAlpha = 0.72;
    ctx.fillStyle = fog;
    ctx.fillRect(0, horizonY - 2, this.width, 54);
    ctx.globalAlpha = 1;
  }

  private renderCorridor(ctx: CanvasRenderingContext2D, palette: BiomePalette) {
    const count = 9;
    const baseOffset = this.scrollOffset % 1;
    for (let i = 0; i < count; i++) {
      const z = 1.04 - ((i + baseOffset) / count) * 1.1;
      if (z < -0.08 || z > 1.02) continue;
      const fogAlpha = clamp(1.15 - z * 0.9, 0.18, 1);

      for (const side of [-1, 1]) {
        const laneOffset = side * (1.88 + (i % 2) * 0.3);
        const p = this.project(laneOffset, z);
        const stalkW = Math.max(3, 20 * p.scale);
        const stalkH = Math.max(70, 380 * p.scale);
        const topY = p.y - stalkH;

        ctx.save();
        ctx.globalAlpha = fogAlpha;

        const culm = ctx.createLinearGradient(p.x - stalkW / 2, 0, p.x + stalkW / 2, 0);
        culm.addColorStop(0, palette.stalkDark);
        culm.addColorStop(0.35, palette.stalkLight);
        culm.addColorStop(0.72, palette.stalkMid);
        culm.addColorStop(1, palette.stalkDark);
        ctx.fillStyle = culm;
        ctx.fillRect(p.x - stalkW / 2, topY, stalkW, stalkH + 10);

        for (let n = 1; n <= 4; n++) {
          const ny = p.y - stalkH * (n / 4.3);
          ctx.fillStyle = palette.stalkDark;
          ctx.fillRect(p.x - stalkW * 0.6, ny, stalkW * 1.2, Math.max(2, 4 * p.scale));
        }

        const sway = Math.sin(this.runTime * 2.4 + i + side) * 6 * p.scale;
        ctx.fillStyle = palette.leaf;
        ctx.beginPath();
        ctx.ellipse(
          p.x - side * 20 * p.scale + sway,
          p.y - stalkH * 0.7,
          22 * p.scale,
          5.5 * p.scale,
          -side * 0.35,
          0,
          Math.PI * 2,
        );
        ctx.fill();

        ctx.restore();
      }
    }
  }

  private renderObstacle(ctx: CanvasRenderingContext2D, obs: ObstacleEntity, dark: boolean) {
    const effLane =
      obs.kind === 'moving_platform'
        ? Math.sin(this.runTime * 2.2 + obs.phaseOffset) * 0.9
        : obs.lane;
    const p = this.project(effLane, obs.z);
    const s = p.scale;
    const fogAlpha = clamp(1.15 - obs.z * 0.72, 0.22, 1);

    ctx.save();
    ctx.globalAlpha = fogAlpha;
    ctx.translate(p.x, p.y);

    if (obs.kind === 'log') {
      const w = 82 * s;
      const h = 25 * s;
      ctx.fillStyle = 'rgba(0,0,0,0.34)';
      ctx.beginPath();
      ctx.ellipse(0, 3 * s, w * 0.54, 8 * s, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#16a34a';
      ctx.beginPath();
      ctx.roundRect(-w / 2, -h, w, h, 9 * s);
      ctx.fill();
      ctx.fillStyle = '#fde68a';
      ctx.beginPath();
      ctx.ellipse(-w / 2 + 4 * s, -h / 2, 5 * s, h * 0.44, 0, 0, Math.PI * 2);
      ctx.ellipse(w / 2 - 4 * s, -h / 2, 5 * s, h * 0.44, 0, 0, Math.PI * 2);
      ctx.fill();
    } else if (obs.kind === 'bridge_gap' || obs.kind === 'water_gap') {
      const w = 86 * s;
      const h = 28 * s;
      ctx.fillStyle = obs.kind === 'water_gap' ? '#0284c7' : '#0b1218';
      ctx.beginPath();
      ctx.roundRect(-w / 2, -h * 0.65, w, h, 5 * s);
      ctx.fill();
      if (obs.kind === 'water_gap') {
        ctx.fillStyle = 'rgba(186, 230, 253, 0.55)';
        ctx.fillRect(-w * 0.35, -h * 0.25, w * 0.7, 3 * s);
      }
    } else if (obs.kind === 'fire_trap') {
      const flicker = Math.sin(this.runTime * 18 + obs.phaseOffset) * 6 * s;
      ctx.fillStyle = '#78350f';
      ctx.fillRect(-26 * s, -8 * s, 52 * s, 10 * s);
      ctx.fillStyle = '#f97316';
      ctx.beginPath();
      ctx.moveTo(-20 * s, -6 * s);
      ctx.quadraticCurveTo(-8 * s, -48 * s - flicker, 0, -24 * s);
      ctx.quadraticCurveTo(10 * s, -52 * s + flicker, 20 * s, -6 * s);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#fef08a';
      ctx.beginPath();
      ctx.moveTo(-10 * s, -6 * s);
      ctx.quadraticCurveTo(0, -34 * s - flicker * 0.6, 10 * s, -6 * s);
      ctx.closePath();
      ctx.fill();
    } else if (obs.kind === 'spinner') {
      const r = 28 * s;
      ctx.save();
      ctx.translate(0, -22 * s);
      ctx.rotate(this.runTime * 5 + obs.phaseOffset);
      ctx.fillStyle = '#d97706';
      ctx.fillRect(-r, -5 * s, r * 2, 10 * s);
      ctx.fillRect(-5 * s, -r, 10 * s, r * 2);
      ctx.fillStyle = '#451a03';
      ctx.beginPath();
      ctx.arc(0, 0, 7 * s, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    } else if (obs.kind === 'falling_bamboo' || obs.kind === 'swinging_log') {
      const sway = Math.sin(this.runTime * 3.5 + obs.phaseOffset) * 14 * s;
      ctx.save();
      ctx.translate(sway, 0);
      ctx.fillStyle = '#15803d';
      ctx.beginPath();
      ctx.roundRect(-10 * s, -86 * s, 20 * s, 86 * s, 6 * s);
      ctx.fill();
      ctx.fillStyle = '#fde68a';
      ctx.fillRect(-11 * s, -30 * s, 22 * s, 4 * s);
      ctx.fillRect(-11 * s, -60 * s, 22 * s, 4 * s);
      ctx.restore();
    } else if (obs.kind === 'gate' || obs.kind === 'temple_gate' || obs.kind === 'low_branch') {
      const w = 92 * s;
      const postH = 88 * s;
      const barH = 26 * s;
      const barY = -postH + 4 * s;
      ctx.fillStyle = obs.kind === 'temple_gate' ? '#57534e' : dark ? '#166534' : '#15803d';
      ctx.fillRect(-w / 2, -postH, 10 * s, postH);
      ctx.fillRect(w / 2 - 10 * s, -postH, 10 * s, postH);
      ctx.fillStyle =
        obs.kind === 'low_branch'
          ? '#16a34a'
          : obs.kind === 'temple_gate'
            ? '#78716c'
            : '#f59e0b';
      ctx.beginPath();
      ctx.roundRect(-w / 2 - 5 * s, barY, w + 10 * s, barH, 6 * s);
      ctx.fill();
      ctx.strokeStyle = '#fffbeb';
      ctx.lineWidth = Math.max(1.5, 2.5 * s);
      ctx.beginPath();
      ctx.moveTo(-9 * s, barY + barH * 0.34);
      ctx.lineTo(0, barY + barH * 0.72);
      ctx.lineTo(9 * s, barY + barH * 0.34);
      ctx.stroke();
    } else if (obs.kind === 'moving_platform') {
      ctx.fillStyle = '#64748b';
      ctx.beginPath();
      ctx.roundRect(-38 * s, -22 * s, 76 * s, 22 * s, 5 * s);
      ctx.fill();
      ctx.fillStyle = '#94a3b8';
      ctx.fillRect(-34 * s, -20 * s, 68 * s, 6 * s);
    } else {
      // boulder & rolling_boulder
      const r = 34 * s;
      ctx.save();
      if (obs.kind === 'rolling_boulder') {
        ctx.translate(0, -r * 0.9);
        ctx.rotate(this.runTime * 6);
        ctx.translate(0, r * 0.9);
      }
      ctx.fillStyle = 'rgba(0,0,0,0.34)';
      ctx.beginPath();
      ctx.ellipse(0, 3 * s, r * 1.1, 8 * s, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = obs.kind === 'rolling_boulder' ? '#78716c' : dark ? '#334155' : '#64748b';
      ctx.beginPath();
      ctx.moveTo(-r, 0);
      ctx.lineTo(-r * 0.85, -r * 1.05);
      ctx.lineTo(-r * 0.18, -r * 1.45);
      ctx.lineTo(r * 0.68, -r * 1.14);
      ctx.lineTo(r, 0);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#22c55e';
      ctx.beginPath();
      ctx.ellipse(-r * 0.1, -r * 1.18, r * 0.56, r * 0.24, -0.1, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    ctx.restore();
  }

  private renderCollectible(ctx: CanvasRenderingContext2D, col: CollectibleEntity) {
    const p = this.project(col.lane, col.z);
    const s = p.scale;
    const bob = Math.sin(this.runTime * 5 + col.bobOffset) * 6 * s;

    ctx.save();
    ctx.translate(p.x, p.y - 34 * s + bob);

    const haloColor =
      col.kind === 'shoot'
        ? 'rgba(74, 222, 128, 0.34)'
        : col.kind === 'golden_bamboo' || col.kind === 'scroll' || col.kind === 'double_score' || col.kind === 'invincibility' || col.kind === 'revive'
          ? 'rgba(250, 204, 21, 0.42)'
          : col.kind === 'magnet'
            ? 'rgba(96, 165, 250, 0.42)'
            : col.kind === 'speed_boost'
              ? 'rgba(244, 114, 182, 0.42)'
              : 'rgba(52, 211, 153, 0.42)';

    ctx.fillStyle = haloColor;
    ctx.beginPath();
    ctx.arc(0, 0, 19 * s, 0, Math.PI * 2);
    ctx.fill();

    if (col.kind === 'shoot' || col.kind === 'golden_bamboo') {
      ctx.fillStyle = col.kind === 'golden_bamboo' ? '#facc15' : '#22c55e';
      ctx.beginPath();
      ctx.ellipse(0, 2 * s, 7 * s, 13 * s, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = col.kind === 'golden_bamboo' ? '#fef9c3' : '#dcfce7';
      ctx.beginPath();
      ctx.ellipse(-2 * s, -2 * s, 2.8 * s, 6.5 * s, -0.15, 0, Math.PI * 2);
      ctx.fill();
    } else if (col.kind === 'scroll') {
      ctx.fillStyle = '#fef3c7';
      ctx.fillRect(-13 * s, -9 * s, 26 * s, 18 * s);
      ctx.fillStyle = '#d97706';
      ctx.fillRect(-16 * s, -11 * s, 5 * s, 22 * s);
      ctx.fillRect(11 * s, -11 * s, 5 * s, 22 * s);
    } else {
      const iconColor =
        col.kind === 'shield'
          ? '#10b981'
          : col.kind === 'magnet'
            ? '#3b82f6'
            : col.kind === 'speed_boost'
              ? '#ec4899'
              : col.kind === 'glider'
                ? '#14b8a6'
                : col.kind === 'revive'
                  ? '#eab308'
                  : '#f59e0b';
      ctx.fillStyle = iconColor;
      ctx.beginPath();
      ctx.arc(0, 0, 13 * s, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = Math.max(1.5, 2 * s);
      ctx.stroke();

      ctx.fillStyle = '#ffffff';
      ctx.font = `700 ${Math.max(8, Math.round(12 * s))}px system-ui, sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      const glyph =
        col.kind === 'shield'
          ? 'S'
          : col.kind === 'magnet'
            ? 'M'
            : col.kind === 'double_score'
              ? '2x'
              : col.kind === 'speed_boost'
                ? '»'
                : col.kind === 'glider'
                  ? 'G'
                  : col.kind === 'revive'
                    ? '♥'
                    : '★';
      ctx.fillText(glyph, 0, 0.5 * s);
    }

    ctx.restore();
  }

  private renderRunner(ctx: CanvasRenderingContext2D) {
    const p = this.project(this.visualLane, PLAYER_Z);
    const s = p.scale * 0.96;
    const isJumping = this.jumpTimer > 0;
    const isSliding = this.slideTimer > 0;
    const isGliding = this.powerUps.glider > 0;
    const jumpNorm = isJumping ? 1 - this.jumpTimer / JUMP_DURATION : 0;
    const jumpHeight = isGliding
      ? 68 * s + Math.sin(this.runTime * 6) * 8 * s
      : isJumping
        ? Math.sin(jumpNorm * Math.PI) * 90 * s
        : 0;
    const stride = this.phase === 'PLAYING' ? Math.sin(this.runTime * 15) : 0;

    if (this.invulnTimer > 0 && Math.floor(this.runTime * 16) % 2 === 0) {
      return;
    }

    ctx.save();
    ctx.translate(p.x, p.y);

    const shadowScale = clamp(1 - jumpHeight / (155 * s), 0.42, 1);
    ctx.fillStyle = 'rgba(0, 0, 0, 0.34)';
    ctx.beginPath();
    ctx.ellipse(0, 2 * s, 24 * s * shadowScale, 7.5 * s * shadowScale, 0, 0, Math.PI * 2);
    ctx.fill();

    // Active Shield / Invincibility Aura
    if (this.hasShield || this.powerUps.invincibility > 0) {
      const golden = this.powerUps.invincibility > 0;
      ctx.strokeStyle = golden ? 'rgba(250, 204, 21, 0.95)' : 'rgba(52, 211, 153, 0.9)';
      ctx.fillStyle = golden ? 'rgba(250, 204, 21, 0.16)' : 'rgba(52, 211, 153, 0.14)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.ellipse(0, -48 * s - jumpHeight, 35 * s, (isSliding ? 27 : 54) * s, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }

    ctx.translate(0, -jumpHeight);
    ctx.rotate(this.laneLean);

    // Flying Bamboo Glider wings
    if (isGliding) {
      ctx.fillStyle = '#14b8a6';
      ctx.beginPath();
      ctx.moveTo(0, -96 * s);
      ctx.lineTo(-56 * s, -74 * s);
      ctx.lineTo(-10 * s, -72 * s);
      ctx.lineTo(10 * s, -72 * s);
      ctx.lineTo(56 * s, -74 * s);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = '#99f6e4';
      ctx.lineWidth = 2;
      ctx.stroke();
    }

    if (isSliding) {
      ctx.scale(1.14, 0.52);
    }

    ctx.lineCap = 'round';
    for (const side of [-1, 1]) {
      const phase = side === -1 ? stride : -stride;
      const hipX = side * 7 * s;
      const kneeY = -16 * s - Math.max(0, phase) * 5 * s;
      const footX = side * 9 * s + phase * 5 * s;
      const footY = -4 * s - Math.max(0, phase) * 10 * s;

      ctx.strokeStyle = '#1e293b';
      ctx.lineWidth = 8.5 * s;
      ctx.beginPath();
      ctx.moveTo(hipX, -29 * s);
      ctx.lineTo(hipX + side * 1.5 * s, kneeY);
      ctx.lineTo(footX, footY);
      ctx.stroke();

      ctx.fillStyle = '#f8fafc';
      ctx.beginPath();
      ctx.ellipse(footX, footY + 2 * s, 6 * s, 3.6 * s, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    const jacketGrad = ctx.createLinearGradient(-16 * s, -62 * s, 16 * s, -26 * s);
    jacketGrad.addColorStop(0, '#3b82f6');
    jacketGrad.addColorStop(1, '#1d4ed8');
    ctx.fillStyle = jacketGrad;
    ctx.beginPath();
    ctx.roundRect(-16 * s, -63 * s, 32 * s, 36 * s, 9 * s);
    ctx.fill();

    // Explorer backpack
    ctx.fillStyle = '#92400e';
    ctx.beginPath();
    ctx.roundRect(-12 * s, -59 * s, 24 * s, 24 * s, 5 * s);
    ctx.fill();
    ctx.fillStyle = '#b45309';
    ctx.fillRect(-10 * s, -55 * s, 20 * s, 6 * s);

    // Flowing emerald scarf
    const wave1 = Math.sin(this.runTime * 18) * 6 * s;
    const wave2 = Math.cos(this.runTime * 16) * 8 * s;
    ctx.fillStyle = '#10b981';
    ctx.beginPath();
    ctx.moveTo(-9 * s, -59 * s);
    ctx.quadraticCurveTo(-22 * s, -52 * s + wave1, -36 * s, -38 * s + wave2);
    ctx.lineTo(-27 * s, -33 * s + wave2);
    ctx.quadraticCurveTo(-15 * s, -46 * s + wave1, -5 * s, -53 * s);
    ctx.closePath();
    ctx.fill();

    ctx.strokeStyle = '#1d4ed8';
    ctx.lineWidth = 7 * s;
    ctx.beginPath();
    ctx.moveTo(-16 * s, -54 * s);
    ctx.lineTo(-23 * s, (-36 - stride * 11) * s);
    ctx.moveTo(16 * s, -54 * s);
    ctx.lineTo(23 * s, (-36 + stride * 11) * s);
    ctx.stroke();

    ctx.fillStyle = '#fde68a';
    ctx.beginPath();
    ctx.arc(0, -76 * s, 13 * s, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#1e293b';
    ctx.beginPath();
    ctx.arc(0, -79 * s, 13.8 * s, Math.PI * 0.92, Math.PI * 2.08);
    ctx.fill();

    ctx.restore();
  }

  private renderChasingPanda(ctx: CanvasRenderingContext2D) {
    const mood = this.getPandaMood();
    const zOffset =
      this.phase === 'GAME_OVER'
        ? 0.01 - this.pounceProgress * 0.04
        : -0.06 - this.chaseLead * 0.14;
    const p = this.project(this.pandaLane, zOffset);
    const s = p.scale * (this.phase === 'GAME_OVER' ? 0.96 + this.pounceProgress * 0.22 : 0.8);
    const bound = Math.abs(Math.sin(this.runTime * 11.5)) * 13 * s;
    const earBob = Math.sin(this.runTime * 11.5) * 2.5 * s;

    ctx.save();
    const py = this.height * 0.96 - (1 - this.chaseLead) * 40 - bound;
    ctx.translate(p.x, Math.min(this.height + 16, py));

    ctx.fillStyle = 'rgba(0, 0, 0, 0.34)';
    ctx.beginPath();
    ctx.ellipse(0, bound + 4 * s, 28 * s, 8 * s, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#181c1a';
    ctx.beginPath();
    ctx.arc(-20 * s, -56 * s + earBob, 10.2 * s, 0, Math.PI * 2);
    ctx.arc(20 * s, -56 * s - earBob, 10.2 * s, 0, Math.PI * 2);
    ctx.fill();

    const bodyGrad = ctx.createRadialGradient(-6 * s, -30 * s, 4 * s, 0, -24 * s, 30 * s);
    bodyGrad.addColorStop(0, '#ffffff');
    bodyGrad.addColorStop(0.72, '#f1f5f0');
    bodyGrad.addColorStop(1, '#cbd5cf');
    ctx.fillStyle = bodyGrad;
    ctx.beginPath();
    ctx.ellipse(0, -24 * s, 27 * s, 24 * s, 0, 0, Math.PI * 2);
    ctx.fill();

    for (const side of [-1, 1]) {
      const swing = Math.sin(this.runTime * 11.5 + side) * 5 * s;
      ctx.fillStyle = '#181c1a';
      ctx.beginPath();
      ctx.ellipse(side * 26 * s, -36 * s + swing, 9 * s, 15.5 * s, side * 0.48, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#d6b49c';
      ctx.beginPath();
      ctx.ellipse(side * 28 * s, -41 * s + swing, 4.2 * s, 3.4 * s, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    const headGrad = ctx.createRadialGradient(-5 * s, -50 * s, 3 * s, 0, -44 * s, 24 * s);
    headGrad.addColorStop(0, '#ffffff');
    headGrad.addColorStop(0.75, '#f2f0ea');
    headGrad.addColorStop(1, '#cfc9be');
    ctx.fillStyle = headGrad;
    ctx.beginPath();
    ctx.arc(0, -44 * s, 22.5 * s, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#181c1a';
    ctx.beginPath();
    ctx.ellipse(-9 * s, -44 * s, 6.4 * s, 7.8 * s, 0.25, 0, Math.PI * 2);
    ctx.ellipse(9 * s, -44 * s, 6.4 * s, 7.8 * s, -0.25, 0, Math.PI * 2);
    ctx.fill();

    for (const side of [-1, 1]) {
      ctx.fillStyle = '#fffdf8';
      ctx.beginPath();
      ctx.arc(side * 8.5 * s, -44.5 * s, 3.2 * s, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#14110f';
      ctx.beginPath();
      ctx.arc(side * 8.5 * s, -44.5 * s, 2.1 * s, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(side * 8.5 * s - 0.9 * s, -45.4 * s, 0.9 * s, 0, Math.PI * 2);
      ctx.fill();
    }

    // Playful determined eyebrows when chasing closely
    if (mood === 'aggressive' || mood === 'excited') {
      ctx.strokeStyle = '#181c1a';
      ctx.lineWidth = Math.max(1.5, 2.4 * s);
      ctx.beginPath();
      ctx.moveTo(-14 * s, -52 * s);
      ctx.lineTo(-5 * s, -49 * s);
      ctx.moveTo(14 * s, -52 * s);
      ctx.lineTo(5 * s, -49 * s);
      ctx.stroke();
    }

    ctx.fillStyle = 'rgba(245, 155, 176, 0.72)';
    ctx.beginPath();
    ctx.ellipse(-15 * s, -38 * s, 4.2 * s, 2.6 * s, 0, 0, Math.PI * 2);
    ctx.ellipse(15 * s, -38 * s, 4.2 * s, 2.6 * s, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#181c1a';
    ctx.beginPath();
    ctx.ellipse(0, -39 * s, 3.8 * s, 2.6 * s, 0, 0, Math.PI * 2);
    ctx.fill();

    if (mood === 'aggressive' || mood === 'excited' || mood === 'pounce') {
      ctx.fillStyle = '#e16e80';
      ctx.beginPath();
      ctx.ellipse(0, -33.5 * s, 3.8 * s, 3.4 * s, 0, 0, Math.PI);
      ctx.fill();
    }

    ctx.restore();
  }
}
