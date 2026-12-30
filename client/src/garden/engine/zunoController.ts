import * as THREE from 'three';
import { clamp, dampAngle } from '../core/characterMath';
import { SpatialCircleGrid } from '../core/collision';
import { clampToWorldBounds, walkableHeightAt } from '../core/terrain';
import { resolveIglooWallCollision } from '../core/frostboundIsland';
import { ZunoStateMachine } from '../core/zunoStateMachine';
import type {
  GardenAreaId,
  TimeOfDayPreset,
  WeatherKind,
  ZunoCommandMode,
  ZunoEmotion,
  ZunoInteractionAction,
  ZunoProgress,
  ZunoState,
} from '../core/types';
import { createZunoRig, type ZunoRig } from './zunoRig';

export interface ZunoTickInput {
  dt: number;
  elapsed: number;
  playerX: number;
  playerY: number;
  playerZ: number;
  playerYaw: number;
  playerSpeed: number;
  playerSprinting: boolean;
  playerIdleSeconds: number;
  playerJustJumped: boolean;
  currentArea: GardenAreaId;
  areaJustChanged: boolean;
  timeOfDay: TimeOfDayPreset;
  weather: WeatherKind;
  showEmotionBadge: boolean;
}

/**
 * Independent ZUNO companion entity controller.
 * Owns its own 3D rig, state machine, steering & obstacle avoidance,
 * anti-stuck recovery, terrain following, and bond/happiness/hunger progress.
 */
export class ZunoController {
  readonly rig: ZunoRig;
  readonly brain: ZunoStateMachine;
  x: number;
  y: number;
  z: number;
  yaw = 0;
  speed = 0;
  commandMode: ZunoCommandMode = 'follow';
  progress: ZunoProgress;

  private readonly seed: number;
  private readonly collision: SpatialCircleGrid;
  private readonly radius = 0.56;
  private readonly lookTarget = new THREE.Vector3();
  private awayTimer = 0;
  private stuckTimer = 0;
  private prevX: number;
  private prevZ: number;

  constructor(
    seed: number,
    collision: SpatialCircleGrid,
    initialX: number,
    initialZ: number,
    initialProgress: ZunoProgress,
    commandMode: ZunoCommandMode,
  ) {
    this.seed = seed;
    this.collision = collision;
    this.rig = createZunoRig();
    this.brain = new ZunoStateMachine(seed + 99);
    this.x = initialX;
    this.z = initialZ;
    this.y = walkableHeightAt(initialX, initialZ, 0, seed);
    this.prevX = initialX;
    this.prevZ = initialZ;
    this.commandMode = commandMode;
    this.progress = { ...initialProgress };
    this.rig.group.position.set(this.x, this.y, this.z);
  }

  get state(): ZunoState {
    return this.brain.state;
  }

  get emotion(): ZunoEmotion {
    return this.brain.emotion;
  }

  getDistanceTo(px: number, pz: number): number {
    return Math.hypot(px - this.x, pz - this.z);
  }

  celebrateCollectible(rare: boolean): void {
    this.brain.triggerReaction(rare ? 'excited' : 'happy', rare ? 1.8 : 1.25);
    this.progress.happiness = clamp(this.progress.happiness + (rare ? 8 : 3), 0, 100);
  }

