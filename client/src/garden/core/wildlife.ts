import { SeededRng } from './random';
import { clamp, dampAngle } from './characterMath';
import type { GardenAreaId } from './types';

export type WildlifeSpeciesId = 'deer' | 'cow' | 'lion';

export type WildlifeState =
  | 'IDLE'
  | 'WALK'
  | 'GRAZE'
  | 'REST'
  | 'DRINK'
  | 'LOOK_AROUND'
  | 'REACT'
  | 'FLEE'
  | 'PATROL'
  | 'HUNT'
  | 'ROAR'
  | 'DEFEND_TERRITORY';

export interface SpeciesInfo {
  id: WildlifeSpeciesId;
  name: string;
  emoji: string;
  habitat: string;
  areaId: GardenAreaId;
  temperament: string;
  behaviorFact: string;
  discoverDist: number;
  photoDist: number;
  dangerRadius?: number;
}

export const SPECIES_CATALOG: Record<WildlifeSpeciesId, SpeciesInfo> = {
  deer: {
    id: 'deer',
    name: 'Meadow Deer',
    emoji: '🦌',
    habitat: 'Grand Flower Valley & Emerald Grasslands',
    areaId: 'entrance',
    temperament: 'Gentle & Shy',
    behaviorFact: 'Travels in small graceful herds, grazes among wildflowers, and bounds away when startled.',
    discoverDist: 16,
    photoDist: 18,
  },
  cow: {
    id: 'cow',
    name: 'Highland Cow',
    emoji: '🐄',
    habitat: 'Emerald Grasslands & Village Meadows',
    areaId: 'grasslands',
    temperament: 'Calm & Friendly',
    behaviorFact: 'Spends peaceful afternoons grazing in open meadows and resting quietly beside wooden fences.',
    discoverDist: 16,
    photoDist: 18,
  },
  lion: {
    id: 'lion',
    name: 'Savannah Lion',
    emoji: '🦁',
    habitat: 'Remote Wild Savannah Valley',
    areaId: 'grasslands',
    temperament: 'Territorial (Observe Safely)',
    behaviorFact: 'Patrols its sunlit valley territory and roars defensively if approached too closely—never attacks unprovoked.',
    discoverDist: 22,
    photoDist: 24,
    dangerRadius: 11.5,
  },
};

export interface WildlifeSpawnDef {
  id: string;
  species: WildlifeSpeciesId;
  homeX: number;
  homeZ: number;
  territoryRadius: number;
  variant?: number; // antlers, spot color, mane tone
}

export const WILDLIFE_SPAWNS: readonly WildlifeSpawnDef[] = [
  // Deer herd in Grand Flower Valley & forest clearing
  { id: 'deer-1', species: 'deer', homeX: -14, homeZ: 28, territoryRadius: 11, variant: 1 },
  { id: 'deer-2', species: 'deer', homeX: -18, homeZ: 31, territoryRadius: 11, variant: 0 },
  { id: 'deer-3', species: 'deer', homeX: -11, homeZ: 34, territoryRadius: 11, variant: 0 },
  // Second small deer pair near Waterfall north meadow
  { id: 'deer-4', species: 'deer', homeX: -15, homeZ: -12, territoryRadius: 9, variant: 1 },
  { id: 'deer-5', species: 'deer', homeX: -12, homeZ: -14, territoryRadius: 9, variant: 0 },

  // Peaceful Cow herd in Emerald Grasslands
  { id: 'cow-1', species: 'cow', homeX: 34, homeZ: 32, territoryRadius: 12, variant: 0 },
  { id: 'cow-2', species: 'cow', homeX: 39, homeZ: 36, territoryRadius: 12, variant: 1 },
  { id: 'cow-3', species: 'cow', homeX: 43, homeZ: 30, territoryRadius: 12, variant: 0 },
  { id: 'cow-4', species: 'cow', homeX: 22, homeZ: 26, territoryRadius: 10, variant: 1 },

  // Lions patrolling their dedicated remote Savannah Valley (safe territory boundary)
  { id: 'lion-1', species: 'lion', homeX: 62, homeZ: 24, territoryRadius: 15, variant: 1 },
  { id: 'lion-2', species: 'lion', homeX: 66, homeZ: 18, territoryRadius: 14, variant: 0 },
];

/**
 * Reusable pure wildlife AI agent shared by deer, cows, and lions.
 * Zero DOM/Three imports — unit-testable in Node with Vitest.
 */
export class WildlifeAgent {
  readonly def: WildlifeSpawnDef;
  x: number;
  z: number;
  yaw = 0;
  speed = 0;
  state: WildlifeState = 'IDLE';
  warningActive = false;

  private timer = 2.0;
  private targetX: number;
  private targetZ: number;
  private readonly rng: SeededRng;

  constructor(def: WildlifeSpawnDef, seed = 4040) {
    this.def = def;
    this.x = def.homeX;
    this.z = def.homeZ;
    this.targetX = def.homeX;
    this.targetZ = def.homeZ;
    this.rng = new SeededRng(seed);
    this.yaw = this.rng.range(0, Math.PI * 2);
    this.timer = this.rng.range(1.2, 4.5);
  }

