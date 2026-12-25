import { playBambooRunSound } from './sound';
import {
  readHighScore,
  writeHighScore,
  type BambooRunHudSnapshot,
  type CollectibleEntity,
  type CollectibleKind,
  type Firefly,
  type GamePhase,
  type Lane,
  type ObstacleEntity,
  type ObstacleKind,
  type Particle,
} from './types';

export interface BambooRunEngineCallbacks {
  onHudUpdate: (snapshot: BambooRunHudSnapshot) => void;
  getIsDark: () => boolean;
  getIsMuted: () => boolean;
}

interface FloatingText {
  x: number;
  y: number;
  vy: number;
  text: string;
  color: string;
  life: number;
  maxLife: number;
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
const MAX_SPEED = 1.02;
const SPEED_RAMP = 0.0095;
const JUMP_DURATION = 0.62;
const SLIDE_DURATION = 0.64;
const PLAYER_Z = 0.06;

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

/**
 * High-craft pseudo-3D Canvas 2D endless runner engine featuring:
 * - Aerial-perspective bamboo forest corridor with misty mountains, canopy arches & sunbeams
 * - Ancient mossy stone temple path with bamboo rails & rope lashing
 * - Articulated explorer runner (backpack, dynamic lean, flowing scarf, contact shadows)
 * - Volumetric bounding panda with paw pads, ear bounce, panting & playful pounce
 * - Floating score popups, drifting ambient leaves, dark-mode fireflies, and tension vignette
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

  // Game state
  private phase: GamePhase = 'READY';
  private score = 0;
  private highScore = readHighScore();
  private distance = 0;
  private shootsCollected = 0;
  private multiplier = 1;
  private multiplierTimer = 0;
  private hasShield = false;
  private isNewBest = false;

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
  private slideTimer = 0;
  private invulnTimer = 0;

  // Chasing Panda state (chaseLead: 0 = caught, 1 = far behind)
  private chaseLead = 0.65;
  private pandaLane = 0;
  private recoveryTimer = 0;
  private pounceProgress = 0;

  // Entities & atmosphere
  private obstacles: ObstacleEntity[] = [];
  private collectibles: CollectibleEntity[] = [];
  private particles: Particle[] = [];
  private floatingTexts: FloatingText[] = [];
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
  }

  public resize() {
    const rect = this.canvas.parentElement?.getBoundingClientRect();
    const w = Math.max(280, Math.round(rect?.width || 800));
    const h = Math.max(300, Math.round(rect?.height || 460));
    this.dpr = Math.min(2, window.devicePixelRatio || 1);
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
    this.multiplier = 1;
    this.multiplierTimer = 0;
    this.hasShield = false;
    this.isNewBest = false;
    this.speed = INITIAL_SPEED;
    this.spawnTimer = 0.72;
    this.collectibleTimer = 0.35;
    this.targetLane = 0;
    this.visualLane = 0;
    this.laneLean = 0;
    this.jumpTimer = 0;
    this.slideTimer = 0;
    this.invulnTimer = 0;
    this.chaseLead = 0.65;
    this.pandaLane = 0;
    this.recoveryTimer = 0;
    this.pounceProgress = 0;
    this.shakeTimer = 0;
    this.hitStopTimer = 0;
    this.obstacles = [];
    this.collectibles = [];
    this.particles = [];
    this.floatingTexts = [];
    this.emitHud(true);
  }

  public togglePause() {
    if (this.phase === 'PLAYING') {
      this.phase = 'PAUSED';
      this.emitHud(true);
    } else if (this.phase === 'PAUSED') {
      this.phase = 'PLAYING';
      this.lastTime = performance.now();
      this.emitHud(true);
    }
  }

  public moveLeft() {
    if (this.phase !== 'PLAYING') return;
    if (this.targetLane > -1) {
      this.targetLane = (this.targetLane - 1) as Lane;
      playBambooRunSound('lane', this.callbacks.getIsMuted());
      const p = this.project(this.visualLane, PLAYER_Z);
      this.spawnDust(p.x, p.y, 5);
    }
  }

  public moveRight() {
    if (this.phase !== 'PLAYING') return;
    if (this.targetLane < 1) {
      this.targetLane = (this.targetLane + 1) as Lane;
      playBambooRunSound('lane', this.callbacks.getIsMuted());
      const p = this.project(this.visualLane, PLAYER_Z);
      this.spawnDust(p.x, p.y, 5);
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
      this.spawnDust(p.x, p.y, 8);
    }
  }

  public slide() {
    if (this.phase !== 'PLAYING') return;
    if (this.slideTimer <= 0) {
      this.slideTimer = SLIDE_DURATION;
      this.jumpTimer = 0;
      playBambooRunSound('slide', this.callbacks.getIsMuted());
      const p = this.project(this.visualLane, PLAYER_Z);
      this.spawnDust(p.x, p.y, 7);
    }
  }

  private getHorizonY(): number {
    const bob =
      this.phase === 'PLAYING' && this.jumpTimer <= 0
        ? Math.sin(this.runTime * 15) * 1.8 * clamp(this.speed / MAX_SPEED, 0.4, 1)
        : 0;
    return this.height * 0.34 + bob;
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

  private spawnDust(x: number, y: number, count: number, color?: string) {
    const dark = this.callbacks.getIsDark();
    const dustColor = color ?? (dark ? 'rgba(184, 245, 196, 0.48)' : 'rgba(220, 200, 168, 0.72)');
    for (let i = 0; i < count; i++) {
      this.particles.push({
        x: x + (Math.random() - 0.5) * 22,
        y: y + (Math.random() - 0.5) * 8,
        vx: (Math.random() - 0.5) * 115,
        vy: -28 - Math.random() * 78,
        size: 3 + Math.random() * 5.5,
        life: 0,
        maxLife: 0.36 + Math.random() * 0.28,
        color: dustColor,
      });
    }
  }

  private spawnBurst(x: number, y: number, color: string, count = 14) {
    for (let i = 0; i < count; i++) {
      const ang = (Math.PI * 2 * i) / count + Math.random() * 0.25;
      const spd = 65 + Math.random() * 130;
      this.particles.push({
        x,
        y,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd - 45,
        size: 3 + Math.random() * 4.8,
        life: 0,
        maxLife: 0.45 + Math.random() * 0.28,
        color,
      });
    }
  }

  private spawnFloatingText(x: number, y: number, text: string, color: string) {
    this.floatingTexts.push({
      x,
      y,
      vy: -54,
      text,
      color,
      life: 0,
      maxLife: 0.85,
    });
  }

  private spawnObstacles() {
    const lanesPool = [...LANES];
    const primaryLane = lanesPool.splice(Math.floor(Math.random() * lanesPool.length), 1)[0];

    const pickKind = (): ObstacleKind => {
      const r = Math.random();
      if (r < 0.38) return 'log';
      if (r < 0.72) return 'gate';
      return 'boulder';
    };

    this.obstacles.push({
      id: this.nextId++,
      kind: pickKind(),
      lane: primaryLane,
      z: 1.04,
      hit: false,
    });

    if (this.speed > 0.56 && Math.random() < 0.36) {
      const secondaryLane = lanesPool[Math.floor(Math.random() * lanesPool.length)];
      this.obstacles.push({
        id: this.nextId++,
        kind: pickKind(),
        lane: secondaryLane,
        z: 1.04,
        hit: false,
      });
    }
  }

  private spawnCollectibles() {
    const lane = LANES[Math.floor(Math.random() * LANES.length)];
    const r = Math.random();
    if (r < 0.08 && !this.hasShield) {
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
    if (r < 0.22) {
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
    if (this.invulnTimer > 0) return;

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
        writeHighScore(this.highScore);
      }
      playBambooRunSound('caught', this.callbacks.getIsMuted());
    } else {
      playBambooRunSound('stumble', this.callbacks.getIsMuted());
    }
    this.emitHud(true);
  }

  private update(dt: number) {
    this.runTime += dt;

    // Hit-stop micro-freeze for tactile stumble impact
    if (this.hitStopTimer > 0) {
      this.hitStopTimer = Math.max(0, this.hitStopTimer - dt);
      return;
    }

    // Drift fireflies
    for (const f of this.fireflies) {
      f.phase += dt * f.speed;
      f.x -= dt * 0.014 * f.speed;
      if (f.x < -0.05) f.x = 1.05;
    }

    // Drift ambient falling bamboo leaves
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

    // Update particles
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const pt = this.particles[i];
      pt.life += dt;
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;
      pt.vy += 260 * dt;
      if (pt.life >= pt.maxLife) this.particles.splice(i, 1);
    }

    // Update floating score popups
    for (let i = this.floatingTexts.length - 1; i >= 0; i--) {
      const ft = this.floatingTexts[i];
      ft.life += dt;
      ft.y += ft.vy * dt;
      ft.vy *= 0.94;
      if (ft.life >= ft.maxLife) this.floatingTexts.splice(i, 1);
    }

    if (this.shakeTimer > 0) {
      this.shakeTimer = Math.max(0, this.shakeTimer - dt);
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

    this.speed = Math.min(MAX_SPEED, this.speed + SPEED_RAMP * dt);
    this.scrollOffset += dt * this.speed * 1.95;
    this.distance += dt * this.speed * 22;
    this.score += dt * this.speed * 14 * this.multiplier;

    if (this.multiplierTimer > 0) {
      this.multiplierTimer -= dt;
      if (this.multiplierTimer <= 0) {
        this.multiplier = Math.max(1, this.multiplier - 1);
        if (this.multiplier > 1) this.multiplierTimer = 6;
      }
    }

    this.recoveryTimer += dt;
    if (this.recoveryTimer > 4.2 && this.chaseLead < 0.74) {
      this.chaseLead = Math.min(0.74, this.chaseLead + dt * 0.065);
    }

    // Spring-smoothed lane motion + banking lean angle
    const laneDiff = this.targetLane - this.visualLane;
    this.visualLane += laneDiff * Math.min(1, dt * 15);
    this.laneLean += (clamp(laneDiff * 0.42, -0.26, 0.26) - this.laneLean) * Math.min(1, dt * 12);
    this.pandaLane += (this.visualLane - this.pandaLane) * Math.min(1, dt * 6.5);

    if (this.jumpTimer > 0) this.jumpTimer = Math.max(0, this.jumpTimer - dt);
    if (this.slideTimer > 0) this.slideTimer = Math.max(0, this.slideTimer - dt);
    if (this.invulnTimer > 0) this.invulnTimer = Math.max(0, this.invulnTimer - dt);

    // Spawners
    this.spawnTimer -= dt;
    if (this.spawnTimer <= 0) {
      this.spawnObstacles();
      this.spawnTimer = clamp(1.36 - (this.speed - INITIAL_SPEED) * 1.12, 0.7, 1.36);
    }

    this.collectibleTimer -= dt;
    if (this.collectibleTimer <= 0) {
      this.spawnCollectibles();
      this.collectibleTimer = 1.05 + Math.random() * 0.8;
    }

    const isJumping = this.jumpTimer > 0;
    const isSliding = this.slideTimer > 0;

    for (let i = this.obstacles.length - 1; i >= 0; i--) {
      const obs = this.obstacles[i];
      obs.z -= dt * this.speed;

      if (!obs.hit && Math.abs(obs.z - PLAYER_Z) < 0.065) {
        if (Math.abs(obs.lane - this.visualLane) < 0.48) {
          const clearedByJump = obs.kind === 'log' && isJumping;
          const clearedBySlide = obs.kind === 'gate' && isSliding;
          if (!clearedByJump && !clearedBySlide) {
            obs.hit = true;
            this.triggerHit();
          }
        }
      }

      if (obs.z < -0.26) this.obstacles.splice(i, 1);
    }

    for (let i = this.collectibles.length - 1; i >= 0; i--) {
      const col = this.collectibles[i];
      col.z -= dt * this.speed;

      if (!col.collected && Math.abs(col.z - PLAYER_Z) < 0.088) {
        if (Math.abs(col.lane - this.visualLane) < 0.56) {
          col.collected = true;
          this.handleCollect(col.kind, col.lane);
        }
      }

      if (col.collected || col.z < -0.22) this.collectibles.splice(i, 1);
    }

    if (!isJumping && Math.random() < dt * 11) {
      const p = this.project(this.visualLane, PLAYER_Z);
      this.spawnDust(p.x, p.y - 2, 1);
    }

    if (this.runTime - this.lastHudEmit > 0.075) {
      this.emitHud(false);
    }
  }

  private handleCollect(kind: CollectibleKind, lane: Lane) {
    const p = this.project(lane, PLAYER_Z);
    if (kind === 'shoot') {
      this.shootsCollected += 1;
      const pts = 10 * this.multiplier;
      this.score += pts;
      this.spawnBurst(p.x, p.y - 46, '#4ade80', 10);
      this.spawnFloatingText(p.x, p.y - 72, `+${pts}`, '#bbf7d0');
      playBambooRunSound('shoot', this.callbacks.getIsMuted());
    } else if (kind === 'scroll') {
      const pts = 50 * this.multiplier;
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
    }
    this.emitHud(true);
  }

  private emitHud(force: boolean) {
    if (!force && this.runTime - this.lastHudEmit < 0.07) return;
    this.lastHudEmit = this.runTime;
    this.callbacks.onHudUpdate({
      phase: this.phase,
      score: Math.floor(this.score),
      highScore: Math.max(this.highScore, Math.floor(this.score)),
      distanceMeters: Math.floor(this.distance),
      multiplier: this.multiplier,
      shootsCollected: this.shootsCollected,
      hasShield: this.hasShield,
      chaseLead: this.chaseLead,
      isNewBest: this.isNewBest,
    });
  }

  private render() {
    const ctx = this.ctx;
    const w = this.width;
    const h = this.height;
    const dark = this.callbacks.getIsDark();
    const horizonY = this.getHorizonY();

    ctx.save();
    if (this.shakeTimer > 0) {
      const amt = this.shakeIntensity * (this.shakeTimer / 0.34);
      ctx.translate((Math.random() - 0.5) * amt * 2, (Math.random() - 0.5) * amt * 2);
    }

    // 1. Atmospheric sky gradient
    const sky = ctx.createLinearGradient(0, 0, 0, horizonY + 80);
    if (dark) {
      sky.addColorStop(0, '#040d09');
      sky.addColorStop(0.5, '#0b2016');
      sky.addColorStop(1, '#193c28');
    } else {
      sky.addColorStop(0, '#86efac');
      sky.addColorStop(0.45, '#dcfce7');
      sky.addColorStop(1, '#fef9c3');
    }
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, w, h);

    // Horizon sun / moon glow
    const sunGrad = ctx.createRadialGradient(
      w * 0.5,
      horizonY - 14,
      10,
      w * 0.5,
      horizonY - 14,
      w * 0.45,
    );
    if (dark) {
      sunGrad.addColorStop(0, 'rgba(167, 243, 208, 0.32)');
      sunGrad.addColorStop(0.4, 'rgba(52, 211, 153, 0.1)');
      sunGrad.addColorStop(1, 'rgba(4, 13, 9, 0)');
    } else {
      sunGrad.addColorStop(0, 'rgba(255, 253, 235, 0.92)');
      sunGrad.addColorStop(0.4, 'rgba(254, 240, 138, 0.35)');
      sunGrad.addColorStop(1, 'rgba(187, 247, 208, 0)');
    }
    ctx.fillStyle = sunGrad;
    ctx.fillRect(0, 0, w, h * 0.72);

    // 2. Distant misty mountain silhouettes (aerial perspective)
    this.renderMistyHills(ctx, w, horizonY, dark);

    // 3. Far hazy bamboo forest backdrop
    this.renderFarBambooBackdrop(ctx, w, horizonY, dark);

    // 4. Forest floor gradient
    const floorGrad = ctx.createLinearGradient(0, horizonY, 0, h);
    if (dark) {
      floorGrad.addColorStop(0, '#102619');
      floorGrad.addColorStop(0.5, '#0b1a12');
      floorGrad.addColorStop(1, '#06100b');
    } else {
      floorGrad.addColorStop(0, '#4ade80');
      floorGrad.addColorStop(0.45, '#1e8a45');
      floorGrad.addColorStop(1, '#11522a');
    }
    ctx.fillStyle = floorGrad;
    ctx.fillRect(0, horizonY, w, h - horizonY);

    // 5. Ancient stone & dirt 3-lane temple path
    this.renderTrack(ctx, dark);

    // 6. Diagonal dappled sunbeams / moonlight shafts
    this.renderLightShafts(ctx, w, h, dark);

    // 7. Flanking bamboo corridor with culms, nodes, twigs & leaf fans
    this.renderBambooCorridor(ctx, dark);

    // 8. Obstacles & collectibles sorted far -> near
    const drawList: Array<{ z: number; draw: () => void }> = [];
    for (const col of this.collectibles) {
      if (!col.collected) {
        drawList.push({ z: col.z, draw: () => this.renderCollectible(ctx, col, dark) });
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

    // 10. Canopy foliage silhouette framing upper corners
    this.renderCanopyArch(ctx, w, h, dark);

    // 11. Particles & floating score popups
    for (const pt of this.particles) {
      const alpha = Math.max(0, 1 - pt.life / pt.maxLife);
      ctx.globalAlpha = alpha;
      ctx.fillStyle = pt.color;
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, pt.size * alpha, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    ctx.textAlign = 'center';
    for (const ft of this.floatingTexts) {
      const alpha = Math.max(0, 1 - ft.life / ft.maxLife);
      ctx.globalAlpha = alpha;
      ctx.font = '700 16px "Plus Jakarta Sans", system-ui, sans-serif';
      ctx.strokeStyle = 'rgba(0,0,0,0.55)';
      ctx.lineWidth = 3;
      ctx.strokeText(ft.text, ft.x, ft.y);
      ctx.fillStyle = ft.color;
      ctx.fillText(ft.text, ft.x, ft.y);
    }
    ctx.globalAlpha = 1;

    // 12. Drifting foreground bamboo leaves
    for (const lf of this.ambientLeaves) {
      ctx.save();
      ctx.translate(lf.x * w, lf.y * h);
      ctx.rotate(lf.rot);
      ctx.fillStyle = dark ? 'rgba(110, 204, 130, 0.55)' : 'rgba(22, 163, 74, 0.58)';
      ctx.beginPath();
      ctx.ellipse(0, 0, lf.size, lf.size * 0.34, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // 13. Dark mode luminous fireflies
    if (dark) {
      for (const f of this.fireflies) {
        const pulse = 0.22 + 0.78 * Math.pow(0.5 + 0.5 * Math.sin(f.phase), 2);
        const fx = f.x * w;
        const fy = f.y * h + Math.sin(f.phase * 1.4) * 6;
        const glow = ctx.createRadialGradient(fx, fy, 0, fx, fy, f.r * 3.8);
        glow.addColorStop(
          0,
          f.warm ? `rgba(253, 230, 138, ${pulse * 0.9})` : `rgba(184, 245, 196, ${pulse * 0.9})`,
        );
        glow.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = glow;
        ctx.beginPath();
        ctx.arc(fx, fy, f.r * 3.8, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // 14. Speed lines at high velocity
    if (this.phase === 'PLAYING' && this.speed > 0.66) {
      const intensity = clamp((this.speed - 0.66) / 0.36, 0, 1) * 0.24;
      ctx.strokeStyle = dark
        ? `rgba(184, 245, 196, ${intensity})`
        : `rgba(255, 255, 255, ${intensity})`;
      ctx.lineWidth = 2;
      for (let i = 0; i < 6; i++) {
        const side = i % 2 === 0 ? 0.06 + i * 0.03 : 0.94 - i * 0.03;
        const ly = (this.runTime * 460 + i * 110) % h;
        ctx.beginPath();
        ctx.moveTo(w * side, ly);
        ctx.lineTo(w * side, ly + 44);
        ctx.stroke();
      }
    }

    // 15. Subtle tension edge vignette when the panda is right behind you
    if (this.phase === 'PLAYING' && this.chaseLead < 0.4) {
      const pulse = 0.55 + 0.45 * Math.sin(this.runTime * 9);
      const strength = clamp((0.4 - this.chaseLead) / 0.4, 0, 1) * 0.34 * pulse;
      const vig = ctx.createRadialGradient(w * 0.5, h * 0.5, Math.min(w, h) * 0.32, w * 0.5, h * 0.5, Math.max(w, h) * 0.72);
      vig.addColorStop(0, 'rgba(0,0,0,0)');
      vig.addColorStop(1, `rgba(239, 68, 68, ${strength})`);
      ctx.fillStyle = vig;
      ctx.fillRect(0, 0, w, h);
    }

    ctx.restore();
  }

  private renderMistyHills(ctx: CanvasRenderingContext2D, w: number, horizonY: number, dark: boolean) {
    ctx.fillStyle = dark ? 'rgba(20, 56, 36, 0.72)' : 'rgba(134, 239, 172, 0.65)';
    ctx.beginPath();
    ctx.moveTo(0, horizonY + 12);
    ctx.quadraticCurveTo(w * 0.2, horizonY - 68, w * 0.42, horizonY - 14);
    ctx.quadraticCurveTo(w * 0.62, horizonY - 56, w * 0.82, horizonY - 22);
    ctx.quadraticCurveTo(w * 0.94, horizonY - 48, w, horizonY - 10);
    ctx.lineTo(w, horizonY + 12);
    ctx.closePath();
    ctx.fill();
  }

  private renderFarBambooBackdrop(
    ctx: CanvasRenderingContext2D,
    w: number,
    horizonY: number,
    dark: boolean,
  ) {
    const count = 16;
    for (let i = 0; i < count; i++) {
      const fx = ((i + 0.5) / count) * w;
      if (Math.abs(fx - w * 0.5) < w * 0.14) continue;
      const thick = 4 + (i % 3) * 2.5;
      const tilt = ((i % 5) - 2) * 0.025;
      ctx.save();
      ctx.translate(fx, horizonY + 6);
      ctx.rotate(tilt);
      ctx.fillStyle = dark ? 'rgba(30, 82, 48, 0.36)' : 'rgba(34, 152, 74, 0.24)';
      ctx.fillRect(-thick / 2, -horizonY - 20, thick, horizonY + 26);
      ctx.restore();
    }
  }

  private renderLightShafts(ctx: CanvasRenderingContext2D, w: number, h: number, dark: boolean) {
    ctx.save();
    for (let i = 0; i < 3; i++) {
      const drift = Math.sin(this.runTime * 0.4 + i * 2) * 24;
      const x = w * (0.28 + i * 0.22) + drift;
      const beam = ctx.createLinearGradient(x, 0, x - 90, h * 0.85);
      if (dark) {
        beam.addColorStop(0, 'rgba(134, 239, 172, 0.07)');
        beam.addColorStop(1, 'rgba(134, 239, 172, 0)');
      } else {
        beam.addColorStop(0, 'rgba(255, 253, 224, 0.28)');
        beam.addColorStop(1, 'rgba(255, 253, 224, 0)');
      }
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

  private renderTrack(ctx: CanvasRenderingContext2D, dark: boolean) {
    const horizonY = this.getHorizonY();
    const h = this.height;
    const farLeft = this.project(-1.58, 1.04);
    const farRight = this.project(1.58, 1.04);
    const nearLeft = this.project(-1.58, -0.08);
    const nearRight = this.project(1.58, -0.08);

    // Ancient earth & stone surface
    const pathGrad = ctx.createLinearGradient(0, horizonY, 0, h);
    if (dark) {
      pathGrad.addColorStop(0, '#142019');
      pathGrad.addColorStop(0.3, '#222d26');
      pathGrad.addColorStop(1, '#313d34');
    } else {
      pathGrad.addColorStop(0, '#e5d0ab');
      pathGrad.addColorStop(0.35, '#cbb082');
      pathGrad.addColorStop(1, '#9d7c50');
    }
    ctx.fillStyle = pathGrad;
    ctx.beginPath();
    ctx.moveTo(farLeft.x, farLeft.y);
    ctx.lineTo(farRight.x, farRight.y);
    ctx.lineTo(nearRight.x, nearRight.y);
    ctx.lineTo(nearLeft.x, nearLeft.y);
    ctx.closePath();
    ctx.fill();

    // Flagstone plank rows receding in perspective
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
        : `rgba(82, 52, 22, ${0.26 * fade})`;
      ctx.lineWidth = Math.max(1, l.scale * 2.4);
      ctx.beginPath();
      ctx.moveTo(l.x, l.y);
      ctx.lineTo(r.x, r.y);
      ctx.stroke();

      // Subtle mossy border tufts on alternating stones
      if (i % 2 === 0) {
        ctx.fillStyle = dark
          ? `rgba(52, 152, 82, ${0.38 * fade})`
          : `rgba(34, 158, 72, ${0.42 * fade})`;
        ctx.beginPath();
        ctx.ellipse(l.x + 8 * l.scale, l.y, 12 * l.scale, 3.5 * l.scale, 0, 0, Math.PI * 2);
        ctx.ellipse(r.x - 8 * r.scale, r.y, 12 * r.scale, 3.5 * r.scale, 0, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Subtle stone lane seams
    ctx.strokeStyle = dark ? 'rgba(134, 239, 172, 0.16)' : 'rgba(255, 248, 224, 0.42)';
    ctx.lineWidth = 2;
    for (const laneEdge of [-0.5, 0.5]) {
      const f = this.project(laneEdge, 1.04);
      const n = this.project(laneEdge, -0.08);
      ctx.beginPath();
      ctx.moveTo(f.x, f.y);
      ctx.lineTo(n.x, n.y);
      ctx.stroke();
    }

    // Bamboo side rails with rounded cylindrical sheen
    for (const side of [-1.58, 1.58]) {
      const f = this.project(side, 1.04);
      const n = this.project(side, -0.08);
      ctx.strokeStyle = dark ? '#1f6a37' : '#15803d';
      ctx.lineWidth = 7;
      ctx.beginPath();
      ctx.moveTo(f.x, f.y);
      ctx.lineTo(n.x, n.y);
      ctx.stroke();

      ctx.strokeStyle = dark ? 'rgba(167, 243, 208, 0.3)' : 'rgba(220, 252, 231, 0.45)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(f.x, f.y - 1);
      ctx.lineTo(n.x, n.y - 1);
      ctx.stroke();
    }

    // Aerial fog fade over distant horizon edge of track
    const fog = ctx.createLinearGradient(0, horizonY, 0, horizonY + 52);
    if (dark) {
      fog.addColorStop(0, 'rgba(16, 40, 26, 0.92)');
      fog.addColorStop(1, 'rgba(16, 40, 26, 0)');
    } else {
      fog.addColorStop(0, 'rgba(220, 252, 231, 0.9)');
      fog.addColorStop(1, 'rgba(220, 252, 231, 0)');
    }
    ctx.fillStyle = fog;
    ctx.fillRect(0, horizonY - 2, this.width, 54);
  }

  private renderBambooCorridor(ctx: CanvasRenderingContext2D, dark: boolean) {
    const count = 10;
    const baseOffset = this.scrollOffset % 1;
    for (let i = 0; i < count; i++) {
      const z = 1.04 - ((i + baseOffset) / count) * 1.1;
      if (z < -0.08 || z > 1.02) continue;
      const fogAlpha = clamp(1.15 - z * 0.92, 0.16, 1);

      for (const side of [-1, 1]) {
        const laneOffset = side * (1.88 + (i % 2) * 0.32);
        const p = this.project(laneOffset, z);
        const stalkW = Math.max(3, 20 * p.scale);
        const stalkH = Math.max(70, 380 * p.scale);
        const topY = p.y - stalkH;

        ctx.save();
        ctx.globalAlpha = fogAlpha;

        // Cylindrical shaded culm
        const culm = ctx.createLinearGradient(p.x - stalkW / 2, 0, p.x + stalkW / 2, 0);
        if (dark) {
          culm.addColorStop(0, '#103b1e');
          culm.addColorStop(0.35, '#2b8247');
          culm.addColorStop(0.7, '#1a5c30');
          culm.addColorStop(1, '#0b2915');
        } else {
          culm.addColorStop(0, '#14532d');
          culm.addColorStop(0.35, '#4ade80');
          culm.addColorStop(0.72, '#16a34a');
          culm.addColorStop(1, '#0f3d21');
        }
        ctx.fillStyle = culm;
        ctx.fillRect(p.x - stalkW / 2, topY, stalkW, stalkH + 10);

        // Realistic node rings with highlight lip
        for (let n = 1; n <= 4; n++) {
          const ny = p.y - stalkH * (n / 4.3);
          ctx.fillStyle = dark ? '#0a2614' : '#0b381b';
          ctx.fillRect(p.x - stalkW * 0.62, ny, stalkW * 1.24, Math.max(2, 4.5 * p.scale));
          ctx.fillStyle = dark ? 'rgba(184,245,196,0.32)' : 'rgba(220,252,231,0.55)';
          ctx.fillRect(p.x - stalkW * 0.56, ny + Math.max(2, 4.5 * p.scale), stalkW * 1.12, Math.max(1, 1.5 * p.scale));
        }

        // Multi-blade lanceolate leaf fan swaying in breeze
        const sway = Math.sin(this.runTime * 2.5 + i + side) * 6 * p.scale;
        const leafY = p.y - stalkH * 0.68;
        ctx.fillStyle = dark ? '#3da35d' : '#16a34a';
        for (const angle of [-0.55, -0.18, 0.22]) {
          ctx.save();
          ctx.translate(p.x - side * stalkW * 0.45, leafY);
          ctx.rotate(-side * (0.45 + angle) + sway * 0.01);
          ctx.beginPath();
          ctx.ellipse(-side * 18 * p.scale, 0, 22 * p.scale, 4.8 * p.scale, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }

        ctx.restore();
      }
    }
  }

  private renderCanopyArch(ctx: CanvasRenderingContext2D, w: number, _h: number, dark: boolean) {
    ctx.save();
    ctx.fillStyle = dark ? 'rgba(6, 20, 12, 0.68)' : 'rgba(16, 78, 38, 0.32)';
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

  private renderObstacle(ctx: CanvasRenderingContext2D, obs: ObstacleEntity, dark: boolean) {
    const p = this.project(obs.lane, obs.z);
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

      const grad = ctx.createLinearGradient(0, -h, 0, 0);
      grad.addColorStop(0, '#86efac');
      grad.addColorStop(0.35, '#22a650');
      grad.addColorStop(1, '#103c20');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.roundRect(-w / 2, -h, w, h, 9 * s);
      ctx.fill();

      // Cut hollow bamboo end caps
      ctx.fillStyle = '#fde68a';
      ctx.beginPath();
      ctx.ellipse(-w / 2 + 4 * s, -h / 2, 5 * s, h * 0.44, 0, 0, Math.PI * 2);
      ctx.ellipse(w / 2 - 4 * s, -h / 2, 5 * s, h * 0.44, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = '#052e16';
      ctx.lineWidth = Math.max(1, 2.2 * s);
      ctx.beginPath();
      ctx.moveTo(-w * 0.16, -h);
      ctx.lineTo(-w * 0.16, 0);
      ctx.moveTo(w * 0.18, -h);
      ctx.lineTo(w * 0.18, 0);
      ctx.stroke();
    } else if (obs.kind === 'gate') {
      const w = 92 * s;
      const postH = 88 * s;
      const barH = 26 * s;
      const barY = -postH + 4 * s;

      // Cast ground shadow
      ctx.fillStyle = 'rgba(0,0,0,0.24)';
      ctx.beginPath();
      ctx.ellipse(0, 2 * s, w * 0.56, 7 * s, 0, 0, Math.PI * 2);
      ctx.fill();

      // Double vertical bamboo poles
      ctx.fillStyle = dark ? '#166534' : '#15803d';
      ctx.fillRect(-w / 2, -postH, 10 * s, postH);
      ctx.fillRect(w / 2 - 10 * s, -postH, 10 * s, postH);

      // Warning overhead crossbar with rope lashing
      const barGrad = ctx.createLinearGradient(0, barY, 0, barY + barH);
      barGrad.addColorStop(0, '#fbbf24');
      barGrad.addColorStop(1, '#b45309');
      ctx.fillStyle = barGrad;
      ctx.beginPath();
      ctx.roundRect(-w / 2 - 5 * s, barY, w + 10 * s, barH, 6 * s);
      ctx.fill();

      // Lashing ropes
      ctx.fillStyle = '#78350f';
      ctx.fillRect(-w / 2 + 2 * s, barY - 2 * s, 6 * s, barH + 4 * s);
      ctx.fillRect(w / 2 - 8 * s, barY - 2 * s, 6 * s, barH + 4 * s);

      // Slide chevron cue
      ctx.strokeStyle = '#fffbeb';
      ctx.lineWidth = Math.max(1.5, 2.6 * s);
      ctx.beginPath();
      ctx.moveTo(-9 * s, barY + barH * 0.34);
      ctx.lineTo(0, barY + barH * 0.72);
      ctx.lineTo(9 * s, barY + barH * 0.34);
      ctx.stroke();
    } else {
      const r = 35 * s;
      ctx.fillStyle = 'rgba(0,0,0,0.34)';
      ctx.beginPath();
      ctx.ellipse(0, 3 * s, r * 1.12, 8 * s, 0, 0, Math.PI * 2);
      ctx.fill();

      const rockGrad = ctx.createRadialGradient(-r * 0.32, -r * 1.12, r * 0.2, 0, -r * 0.6, r * 1.45);
      rockGrad.addColorStop(0, dark ? '#64748b' : '#cbd5e1');
      rockGrad.addColorStop(0.6, dark ? '#334155' : '#64748b');
      rockGrad.addColorStop(1, dark ? '#0f172a' : '#334155');
      ctx.fillStyle = rockGrad;
      ctx.beginPath();
      ctx.moveTo(-r, 0);
      ctx.lineTo(-r * 0.86, -r * 1.06);
      ctx.lineTo(-r * 0.18, -r * 1.48);
      ctx.lineTo(r * 0.68, -r * 1.14);
      ctx.lineTo(r, 0);
      ctx.closePath();
      ctx.fill();

      // Cracks
      ctx.strokeStyle = 'rgba(15, 23, 42, 0.38)';
      ctx.lineWidth = Math.max(1, 1.8 * s);
      ctx.beginPath();
      ctx.moveTo(-r * 0.25, -r * 0.9);
      ctx.lineTo(r * 0.08, -r * 0.55);
      ctx.lineTo(-r * 0.12, -r * 0.2);
      ctx.stroke();

      // Layered moss cap
      ctx.fillStyle = '#22c55e';
      ctx.beginPath();
      ctx.ellipse(-r * 0.1, -r * 1.2, r * 0.56, r * 0.24, -0.1, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.restore();
  }

  private renderCollectible(ctx: CanvasRenderingContext2D, col: CollectibleEntity, _dark: boolean) {
    const p = this.project(col.lane, col.z);
    const s = p.scale;
    const bob = Math.sin(this.runTime * 5 + col.bobOffset) * 6 * s;

    ctx.save();
    ctx.translate(p.x, p.y - 34 * s + bob);

    if (col.kind === 'shoot') {
      const halo = ctx.createRadialGradient(0, 0, 2, 0, 0, 18 * s);
      halo.addColorStop(0, 'rgba(134, 239, 172, 0.6)');
      halo.addColorStop(1, 'rgba(74, 222, 128, 0)');
      ctx.fillStyle = halo;
      ctx.beginPath();
      ctx.arc(0, 0, 18 * s, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#22c55e';
      ctx.beginPath();
      ctx.ellipse(0, 2 * s, 7 * s, 13 * s, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#dcfce7';
      ctx.beginPath();
      ctx.ellipse(-2 * s, -2 * s, 2.8 * s, 6.5 * s, -0.15, 0, Math.PI * 2);
      ctx.fill();
    } else if (col.kind === 'scroll') {
      const halo = ctx.createRadialGradient(0, 0, 4, 0, 0, 24 * s);
      halo.addColorStop(0, 'rgba(253, 224, 71, 0.72)');
      halo.addColorStop(1, 'rgba(251, 191, 36, 0)');
      ctx.fillStyle = halo;
      ctx.beginPath();
      ctx.arc(0, 0, 24 * s, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#fef3c7';
      ctx.fillRect(-13 * s, -9 * s, 26 * s, 18 * s);
      ctx.fillStyle = '#d97706';
      ctx.fillRect(-16 * s, -11 * s, 5 * s, 22 * s);
      ctx.fillRect(11 * s, -11 * s, 5 * s, 22 * s);
    } else {
      const halo = ctx.createRadialGradient(0, 0, 4, 0, 0, 24 * s);
      halo.addColorStop(0, 'rgba(110, 231, 183, 0.7)');
      halo.addColorStop(1, 'rgba(16, 185, 129, 0)');
      ctx.fillStyle = halo;
      ctx.beginPath();
      ctx.arc(0, 0, 24 * s, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#10b981';
      ctx.beginPath();
      ctx.moveTo(0, -15 * s);
      ctx.lineTo(13 * s, -8 * s);
      ctx.lineTo(10 * s, 7 * s);
      ctx.lineTo(0, 15 * s);
      ctx.lineTo(-10 * s, 7 * s);
      ctx.lineTo(-13 * s, -8 * s);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = '#d1fae5';
      ctx.lineWidth = Math.max(1.5, 2 * s);
      ctx.stroke();
    }

    ctx.restore();
  }

  private renderRunner(ctx: CanvasRenderingContext2D) {
    const p = this.project(this.visualLane, PLAYER_Z);
    const s = p.scale * 0.96;
    const isJumping = this.jumpTimer > 0;
    const isSliding = this.slideTimer > 0;
    const jumpNorm = isJumping ? 1 - this.jumpTimer / JUMP_DURATION : 0;
    const jumpHeight = isJumping ? Math.sin(jumpNorm * Math.PI) * 90 * s : 0;
    const stride = this.phase === 'PLAYING' ? Math.sin(this.runTime * 15) : 0;

    if (this.invulnTimer > 0 && Math.floor(this.runTime * 16) % 2 === 0) {
      return;
    }

    ctx.save();
    ctx.translate(p.x, p.y);

    // Grounded elliptical contact shadow scaling with jump height
    const shadowScale = clamp(1 - jumpHeight / (150 * s), 0.45, 1);
    ctx.fillStyle = 'rgba(0, 0, 0, 0.34)';
    ctx.beginPath();
    ctx.ellipse(0, 2 * s, 24 * s * shadowScale, 7.5 * s * shadowScale, 0, 0, Math.PI * 2);
    ctx.fill();

    // Shield bubble
    if (this.hasShield) {
      ctx.strokeStyle = 'rgba(52, 211, 153, 0.9)';
      ctx.fillStyle = 'rgba(52, 211, 153, 0.14)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.ellipse(0, -48 * s - jumpHeight, 35 * s, (isSliding ? 27 : 54) * s, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }

    ctx.translate(0, -jumpHeight);
    ctx.rotate(this.laneLean);
    if (isSliding) {
      ctx.scale(1.14, 0.52);
    }

    // Articulated running legs + sneakers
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

      // Sneaker
      ctx.fillStyle = '#f8fafc';
      ctx.beginPath();
      ctx.ellipse(footX, footY + 2 * s, 6 * s, 3.6 * s, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    // Explorer jacket torso with subtle gradient shading
    const jacketGrad = ctx.createLinearGradient(-16 * s, -62 * s, 16 * s, -26 * s);
    jacketGrad.addColorStop(0, '#3b82f6');
    jacketGrad.addColorStop(1, '#1d4ed8');
    ctx.fillStyle = jacketGrad;
    ctx.beginPath();
    ctx.roundRect(-16 * s, -63 * s, 32 * s, 36 * s, 9 * s);
    ctx.fill();

    // Backpack (seen from behind in Temple Run perspective!)
    ctx.fillStyle = '#92400e';
    ctx.beginPath();
    ctx.roundRect(-12 * s, -59 * s, 24 * s, 24 * s, 5 * s);
    ctx.fill();
    ctx.fillStyle = '#b45309';
    ctx.fillRect(-10 * s, -55 * s, 20 * s, 6 * s);
    // Straps
    ctx.strokeStyle = '#451a03';
    ctx.lineWidth = 2.4 * s;
    ctx.beginPath();
    ctx.moveTo(-9 * s, -62 * s);
    ctx.lineTo(-10 * s, -36 * s);
    ctx.moveTo(9 * s, -62 * s);
    ctx.lineTo(10 * s, -36 * s);
    ctx.stroke();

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

    // Arms pumping
    ctx.strokeStyle = '#1d4ed8';
    ctx.lineWidth = 7 * s;
    ctx.beginPath();
    ctx.moveTo(-16 * s, -54 * s);
    ctx.lineTo(-23 * s, (-36 - stride * 11) * s);
    ctx.moveTo(16 * s, -54 * s);
    ctx.lineTo(23 * s, (-36 + stride * 11) * s);
    ctx.stroke();

    // Head & hair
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

    // Soft shadow under panda
    ctx.fillStyle = 'rgba(0, 0, 0, 0.34)';
    ctx.beginPath();
    ctx.ellipse(0, bound + 4 * s, 28 * s, 8 * s, 0, 0, Math.PI * 2);
    ctx.fill();

    // Bounding rounded ears
    ctx.fillStyle = '#181c1a';
    ctx.beginPath();
    ctx.arc(-20 * s, -56 * s + earBob, 10.2 * s, 0, Math.PI * 2);
    ctx.arc(20 * s, -56 * s - earBob, 10.2 * s, 0, Math.PI * 2);
    ctx.fill();

    // Volumetric fluffy body
    const bodyGrad = ctx.createRadialGradient(-6 * s, -30 * s, 4 * s, 0, -24 * s, 30 * s);
    bodyGrad.addColorStop(0, '#ffffff');
    bodyGrad.addColorStop(0.72, '#f1f5f0');
    bodyGrad.addColorStop(1, '#cbd5cf');
    ctx.fillStyle = bodyGrad;
    ctx.beginPath();
    ctx.ellipse(0, -24 * s, 27 * s, 24 * s, 0, 0, Math.PI * 2);
    ctx.fill();

    // Reaching front paws with soft paw pads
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

    // Volumetric head
    const headGrad = ctx.createRadialGradient(-5 * s, -50 * s, 3 * s, 0, -44 * s, 24 * s);
    headGrad.addColorStop(0, '#ffffff');
    headGrad.addColorStop(0.75, '#f2f0ea');
    headGrad.addColorStop(1, '#cfc9be');
    ctx.fillStyle = headGrad;
    ctx.beginPath();
    ctx.arc(0, -44 * s, 22.5 * s, 0, Math.PI * 2);
    ctx.fill();

    // Eye patches
    ctx.fillStyle = '#181c1a';
    ctx.beginPath();
    ctx.ellipse(-9 * s, -44 * s, 6.4 * s, 7.8 * s, 0.25, 0, Math.PI * 2);
    ctx.ellipse(9 * s, -44 * s, 6.4 * s, 7.8 * s, -0.25, 0, Math.PI * 2);
    ctx.fill();

    // Expressive glossy eyes with dual catchlights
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

    // Rosy cheeks
    ctx.fillStyle = 'rgba(245, 155, 176, 0.72)';
    ctx.beginPath();
    ctx.ellipse(-15 * s, -38 * s, 4.2 * s, 2.6 * s, 0, 0, Math.PI * 2);
    ctx.ellipse(15 * s, -38 * s, 4.2 * s, 2.6 * s, 0, 0, Math.PI * 2);
    ctx.fill();

    // Wet shiny nose
    ctx.fillStyle = '#181c1a';
    ctx.beginPath();
    ctx.ellipse(0, -39 * s, 3.8 * s, 2.6 * s, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.55)';
    ctx.beginPath();
    ctx.ellipse(-1 * s, -39.9 * s, 1.3 * s, 0.7 * s, 0, 0, Math.PI * 2);
    ctx.fill();

    // Playful panting mouth when closing in
    if (this.chaseLead < 0.5 || this.phase === 'GAME_OVER') {
      ctx.fillStyle = '#e16e80';
      ctx.beginPath();
      ctx.ellipse(0, -33.5 * s, 3.6 * s, 3.2 * s, 0, 0, Math.PI);
      ctx.fill();
    }

    ctx.restore();
  }
}