  interact(
    action: ZunoInteractionAction,
    hasBamboo: boolean,
  ): { accepted: boolean; feedback: string; consumedBamboo: boolean } {
    const res = this.brain.triggerInteraction(action, hasBamboo);
    let consumedBamboo = false;
    if (res.accepted) {
      if (action === 'pet') {
        this.progress.petCount++;
        this.progress.bond = clamp(this.progress.bond + 6, 0, 100);
        this.progress.happiness = clamp(this.progress.happiness + 9, 0, 100);
      } else if (action === 'feed') {
        consumedBamboo = true;
        this.progress.feedCount++;
        this.progress.bond = clamp(this.progress.bond + 10, 0, 100);
        this.progress.happiness = clamp(this.progress.happiness + 14, 0, 100);
        this.progress.hunger = clamp(this.progress.hunger + 35, 0, 100);
      } else if (action === 'play') {
        this.progress.playCount++;
        this.progress.bond = clamp(this.progress.bond + 7, 0, 100);
        this.progress.happiness = clamp(this.progress.happiness + 12, 0, 100);
        this.progress.hunger = clamp(this.progress.hunger - 3, 0, 100);
      } else if (action === 'call') {
        this.commandMode = 'follow';
        this.progress.callCount++;
      } else if (action === 'sit') {
        this.commandMode = 'sit';
      } else if (action === 'follow') {
        this.commandMode = 'follow';
      }
    }
    return { ...res, consumedBamboo };
  }

