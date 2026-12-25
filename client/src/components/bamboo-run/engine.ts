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

const LANES: Lane[] = [-1, 0, 1];
const INITIAL_SPEED = 0.42; // depth units per second
const MAX_SPEED = 0.98;
const SPEED_RAMP = 0.009;
const JUMP_DURATION = 0.62;
const SLIDE_DURATION = 0.62;
const PLAYER_Z = 0.06;

function clamp(v: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, v));
}

function createFireflies(count: number): Firefly[] {
  return Array.from({ length: count }, (_, idx) => ({
    x: Math.random(),
    y: 0.08 + Math.random() * 0.65,
    r: 1.5 + Math.random() * 2.2,
    phase: Math.random() * Math.PI * 2,
    speed: 0.6 + Math.random() * 0.8,
    warm: idx % 3 === 0,
  }));
}

/**
 * Self-contained 60fps pseudo-3D Canvas 2D endless runner engine
 * where Roadcode's adorable panda chases a runner through a bamboo jungle.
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
  private collectibleTimer = 0.5;
  private nextId = 1;
  private shakeTimer = 0;
  private shakeIntensity = 0;

  // Player state
  private targetLane: Lane = 0;
  private visualLane = 0;
  private jumpTimer = 0;
  private slideTimer = 0;
  private invulnTimer = 0;

  // Chasing Panda state (chaseLead: 0 = caught, 1 = far behind)
  private chaseLead = 0.65;
  private pandaLane = 0;
  private recoveryTimer = 0;
  private pounceProgress = 0;

  // Entities
  private obstacles: ObstacleEntity[] = [];
  private collectibles: CollectibleEntity[] = [];
  private particles: Particle[] = [];
  private fireflies: Firefly[] = createFireflies(18);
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
    this.spawnTimer = 0.75;
    this.collectibleTimer = 0.35;
    this.targetLane = 0;
    this.visualLane = 0;
    this.jumpTimer = 0;
    this.slideTimer = 0;
    this.invulnTimer = 0;
    this.chaseLead = 0.65;
    this.pandaLane = 0;
    this.recoveryTimer = 0;
    this.pounceProgress = 0;
    this.shakeTimer = 0;
    this.obstacles = [];
    this.collectibles = [];
    this.particles = [];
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
      this.spawnDust(this.project(this.visualLane, PLAYER_Z).x, this.getGroundY(), 4);
    }
  }

  public moveRight() {
    if (this.phase !== 'PLAYING') return;
    if (this.targetLane < 1) {
      this.targetLane = (this.targetLane + 1) as Lane;
      playBambooRunSound('lane', this.callbacks.getIsMuted());
      this.spawnDust(this.project(this.visualLane, PLAYER_Z).x, this.getGroundY(), 4);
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
    return this.height * 0.34;
  }

  private getGroundY(): number {
    return this.height * 0.82;
  }

  private project(laneOffset: number, z: number): { x: number; y: number; scale: number } {
    const horizonY = this.getHorizonY();
    const groundY = this.height * 0.96;
    // Perspective easing curve so objects accelerate toward the viewer naturally
    const depth = clamp(z, -0.25, 1.05);
    const p = 1 / (1 + depth * 3.1);
    const scale = clamp(p * 1.16, 0.14, 1.38);
    const centerX = this.width * 0.5;
    const roadHalfWidth = Math.min(this.width * 0.44, 340);
    const laneSpacing = roadHalfWidth * 0.68;
    const x = centerX + laneOffset * laneSpacing * p * 1.25;
    const y = horizonY + (groundY - horizonY) * p;
    return { x, y, scale };
  }

  private spawnDust(x: number, y: number, count: number, color?: string) {
    const dark = this.callbacks.getIsDark();
    const dustColor = color ?? (dark ? 'rgba(184, 245, 196, 0.55)' : 'rgba(220, 245, 224, 0.8)');
    for (let i = 0; i < count; i++) {
      this.particles.push({
        x: x + (Math.random() - 0.5) * 20,
        y: y + (Math.random() - 0.5) * 8,
        vx: (Math.random() - 0.5) * 110,
        vy: -30 - Math.random() * 80,
        size: 3 + Math.random() * 5,
        life: 0,
        maxLife: 0.35 + Math.random() * 0.3,
        color: dustColor,
      });
    }
  }

  private spawnBurst(x: number, y: number, color: string) {
    for (let i = 0; i < 12; i++) {
      const ang = (Math.PI * 2 * i) / 12 + Math.random() * 0.3;
      const spd = 60 + Math.random() * 120;
      this.particles.push({
        x,
        y,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd - 40,
        size: 3 + Math.random() * 4.5,
        life: 0,
        maxLife: 0.45 + Math.random() * 0.25,
        color,
      });
    }
  }

  private spawnObstacles() {
    // Fair spacing: block 1 lane most of the time, occasionally 2 lanes at higher speed
    const lanesPool = [...LANES];
    const primaryIdx = Math.floor(Math.random() * lanesPool.length);
    const primaryLane = lanesPool.splice(primaryIdx, 1)[0];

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
      z: 1.0,
      hit: false,
    });

    if (this.speed > 0.56 && Math.random() < 0.34) {
      const secondaryLane = lanesPool[Math.floor(Math.random() * lanesPool.length)];
      this.obstacles.push({
        id: this.nextId++,
        kind: pickKind(),
        lane: secondaryLane,
        z: 1.0,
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
        z: 1.0,
        bobOffset: Math.random() * Math.PI * 2,
        collected: false,
      });
      return;
    }
    if (r < 0.2) {
      this.collectibles.push({
        id: this.nextId++,
        kind: 'scroll',
        lane,
        z: 1.0,
        bobOffset: Math.random() * Math.PI * 2,
        collected: false,
      });
      return;
    }
    // Line of 3 bamboo shoots
    for (let i = 0; i < 3; i++) {
      this.collectibles.push({
        id: this.nextId++,
        kind: 'shoot',
        lane,
        z: 1.0 + i * 0.085,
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
      this.invulnTimer = 0.8;
      this.shakeTimer = 0.22;
      this.shakeIntensity = 6;
      this.spawnBurst(p.x, p.y - 45, '#4ade80');
      playBambooRunSound('shield', this.callbacks.getIsMuted());
      this.emitHud(true);
      return;
    }

    this.invulnTimer = 0.9;
    this.shakeTimer = 0.32;
    this.shakeIntensity = 10;
    this.chaseLead -= 0.48;
    this.recoveryTimer = 0;
    this.multiplier = 1;
    this.multiplierTimer = 0;
    this.spawnBurst(p.x, p.y - 38, '#f87171');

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

    // Drift fireflies gently in every phase
    for (const f of this.fireflies) {
      f.phase += dt * f.speed;
      f.x -= dt * 0.014 * f.speed;
      if (f.x < -0.05) f.x = 1.05;
    }

    // Update particles
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const pt = this.particles[i];
      pt.life += dt;
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;
      pt.vy += 260 * dt;
      if (pt.life >= pt.maxLife) {
        this.particles.splice(i, 1);
      }
    }

    if (this.shakeTimer > 0) {
      this.shakeTimer = Math.max(0, this.shakeTimer - dt);
    }

    if (this.phase === 'READY') {
      this.scrollOffset += dt * 0.24;
      return;
    }

    if (this.phase === 'GAME_OVER') {
      this.pounceProgress = Math.min(1, this.pounceProgress + dt * 2.4);
      return;
    }

    if (this.phase === 'PAUSED') return;

    // Accelerate smoothly over time
    this.speed = Math.min(MAX_SPEED, this.speed + SPEED_RAMP * dt);
    this.scrollOffset += dt * this.speed * 1.9;
    this.distance += dt * this.speed * 22;
    this.score += dt * this.speed * 14 * this.multiplier;

    if (this.multiplierTimer > 0) {
      this.multiplierTimer -= dt;
      if (this.multiplierTimer <= 0) {
        this.multiplier = Math.max(1, this.multiplier - 1);
        if (this.multiplier > 1) this.multiplierTimer = 6;
      }
    }

    // Slowly regain a safe lead if running cleanly
    this.recoveryTimer += dt;
    if (this.recoveryTimer > 4.5 && this.chaseLead < 0.72) {
      this.chaseLead = Math.min(0.72, this.chaseLead + dt * 0.06);
    }

    // Smooth lane transitions
    this.visualLane += (this.targetLane - this.visualLane) * Math.min(1, dt * 15);
    this.pandaLane += (this.visualLane - this.pandaLane) * Math.min(1, dt * 6.5);

    if (this.jumpTimer > 0) this.jumpTimer = Math.max(0, this.jumpTimer - dt);
    if (this.slideTimer > 0) this.slideTimer = Math.max(0, this.slideTimer - dt);
    if (this.invulnTimer > 0) this.invulnTimer = Math.max(0, this.invulnTimer - dt);

    // Spawners
    this.spawnTimer -= dt;
    if (this.spawnTimer <= 0) {
      this.spawnObstacles();
      this.spawnTimer = clamp(1.38 - (this.speed - INITIAL_SPEED) * 1.15, 0.72, 1.38);
    }

    this.collectibleTimer -= dt;
    if (this.collectibleTimer <= 0) {
      this.spawnCollectibles();
      this.collectibleTimer = 1.1 + Math.random() * 0.85;
    }

    const isJumping = this.jumpTimer > 0;
    const isSliding = this.slideTimer > 0;

    // Move obstacles & check collisions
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

      if (obs.z < -0.25) {
        this.obstacles.splice(i, 1);
      }
    }

    // Move collectibles & check pickups
    for (let i = this.collectibles.length - 1; i >= 0; i--) {
      const col = this.collectibles[i];
      col.z -= dt * this.speed;

      if (!col.collected && Math.abs(col.z - PLAYER_Z) < 0.085) {
        if (Math.abs(col.lane - this.visualLane) < 0.56) {
          col.collected = true;
          this.handleCollect(col.kind, col.lane);
        }
      }

      if (col.collected || col.z < -0.22) {
        this.collectibles.splice(i, 1);
      }
    }

    // Ambient footstep dust
    if (!isJumping && Math.random() < dt * 10) {
      const p = this.project(this.visualLane, PLAYER_Z);
      this.spawnDust(p.x, p.y - 2, 1);
    }

    if (this.runTime - this.lastHudEmit > 0.08) {
      this.emitHud(false);
    }
  }

  private handleCollect(kind: CollectibleKind, lane: Lane) {
    const p = this.project(lane, PLAYER_Z);
    if (kind === 'shoot') {
      this.shootsCollected += 1;
      this.score += 10 * this.multiplier;
      this.spawnBurst(p.x, p.y - 46, '#4ade80');
      playBambooRunSound('shoot', this.callbacks.getIsMuted());
    } else if (kind === 'scroll') {
      this.score += 50 * this.multiplier;
      this.multiplier = Math.min(5, this.multiplier + 1);
      this.multiplierTimer = 8;
      this.spawnBurst(p.x, p.y - 50, '#fbbf24');
      playBambooRunSound('scroll', this.callbacks.getIsMuted());
    } else if (kind === 'shield') {
      this.hasShield = true;
      this.spawnBurst(p.x, p.y - 48, '#34d399');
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

    ctx.save();
    if (this.shakeTimer > 0) {
      const amt = this.shakeIntensity * (this.shakeTimer / 0.32);
      ctx.translate((Math.random() - 0.5) * amt * 2, (Math.random() - 0.5) * amt * 2);
    }

    // 1. Sky / forest mist backdrop
    const sky = ctx.createLinearGradient(0, 0, 0, h * 0.65);
    if (dark) {
      sky.addColorStop(0, '#07140e');
      sky.addColorStop(0.55, '#0e281b');
      sky.addColorStop(1, '#1a3f2a');
    } else {
      sky.addColorStop(0, '#bbf7d0');
      sky.addColorStop(0.45, '#dcfce7');
      sky.addColorStop(1, '#86efac');
    }
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, w, h);

    // Subtle sunlit shafts (light mode) or soft moon glow (dark mode)
    const horizonY = this.getHorizonY();
    const glow = ctx.createRadialGradient(w * 0.5, horizonY - 12, 8, w * 0.5, horizonY - 12, w * 0.42);
    if (dark) {
      glow.addColorStop(0, 'rgba(134, 239, 172, 0.24)');
      glow.addColorStop(1, 'rgba(7, 20, 14, 0)');
    } else {
      glow.addColorStop(0, 'rgba(255, 251, 235, 0.85)');
      glow.addColorStop(1, 'rgba(187, 247, 208, 0)');
    }
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, w, h * 0.72);

    // 2. Ground & bamboo jungle floor
    const floorGrad = ctx.createLinearGradient(0, horizonY, 0, h);
    if (dark) {
      floorGrad.addColorStop(0, '#102418');
      floorGrad.addColorStop(1, '#09140e');
    } else {
      floorGrad.addColorStop(0, '#4ade80');
      floorGrad.addColorStop(1, '#166534');
    }
    ctx.fillStyle = floorGrad;
    ctx.fillRect(0, horizonY, w, h - horizonY);

    // 3. Perspective 3-lane path
    this.renderTrack(ctx, dark);

    // 4. Flanking bamboo stalks rushing past in perspective
    this.renderBambooCorridor(ctx, dark);

    // 5. Collectibles & obstacles sorted far -> near
    const drawList: Array<{ z: number; draw: () => void }> = [];

    for (const col of this.collectibles) {
      if (col.collected) continue;
      drawList.push({
        z: col.z,
        draw: () => this.renderCollectible(ctx, col, dark),
      });
    }

    for (const obs of this.obstacles) {
      drawList.push({
        z: obs.z,
        draw: () => this.renderObstacle(ctx, obs, dark),
      });
    }

    drawList.sort((a, b) => b.z - a.z);
    for (const item of drawList) {
      item.draw();
    }

    // 6. Runner (man) + chasing Panda
    this.renderRunner(ctx);
    this.renderChasingPanda(ctx);

    // 7. Particles
    for (const pt of this.particles) {
      const alpha = Math.max(0, 1 - pt.life / pt.maxLife);
      ctx.globalAlpha = alpha;
      ctx.fillStyle = pt.color;
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, pt.size * alpha, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    // 8. Dark mode fireflies
    if (dark) {
      for (const f of this.fireflies) {
        const pulse = 0.25 + 0.75 * Math.pow(0.5 + 0.5 * Math.sin(f.phase), 2);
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

    // 9. Subtle speed lines at high velocity
    if (this.phase === 'PLAYING' && this.speed > 0.65) {
      const intensity = clamp((this.speed - 0.65) / 0.35, 0, 1) * 0.25;
      ctx.strokeStyle = dark
        ? `rgba(184, 245, 196, ${intensity})`
        : `rgba(255, 255, 255, ${intensity})`;
      ctx.lineWidth = 2;
      for (let i = 0; i < 6; i++) {
        const side = i % 2 === 0 ? 0.08 + (i * 0.03) : 0.92 - (i * 0.03);
        const ly = ((this.runTime * 420 + i * 110) % h);
        ctx.beginPath();
        ctx.moveTo(w * side, ly);
        ctx.lineTo(w * side, ly + 42);
        ctx.stroke();
      }
    }

    ctx.restore();
  }

  private renderTrack(ctx: CanvasRenderingContext2D, dark: boolean) {
    const horizonY = this.getHorizonY();
    const h = this.height;
    const farLeft = this.project(-1.55, 1.0);
    const farRight = this.project(1.55, 1.0);
    const nearLeft = this.project(-1.55, -0.05);
    const nearRight = this.project(1.55, -0.05);

    // Path surface
    const pathGrad = ctx.createLinearGradient(0, horizonY, 0, h);
    if (dark) {
      pathGrad.addColorStop(0, '#1f2922');
      pathGrad.addColorStop(1, '#2f3d33');
    } else {
      pathGrad.addColorStop(0, '#d6b88d');
      pathGrad.addColorStop(1, '#b89262');
    }
    ctx.fillStyle = pathGrad;
    ctx.beginPath();
    ctx.moveTo(farLeft.x, farLeft.y);
    ctx.lineTo(farRight.x, farRight.y);
    ctx.lineTo(nearRight.x, nearRight.y);
    ctx.lineTo(nearLeft.x, nearLeft.y);
    ctx.closePath();
    ctx.fill();

    // Wooden / bamboo plank stripes scrolling toward player
    const numStripes = 12;
    const baseOffset = this.scrollOffset % 1;
    ctx.strokeStyle = dark ? 'rgba(134, 239, 172, 0.14)' : 'rgba(92, 58, 28, 0.22)';
    for (let i = 0; i < numStripes; i++) {
      const z = 1.0 - ((i + baseOffset) / numStripes) * 1.08;
      if (z < -0.05 || z > 1.0) continue;
      const l = this.project(-1.52, z);
      const r = this.project(1.52, z);
      ctx.lineWidth = Math.max(1, l.scale * 2.2);
      ctx.beginPath();
      ctx.moveTo(l.x, l.y);
      ctx.lineTo(r.x, r.y);
      ctx.stroke();
    }

    // Lane dividers
    ctx.strokeStyle = dark ? 'rgba(134, 239, 172, 0.2)' : 'rgba(255, 248, 220, 0.45)';
    ctx.lineWidth = 2;
    for (const laneEdge of [-0.5, 0.5]) {
      const f = this.project(laneEdge, 1.0);
      const n = this.project(laneEdge, -0.05);
      ctx.beginPath();
      ctx.moveTo(f.x, f.y);
      ctx.lineTo(n.x, n.y);
      ctx.stroke();
    }

    // Raised bamboo edge rails
    ctx.strokeStyle = dark ? '#2d7a47' : '#15803d';
    ctx.lineWidth = 5;
    for (const side of [-1.55, 1.55]) {
      const f = this.project(side, 1.0);
      const n = this.project(side, -0.05);
      ctx.beginPath();
      ctx.moveTo(f.x, f.y);
      ctx.lineTo(n.x, n.y);
      ctx.stroke();
    }
  }

  private renderBambooCorridor(ctx: CanvasRenderingContext2D, dark: boolean) {
    const count = 9;
    const baseOffset = this.scrollOffset % 1;
    for (let i = 0; i < count; i++) {
      const z = 1.0 - ((i + baseOffset) / count) * 1.06;
      if (z < -0.08 || z > 1.0) continue;
      for (const side of [-1, 1]) {
        const laneOffset = side * (1.88 + (i % 2) * 0.26);
        const p = this.project(laneOffset, z);
        const stalkW = Math.max(3, 18 * p.scale);
        const stalkH = Math.max(60, 340 * p.scale);
        const topY = p.y - stalkH;

        ctx.fillStyle = dark ? '#1f6a37' : '#22a650';
        ctx.fillRect(p.x - stalkW / 2, topY, stalkW, stalkH + 8);

        // Specular highlight strip
        ctx.fillStyle = dark ? 'rgba(184, 245, 196, 0.24)' : 'rgba(220, 252, 231, 0.5)';
        ctx.fillRect(p.x - stalkW * 0.28, topY, stalkW * 0.24, stalkH + 8);

        // Bamboo nodes
        ctx.fillStyle = dark ? '#144724' : '#14532d';
        for (let n = 1; n <= 3; n++) {
          const ny = p.y - stalkH * (n / 3.4);
          ctx.fillRect(p.x - stalkW * 0.6, ny, stalkW * 1.2, Math.max(2, 4 * p.scale));
        }

        // Swaying leaf tuft
        const sway = Math.sin(this.runTime * 2.4 + i + side) * 6 * p.scale;
        const leafY = p.y - stalkH * 0.72;
        ctx.fillStyle = dark ? '#3fa35b' : '#16a34a';
        ctx.beginPath();
        ctx.ellipse(p.x - side * 20 * p.scale + sway, leafY, 22 * p.scale, 6 * p.scale, -side * 0.35, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  private renderObstacle(ctx: CanvasRenderingContext2D, obs: ObstacleEntity, dark: boolean) {
    const p = this.project(obs.lane, obs.z);
    const s = p.scale;

    ctx.save();
    ctx.translate(p.x, p.y);

    if (obs.kind === 'log') {
      // Fallen ribbed bamboo log — jump over!
      const w = 78 * s;
      const h = 24 * s;
      ctx.fillStyle = 'rgba(0,0,0,0.28)';
      ctx.beginPath();
      ctx.ellipse(0, 2 * s, w * 0.52, 7 * s, 0, 0, Math.PI * 2);
      ctx.fill();

      const grad = ctx.createLinearGradient(0, -h, 0, 0);
      grad.addColorStop(0, '#86efac');
      grad.addColorStop(0.45, '#16a34a');
      grad.addColorStop(1, '#14532d');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.roundRect(-w / 2, -h, w, h, 8 * s);
      ctx.fill();

      ctx.strokeStyle = '#052e16';
      ctx.lineWidth = Math.max(1, 2 * s);
      ctx.beginPath();
      ctx.moveTo(-w * 0.16, -h);
      ctx.lineTo(-w * 0.16, 0);
      ctx.moveTo(w * 0.18, -h);
      ctx.lineTo(w * 0.18, 0);
      ctx.stroke();
    } else if (obs.kind === 'gate') {
      // Overhead bamboo barrier — slide under!
      const w = 88 * s;
      const postH = 82 * s;
      const barH = 26 * s;
      const barY = -postH + 4 * s;

      // Side bamboo poles
      ctx.fillStyle = dark ? '#166534' : '#15803d';
      ctx.fillRect(-w / 2, -postH, 10 * s, postH);
      ctx.fillRect(w / 2 - 10 * s, -postH, 10 * s, postH);

      // High-visibility warning crossbar
      const barGrad = ctx.createLinearGradient(0, barY, 0, barY + barH);
      barGrad.addColorStop(0, '#f59e0b');
      barGrad.addColorStop(1, '#b45309');
      ctx.fillStyle = barGrad;
      ctx.beginPath();
      ctx.roundRect(-w / 2 - 4 * s, barY, w + 8 * s, barH, 6 * s);
      ctx.fill();

      // Arrow chevron cue hinting slide under
      ctx.strokeStyle = '#fffbeb';
      ctx.lineWidth = Math.max(1.5, 2.5 * s);
      ctx.beginPath();
      ctx.moveTo(-9 * s, barY + barH * 0.35);
      ctx.lineTo(0, barY + barH * 0.72);
      ctx.lineTo(9 * s, barY + barH * 0.35);
      ctx.stroke();
    } else {
      // Mossy boulder — dodge left/right!
      const r = 34 * s;
      ctx.fillStyle = 'rgba(0,0,0,0.3)';
      ctx.beginPath();
      ctx.ellipse(0, 3 * s, r * 1.1, 8 * s, 0, 0, Math.PI * 2);
      ctx.fill();

      const rockGrad = ctx.createRadialGradient(-r * 0.3, -r * 1.1, r * 0.2, 0, -r * 0.6, r * 1.4);
      rockGrad.addColorStop(0, dark ? '#64748b' : '#94a3b8');
      rockGrad.addColorStop(1, dark ? '#1e293b' : '#334155');
      ctx.fillStyle = rockGrad;
      ctx.beginPath();
      ctx.moveTo(-r, 0);
      ctx.lineTo(-r * 0.85, -r * 1.05);
      ctx.lineTo(-r * 0.2, -r * 1.45);
      ctx.lineTo(r * 0.65, -r * 1.15);
      ctx.lineTo(r, 0);
      ctx.closePath();
      ctx.fill();

      // Moss cap
      ctx.fillStyle = '#22c55e';
      ctx.beginPath();
      ctx.ellipse(-r * 0.1, -r * 1.18, r * 0.56, r * 0.22, -0.1, 0, Math.PI * 2);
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
      // Glowing green bamboo shoot
      ctx.fillStyle = 'rgba(74, 222, 128, 0.28)';
      ctx.beginPath();
      ctx.arc(0, 0, 17 * s, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#22c55e';
      ctx.beginPath();
      ctx.ellipse(0, 2 * s, 7 * s, 13 * s, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#bbf7d0';
      ctx.beginPath();
      ctx.ellipse(-2 * s, -2 * s, 3 * s, 7 * s, -0.15, 0, Math.PI * 2);
      ctx.fill();
    } else if (col.kind === 'scroll') {
      // Golden bonus scroll
      ctx.fillStyle = 'rgba(251, 191, 36, 0.34)';
      ctx.beginPath();
      ctx.arc(0, 0, 22 * s, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#fde68a';
      ctx.fillRect(-13 * s, -9 * s, 26 * s, 18 * s);
      ctx.fillStyle = '#d97706';
      ctx.fillRect(-16 * s, -11 * s, 5 * s, 22 * s);
      ctx.fillRect(11 * s, -11 * s, 5 * s, 22 * s);
    } else {
      // Emerald leaf shield power-up
      ctx.fillStyle = 'rgba(52, 211, 153, 0.32)';
      ctx.beginPath();
      ctx.arc(0, 0, 22 * s, 0, Math.PI * 2);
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
    const s = p.scale * 0.94;
    const isJumping = this.jumpTimer > 0;
    const isSliding = this.slideTimer > 0;
    const jumpNorm = isJumping ? 1 - this.jumpTimer / JUMP_DURATION : 0;
    const jumpHeight = isJumping ? Math.sin(jumpNorm * Math.PI) * 86 * s : 0;
    const stride = this.phase === 'PLAYING' ? Math.sin(this.runTime * 15) : 0;

    // Blink briefly when invulnerable after stumble
    if (this.invulnTimer > 0 && Math.floor(this.runTime * 16) % 2 === 0) {
      return;
    }

    ctx.save();
    ctx.translate(p.x, p.y);

    // Contact shadow
    ctx.fillStyle = 'rgba(0, 0, 0, 0.3)';
    ctx.beginPath();
    ctx.ellipse(0, 2 * s, (isJumping ? 18 : 24) * s, 7 * s, 0, 0, Math.PI * 2);
    ctx.fill();

    // Shield aura
    if (this.hasShield) {
      ctx.strokeStyle = 'rgba(52, 211, 153, 0.85)';
      ctx.fillStyle = 'rgba(52, 211, 153, 0.14)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.ellipse(0, -48 * s - jumpHeight, 34 * s, (isSliding ? 26 : 52) * s, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }

    ctx.translate(0, -jumpHeight);
    if (isSliding) {
      ctx.scale(1.12, 0.54);
    }

    // Legs
    ctx.strokeStyle = '#1e293b';
    ctx.lineWidth = 8.5 * s;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-7 * s, -28 * s);
    ctx.lineTo((-9 + stride * 8) * s, -4 * s - Math.max(0, stride) * 8 * s);
    ctx.moveTo(7 * s, -28 * s);
    ctx.lineTo((9 - stride * 8) * s, -4 * s - Math.max(0, -stride) * 8 * s);
    ctx.stroke();

    // Torso (blue explorer jacket)
    ctx.fillStyle = '#2563eb';
    ctx.beginPath();
    ctx.roundRect(-15 * s, -62 * s, 30 * s, 36 * s, 9 * s);
    ctx.fill();

    // Trailing emerald scarf
    const flutter = Math.sin(this.runTime * 18) * 6 * s;
    ctx.fillStyle = '#10b981';
    ctx.beginPath();
    ctx.moveTo(-10 * s, -58 * s);
    ctx.quadraticCurveTo(-24 * s, -50 * s + flutter, -34 * s, -36 * s + flutter);
    ctx.lineTo(-26 * s, -32 * s + flutter);
    ctx.quadraticCurveTo(-16 * s, -46 * s + flutter, -6 * s, -52 * s);
    ctx.closePath();
    ctx.fill();

    // Arms
    ctx.strokeStyle = '#1d4ed8';
    ctx.lineWidth = 7 * s;
    ctx.beginPath();
    ctx.moveTo(-15 * s, -54 * s);
    ctx.lineTo(-22 * s, (-36 - stride * 10) * s);
    ctx.moveTo(15 * s, -54 * s);
    ctx.lineTo(22 * s, (-36 + stride * 10) * s);
    ctx.stroke();

    // Head
    ctx.fillStyle = '#fde68a';
    ctx.beginPath();
    ctx.arc(0, -76 * s, 13 * s, 0, Math.PI * 2);
    ctx.fill();

    // Hair cap
    ctx.fillStyle = '#1e293b';
    ctx.beginPath();
    ctx.arc(0, -80 * s, 13.5 * s, Math.PI, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }

  private renderChasingPanda(ctx: CanvasRenderingContext2D) {
    // Panda closes in behind the runner when chaseLead shrinks
    const zOffset = this.phase === 'GAME_OVER' ? 0.01 - this.pounceProgress * 0.04 : -0.06 - this.chaseLead * 0.14;
    const p = this.project(this.pandaLane, zOffset);
    const s = p.scale * (this.phase === 'GAME_OVER' ? 0.92 + this.pounceProgress * 0.2 : 0.78);
    const bound = Math.abs(Math.sin(this.runTime * 11)) * 12 * s;

    ctx.save();
    // Place panda cleanly in lower foreground behind the runner
    const py = this.height * 0.96 - (1 - this.chaseLead) * 38 - bound;
    ctx.translate(p.x, Math.min(this.height + 16, py));

    // Ears
    ctx.fillStyle = '#181c1a';
    ctx.beginPath();
    ctx.arc(-20 * s, -56 * s, 10 * s, 0, Math.PI * 2);
    ctx.arc(20 * s, -56 * s, 10 * s, 0, Math.PI * 2);
    ctx.fill();

    // Fluffy body
    ctx.fillStyle = '#f8fafc';
    ctx.beginPath();
    ctx.ellipse(0, -24 * s, 26 * s, 24 * s, 0, 0, Math.PI * 2);
    ctx.fill();

    // Arms reaching playfully forward
    ctx.fillStyle = '#181c1a';
    ctx.beginPath();
    ctx.ellipse(-26 * s, -36 * s, 9 * s, 15 * s, -0.5, 0, Math.PI * 2);
    ctx.ellipse(26 * s, -36 * s, 9 * s, 15 * s, 0.5, 0, Math.PI * 2);
    ctx.fill();

    // Head
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(0, -44 * s, 22 * s, 0, Math.PI * 2);
    ctx.fill();

    // Eye patches
    ctx.fillStyle = '#181c1a';
    ctx.beginPath();
    ctx.ellipse(-9 * s, -44 * s, 6 * s, 7.5 * s, 0.25, 0, Math.PI * 2);
    ctx.ellipse(9 * s, -44 * s, 6 * s, 7.5 * s, -0.25, 0, Math.PI * 2);
    ctx.fill();

    // Bright eyes & catchlights
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(-8.5 * s, -45 * s, 2.5 * s, 0, Math.PI * 2);
    ctx.arc(8.5 * s, -45 * s, 2.5 * s, 0, Math.PI * 2);
    ctx.fill();

    // Rosy cheeks
    ctx.fillStyle = 'rgba(245, 155, 176, 0.72)';
    ctx.beginPath();
    ctx.ellipse(-15 * s, -38 * s, 4 * s, 2.5 * s, 0, 0, Math.PI * 2);
    ctx.ellipse(15 * s, -38 * s, 4 * s, 2.5 * s, 0, 0, Math.PI * 2);
    ctx.fill();

    // Tiny nose
    ctx.fillStyle = '#181c1a';
    ctx.beginPath();
    ctx.ellipse(0, -39 * s, 3.8 * s, 2.5 * s, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }
}