  private pickPointInTerritory(): void {
    const a = this.rng.range(0, Math.PI * 2);
    const r = Math.sqrt(this.rng.next()) * this.def.territoryRadius * 0.85;
    this.targetX = this.def.homeX + Math.cos(a) * r;
    this.targetZ = this.def.homeZ + Math.sin(a) * r;
  }

  step(dt: number, playerX: number, playerZ: number): WildlifeState {
    const clampedDt = Math.min(dt, 0.1);
    const distToPlayer = Math.hypot(playerX - this.x, playerZ - this.z);
    this.warningActive = false;

    // ── Lion Territorial Safety Behaviour (never randomly attacks!) ─────────
    if (this.def.species === 'lion') {
      const dangerR = SPECIES_CATALOG.lion.dangerRadius ?? 11.5;
      if (distToPlayer < dangerR * 0.72) {
        this.state = 'DEFEND_TERRITORY';
        this.warningActive = true;
        this.speed = 0;
        const faceP = Math.atan2(playerX - this.x, playerZ - this.z);
        this.yaw = dampAngle(this.yaw, faceP, 5.5, clampedDt);
        return this.state;
      }
      if (distToPlayer < dangerR) {
        this.state = 'ROAR';
        this.warningActive = true;
        this.speed = 0;
        const faceP = Math.atan2(playerX - this.x, playerZ - this.z);
        this.yaw = dampAngle(this.yaw, faceP, 4.2, clampedDt);
        return this.state;
      }
    }

    // ── Deer Flee / React ───────────────────────────────────────────────────
    if (this.def.species === 'deer' && distToPlayer < 6.8) {
      this.state = 'FLEE';
      const awayX = this.x - playerX;
      const awayZ = this.z - playerZ;
      const len = Math.hypot(awayX, awayZ) || 1;
      const fleeSpeed = 5.4;
      const nextX = this.x + (awayX / len) * fleeSpeed * clampedDt;
      const nextZ = this.z + (awayZ / len) * fleeSpeed * clampedDt;
      // Keep deer tethered reasonably near its habitat
      const hDist = Math.hypot(nextX - this.def.homeX, nextZ - this.def.homeZ);
      if (hDist <= this.def.territoryRadius * 1.45) {
        this.x = nextX;
        this.z = nextZ;
      }
      this.speed = fleeSpeed;
      this.yaw = dampAngle(this.yaw, Math.atan2(awayX, awayZ), 8.5, clampedDt);
      this.timer = 1.4;
      return this.state;
    }

    // ── Cow gentle look when player stands very close ───────────────────────
    if (this.def.species === 'cow' && distToPlayer < 5.0) {
      this.state = 'LOOK_AROUND';
      this.speed = 0;
      const faceP = Math.atan2(playerX - this.x, playerZ - this.z);
      this.yaw = dampAngle(this.yaw, faceP, 3.0, clampedDt);
      return this.state;
    }

    // ── Normal Autonomous State Timer ───────────────────────────────────────
    this.timer -= clampedDt;
    if (this.timer <= 0) {
      const roll = this.rng.next();
      if (this.def.species === 'lion') {
        if (roll < 0.45) {
          this.state = 'PATROL';
          this.pickPointInTerritory();
          this.timer = this.rng.range(4.0, 7.5);
        } else if (roll < 0.72) {
          this.state = 'REST';
          this.timer = this.rng.range(4.5, 8.0);
        } else if (roll < 0.88) {
          this.state = 'LOOK_AROUND';
          this.timer = this.rng.range(2.5, 4.5);
        } else {
          this.state = 'ROAR';
          this.timer = 2.2;
        }
      } else {
        if (roll < 0.36) {
          this.state = 'WALK';
          this.pickPointInTerritory();
          this.timer = this.rng.range(3.5, 7.0);
        } else if (roll < 0.68) {
          this.state = 'GRAZE';
          this.timer = this.rng.range(3.8, 7.0);
        } else if (roll < 0.88) {
          this.state = 'REST';
          this.timer = this.rng.range(4.0, 7.5);
        } else {
          this.state = 'IDLE';
          this.timer = this.rng.range(2.0, 4.0);
        }
      }
    }

    if (this.state === 'WALK' || this.state === 'PATROL') {
      const dx = this.targetX - this.x;
      const dz = this.targetZ - this.z;
      const dist = Math.hypot(dx, dz);
      if (dist > 0.6) {
        const moveSpd =
          this.def.species === 'lion' ? 2.1 : this.def.species === 'deer' ? 2.3 : 1.15;
        this.speed = clamp(moveSpd, 0, dist * 2);
        this.x += (dx / dist) * this.speed * clampedDt;
        this.z += (dz / dist) * this.speed * clampedDt;
        this.yaw = dampAngle(this.yaw, Math.atan2(dx, dz), 4.5, clampedDt);
      } else {
        this.speed = 0;
        this.state = this.def.species === 'lion' ? 'LOOK_AROUND' : 'GRAZE';
      }
    } else {
      this.speed = 0;
    }

    return this.state;
  }
}