  update(input: ZunoTickInput): void {
    const dt = Math.min(input.dt, 0.05);

    // Gentle hunger decay over time (very chill, never punishing)
    this.progress.hunger = clamp(this.progress.hunger - dt * 0.14, 15, 100);

    const distToPlayer = Math.hypot(input.playerX - this.x, input.playerZ - this.z);
    let returnedAfterAway = false;
    if (distToPlayer > 16) {
      this.awayTimer += dt;
    } else if (this.awayTimer > 3.5 && distToPlayer < 4.5) {
      returnedAfterAway = true;
      this.awayTimer = 0;
    } else if (distToPlayer < 7) {
      this.awayTimer = Math.max(0, this.awayTimer - dt);
    }

    // Smooth recovery teleport if Zuno somehow falls extremely far behind
    if (distToPlayer > 36 && this.commandMode === 'follow') {
      const sideX = Math.cos(input.playerYaw) * 2.8;
      const sideZ = -Math.sin(input.playerYaw) * 2.8;
      const backX = -Math.sin(input.playerYaw) * 2.6;
      const backZ = -Math.cos(input.playerYaw) * 2.6;
      this.x = input.playerX + sideX + backX;
      this.z = input.playerZ + sideZ + backZ;
      this.y = walkableHeightAt(this.x, this.z, input.playerY, this.seed);
      this.brain.setEmotion('excited', 2.4);
    }

    const nextState = this.brain.update({
      dt,
      distanceToPlayer: distToPlayer,
      playerSpeed: input.playerSpeed,
      playerSprinting: input.playerSprinting,
      playerIdleSeconds: input.playerIdleSeconds,
      playerJustJumped: input.playerJustJumped,
      currentArea: input.currentArea,
      areaJustChanged: input.areaJustChanged,
      timeOfDay: input.timeOfDay,
      weather: input.weather,
      commandMode: this.commandMode,
      happiness: this.progress.happiness,
      hunger: this.progress.hunger,
      bond: this.progress.bond,
      hasNearbyInterest: input.currentArea === 'bamboo' || input.currentArea === 'waterfall',
      playerReturnedAfterAway: returnedAfterAway,
    });

    // Compute desired target spot slightly behind & beside the player so Zuno doesn't block camera
    const behindX = -Math.sin(input.playerYaw) * 2.1;
    const behindZ = -Math.cos(input.playerYaw) * 2.1;
    const sideX = Math.cos(input.playerYaw) * 1.9;
    const sideZ = -Math.sin(input.playerYaw) * 1.9;
    let targetX = input.playerX + behindX + sideX;
    let targetZ = input.playerZ + behindZ + sideZ;

    let maxSpeed = 0;
    if (nextState === 'EXPLORE') {
      const off = this.brain.wanderTargetOffset;
      targetX = input.playerX + off.x;
      targetZ = input.playerZ + off.z;
      maxSpeed = 2.4;
    } else if (nextState === 'SPRINT') {
      maxSpeed = 10.6;
    } else if (nextState === 'RUN') {
      maxSpeed = 7.4;
    } else if (nextState === 'FOLLOW' || nextState === 'WALK') {
      maxSpeed = 4.6;
    }

    const toTx = targetX - this.x;
    const toTz = targetZ - this.z;
    const targetDist = Math.hypot(toTx, toTz);

    if (maxSpeed > 0 && targetDist > 0.75) {
      let dirX = toTx / targetDist;
      let dirZ = toTz / targetDist;

      // Obstacle avoidance steering from shared SpatialCircleGrid
      const steer = this.collision.computeAvoidanceSteering(this.x, this.z, this.radius, 2.8);
      dirX += steer.ax * 0.65;
      dirZ += steer.az * 0.65;

      // Soft personal-space repulsion from player so Zuno never bumps into them
      const pdx = this.x - input.playerX;
      const pdz = this.z - input.playerZ;
      const pDist = Math.hypot(pdx, pdz);
      if (pDist < 1.85 && pDist > 0.01) {
        const push = (1.85 - pDist) / 1.85;
        dirX += (pdx / pDist) * push * 2.2;
        dirZ += (pdz / pDist) * push * 2.2;
      }

      const dLen = Math.hypot(dirX, dirZ) || 1;
      dirX /= dLen;
      dirZ /= dLen;

      const arriveFactor = clamp(targetDist / 2.2, 0.35, 1.0);
      const desiredSpeed = maxSpeed * arriveFactor;
      this.speed += (desiredSpeed - this.speed) * (1 - Math.exp(-8 * dt));

      const stepX = dirX * this.speed * dt;
      const stepZ = dirZ * this.speed * dt;
      const resolved = this.collision.resolveMove(this.x, this.z, stepX, stepZ, this.radius);
      const iglooSafe = resolveIglooWallCollision(resolved.x, resolved.z, this.radius * 0.8);
      const bounded = clampToWorldBounds(iglooSafe.x, iglooSafe.z);
      this.x = bounded.x;
      this.z = bounded.z;

      // Anti-stuck safeguard
      const moved = Math.hypot(this.x - this.prevX, this.z - this.prevZ);
      if (moved < 0.008 && distToPlayer > 7.5) {
        this.stuckTimer += dt;
        if (this.stuckTimer > 1.8) {
          this.x = input.playerX + sideX + behindX * 0.7;
          this.z = input.playerZ + sideZ + behindZ * 0.7;
          this.stuckTimer = 0;
        }
      } else {
        this.stuckTimer = Math.max(0, this.stuckTimer - dt * 2);
      }

      const targetYaw = Math.atan2(dirX, dirZ);
      this.yaw = dampAngle(this.yaw, targetYaw, 9.5, dt);
    } else {
      this.speed += (0 - this.speed) * (1 - Math.exp(-10 * dt));
      // Look affectionately toward the player when standing/sitting nearby
      if (nextState !== 'SLEEP' && distToPlayer < 8.5 && distToPlayer > 0.4) {
        const facePlayer = Math.atan2(input.playerX - this.x, input.playerZ - this.z);
        this.yaw = dampAngle(this.yaw, facePlayer, 4.2, dt);
      }
    }

    // Respect terrain height, bridge & treehouse ramp smoothly
    const groundY = walkableHeightAt(this.x, this.z, Math.max(this.y, input.playerY), this.seed);
    this.y += (groundY - this.y) * (1 - Math.exp(-12 * dt));

    this.prevX = this.x;
    this.prevZ = this.z;

    this.rig.group.position.set(this.x, this.y, this.z);
    this.rig.group.rotation.y = this.yaw;

    this.lookTarget.set(input.playerX, input.playerY + 1.1, input.playerZ);
    const inColdWeather = input.currentArea === 'frostbound_island';
    this.rig.update(dt, input.elapsed, nextState, this.brain.emotion, this.speed, this.lookTarget, input.showEmotionBadge, inColdWeather);
  }

  dispose(): void {
    this.rig.dispose();
  }
}
