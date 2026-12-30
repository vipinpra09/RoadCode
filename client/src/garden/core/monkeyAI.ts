import { clamp, dampAngle, lerp } from './characterMath';
import {
  type MonkeyTreeAnchor,
  type MonkeyVineAnchor,
  sampleVinePoint,
} from './monkeyParadise';
import { SeededRng } from './random';

/**
 * Pure, testable Monkey Behavior State Machine.
 * Zero Three.js or DOM imports so climbing, jumping, vine swinging,
 * banana peeling/eating, grooming, playing, startle reactions, and
 * active-radius LOD throttling can all be verified headlessly in Vitest.
 */
export type MonkeyState =
  | 'IDLE'
  | 'WALK'
  | 'CLIMB'
  | 'JUMP'
  | 'SWING'
  | 'EAT'
  | 'PLAY'
  | 'REST';

export type MonkeySubAction =
  | 'none'
  | 'search_banana'
  | 'pick_banana'
  | 'peel_banana'
  | 'chew_banana'
  | 'groom'
  | 'curious_player'
  | 'startled_flee'
  | 'accept_offer';

export type MonkeySpeciesKind = 'tropical_monkey' | 'golden_langur';

export interface MonkeySpawnConfig {
  id: string;
  species: MonkeySpeciesKind;
  homeTreeId: string;
  startOnGround?: boolean;
  variant: number;
  partnerId?: string;
}

export const MONKEY_TROOP_SPAWNS: readonly MonkeySpawnConfig[] = [
  // First 5 guaranteed even on LOW quality preset!
  { id: 'monkey-1', species: 'tropical_monkey', homeTreeId: 't-gate-1', variant: 0 },
  { id: 'monkey-2', species: 'tropical_monkey', homeTreeId: 't-ban-1', variant: 1, partnerId: 'monkey-3' },
  { id: 'monkey-3', species: 'tropical_monkey', homeTreeId: 't-ban-3', startOnGround: true, variant: 2, partnerId: 'monkey-2' },
  { id: 'monkey-4', species: 'tropical_monkey', homeTreeId: 't-pap-2', variant: 0 },
  { id: 'langur-1', species: 'golden_langur', homeTreeId: 't-sanc-1', startOnGround: true, variant: 3 },
  // Medium preset adds 3 more (8 total)
  { id: 'monkey-5', species: 'tropical_monkey', homeTreeId: 't-ban-2', variant: 2, partnerId: 'monkey-6' },
  { id: 'monkey-6', species: 'tropical_monkey', homeTreeId: 't-ban-4', variant: 1, partnerId: 'monkey-5' },
  { id: 'monkey-7', species: 'tropical_monkey', homeTreeId: 't-gorge-1', variant: 0 },
  // High preset adds 3 more (11 total)
  { id: 'monkey-8', species: 'tropical_monkey', homeTreeId: 't-pap-1', variant: 2 },
  { id: 'monkey-9', species: 'tropical_monkey', homeTreeId: 't-pap-3', startOnGround: true, variant: 1 },
  { id: 'monkey-10', species: 'tropical_monkey', homeTreeId: 't-sanc-2', variant: 0 },
  // Ultra preset adds 1 more (12 total)
  { id: 'monkey-11', species: 'tropical_monkey', homeTreeId: 't-gorge-3', variant: 2 },
];

export type TerrainHeightFn = (x: number, z: number) => number;
export type ValidGroundFn = (x: number, z: number) => boolean;

export interface MonkeyStepInput {
  dt: number;
  playerX: number;
  playerZ: number;
  playerSpeed: number;
  playerSprinting: boolean;
  playerHasBanana: boolean;
  zunoX: number;
  zunoZ: number;
  heightAt: TerrainHeightFn;
  isValidGround: ValidGroundFn;
  peerPositions?: ReadonlyArray<{ id: string; x: number; y: number; z: number; state: MonkeyState }>;
}

/** Distance-based LOD / update throttling helper (pauses AI outside active exploration area). */
export function getMonkeyUpdateStride(distanceToPlayer: number): number {
  if (distanceToPlayer > 115) return 0; // fully paused / hidden outside active area
  if (distanceToPlayer > 65) return 4;
  if (distanceToPlayer > 35) return 2;
  return 1;
}

export class MonkeyAgent {
  readonly id: string;
  readonly species: MonkeySpeciesKind;
  readonly variant: number;
  readonly partnerId?: string;

  x: number;
  y: number;
  z: number;
  yaw = 0;
  speed = 0;
  state: MonkeyState = 'IDLE';
  subAction: MonkeySubAction = 'none';
  onGround = false;
  currentTreeId: string;
  bananaVisible = false;
  bananaPeelProgress = 0; // 0 = closed, 1 = fully peeled
  bananaEatProgress = 0; // 0 = full, 1 = eaten
  friendlyLevel = 0; // increments when player offers bananas
  animPhase = 0;

  private readonly trees: Map<string, MonkeyTreeAnchor>;
  private readonly allTrees: readonly MonkeyTreeAnchor[];
  private readonly vines: readonly MonkeyVineAnchor[];
  private readonly rng: SeededRng;

  private timer = 2.0;
  private climbFromY = 0;
  private climbToY = 0;
  private climbAngle = 0;
  private climbProgress = 0;
  private climbDuration = 1.5;

  private jumpStart = { x: 0, y: 0, z: 0 };
  private jumpEnd = { x: 0, y: 0, z: 0 };
  private jumpPeakBoost = 1.8;
  private jumpProgress = 0;
  private jumpDuration = 0.9;
  private jumpToGround = false;
  private jumpTargetTreeId: string | null = null;

  private activeVine: MonkeyVineAnchor | null = null;
  private vineForward = true;
  private vineProgress = 0;
  private vineDuration = 1.6;
  private vineStartWorldY = 0;
  private vineEndWorldY = 0;

  private walkTarget = { x: 0, z: 0 };
  private startleCooldown = 0;
  private eatDuration = 5.4;
  private eatingOfferedBanana = false;

  constructor(
    config: MonkeySpawnConfig,
    trees: readonly MonkeyTreeAnchor[],
    vines: readonly MonkeyVineAnchor[],
    heightAt: TerrainHeightFn,
    seed = 7711,
  ) {
    this.id = config.id;
    this.species = config.species;
    this.variant = config.variant;
    this.partnerId = config.partnerId;
    this.allTrees = trees;
    this.trees = new Map(trees.map((t) => [t.id, t]));
    this.vines = vines;
    this.rng = new SeededRng(seed);
    this.currentTreeId = config.homeTreeId;

    const home = this.trees.get(config.homeTreeId) ?? trees[0];
    this.climbAngle = this.rng.range(0, Math.PI * 2);
    if (config.startOnGround) {
      const gx = home.x + Math.cos(this.climbAngle) * (home.trunkRadius + 1.4);
      const gz = home.z + Math.sin(this.climbAngle) * (home.trunkRadius + 1.4);
      this.x = gx;
      this.z = gz;
      this.y = heightAt(gx, gz);
      this.onGround = true;
      this.state = 'IDLE';
    } else {
      const perch = this.getPerchWorldPos(home, heightAt, this.climbAngle);
      this.x = perch.x;
      this.y = perch.y;
      this.z = perch.z;
      this.onGround = false;
      this.state = 'REST';
    }
    this.yaw = this.rng.range(0, Math.PI * 2);
    this.timer = this.rng.range(1.5, 3.8);
    this.animPhase = this.rng.range(0, Math.PI * 2);
  }

  /** Exact exterior perch anchored just outside trunk/crown collar (zero trunk clipping). */
  getPerchWorldPos(tree: MonkeyTreeAnchor, heightAt: TerrainHeightFn, angle = this.climbAngle) {
    const radial = tree.trunkRadius + 0.38;
    const x = tree.x + Math.cos(angle) * radial;
    const z = tree.z + Math.sin(angle) * radial;
    const baseY = heightAt(tree.x, tree.z);
    return { x, y: baseY + tree.branchY, z };
  }

  /** Called when the player offers a fresh banana to this friendly monkey. */
  offerBanana(): boolean {
    if (this.state === 'JUMP' || this.state === 'SWING') {
      return false;
    }
    this.friendlyLevel = Math.min(5, this.friendlyLevel + 1);
    this.startleCooldown = 0;
    this.eatingOfferedBanana = true;
    this.state = 'EAT';
    this.subAction = 'accept_offer';
    this.eatDuration = 4.6;
    this.timer = this.eatDuration;
    this.bananaVisible = true;
    this.bananaPeelProgress = 0;
    this.bananaEatProgress = 0;
    return true;
  }

  step(input: MonkeyStepInput): MonkeyState {
    const dt = Math.min(input.dt, 0.1);
    this.startleCooldown = Math.max(0, this.startleCooldown - dt);

    const distToPlayer = Math.hypot(input.playerX - this.x, input.playerZ - this.z);
    const distToZuno = Math.hypot(input.zunoX - this.x, input.zunoZ - this.z);

    // ── Startle reflex: sprinting player or rushing Zuno sends ground monkeys up the nearest tree!
    const threatened =
      (this.onGround &&
        !this.eatingOfferedBanana &&
        this.startleCooldown <= 0 &&
        ((input.playerSprinting && distToPlayer < 10.5) ||
          distToPlayer < 4.2 ||
          distToZuno < 3.4));
    if (threatened && this.state !== 'CLIMB' && this.state !== 'JUMP' && this.state !== 'SWING') {
      const fleeTree = this.findNearestTree(this.x, this.z);
      if (fleeTree) {
        this.startleCooldown = 4.0;
        const dx = fleeTree.x - this.x;
        const dz = fleeTree.z - this.z;
        const distToTree = Math.hypot(dx, dz);
        if (distToTree < fleeTree.trunkRadius + 1.35) {
          this.startClimbUp(fleeTree, input.heightAt, true);
        } else {
          this.state = 'WALK';
          this.subAction = 'startled_flee';
          this.currentTreeId = fleeTree.id;
          const ang = Math.atan2(this.z - fleeTree.z, this.x - fleeTree.x);
          this.walkTarget = {
            x: fleeTree.x + Math.cos(ang) * (fleeTree.trunkRadius + 0.52),
            z: fleeTree.z + Math.sin(ang) * (fleeTree.trunkRadius + 0.52),
          };
          this.timer = 4.0;
        }
        return this.state;
      }
    }

    // ── Active ballistic JUMP between valid endpoints ───────────────────────
    if (this.state === 'JUMP') {
      this.jumpProgress += dt / Math.max(0.25, this.jumpDuration);
      const t = clamp(this.jumpProgress, 0, 1);
      this.x = lerp(this.jumpStart.x, this.jumpEnd.x, t);
      this.z = lerp(this.jumpStart.z, this.jumpEnd.z, t);
      this.y =
        lerp(this.jumpStart.y, this.jumpEnd.y, t) + 4 * t * (1 - t) * this.jumpPeakBoost;
      const dx = this.jumpEnd.x - this.jumpStart.x;
      const dz = this.jumpEnd.z - this.jumpStart.z;
      if (Math.hypot(dx, dz) > 0.05) {
        this.yaw = dampAngle(this.yaw, Math.atan2(dx, dz), 12, dt);
      }
      this.speed = Math.hypot(dx, dz) / Math.max(0.25, this.jumpDuration);
      this.animPhase += dt * 9;
      if (t >= 1) {
        this.x = this.jumpEnd.x;
        this.y = this.jumpEnd.y;
        this.z = this.jumpEnd.z;
        this.onGround = this.jumpToGround;
        if (this.jumpTargetTreeId) {
          this.currentTreeId = this.jumpTargetTreeId;
        }
        this.speed = 0;
        this.bananaVisible = false;
        this.state = this.onGround ? 'IDLE' : 'REST';
        this.subAction = 'none';
        this.timer = this.rng.range(1.6, 3.2);
      }
      return this.state;
    }

    // ── Active vine SWING along sagging CatmullRom vine arc ─────────────────
    if (this.state === 'SWING' && this.activeVine) {
      this.vineProgress += dt / Math.max(0.4, this.vineDuration);
      const tRaw = clamp(this.vineProgress, 0, 1);
      const easeT = tRaw * tRaw * (3 - 2 * tRaw);
      const s = this.vineForward ? easeT : 1 - easeT;
      const pt = sampleVinePoint(
        this.activeVine.start.x,
        this.vineStartWorldY,
        this.activeVine.start.z,
        this.activeVine.end.x,
        this.vineEndWorldY,
        this.activeVine.end.z,
        this.activeVine.midDip,
        s,
      );
      const dx = pt.x - this.x;
      const dz = pt.z - this.z;
      this.x = pt.x;
      this.y = pt.y - 0.58; // hangs realistically beneath the vine
      this.z = pt.z;
      if (Math.hypot(dx, dz) > 0.002) {
        this.yaw = dampAngle(this.yaw, Math.atan2(dx, dz), 10, dt);
      }
      this.speed = Math.hypot(dx, dz) / Math.max(dt, 0.001);
      this.animPhase += dt * 7;
      if (tRaw >= 1) {
        const destTreeId = this.vineForward ? this.activeVine.toTreeId : this.activeVine.fromTreeId;
        const destTree = this.trees.get(destTreeId) ?? this.trees.get(this.currentTreeId)!;
        this.currentTreeId = destTree.id;
        const perch = this.getPerchWorldPos(destTree, input.heightAt, this.climbAngle);
        this.x = perch.x;
        this.y = perch.y;
        this.z = perch.z;
        this.onGround = false;
        this.activeVine = null;
        this.speed = 0;
        this.state = 'IDLE';
        this.subAction = 'none';
        this.timer = this.rng.range(1.4, 2.8);
      }
      return this.state;
    }

    // ── Active CLIMB cleanly along exterior of trunk ────────────────────────
    if (this.state === 'CLIMB') {
      const tree = this.trees.get(this.currentTreeId) ?? this.allTrees[0];
      this.climbProgress += dt / Math.max(0.4, this.climbDuration);
      const t = clamp(this.climbProgress, 0, 1);
      const radial = tree.trunkRadius + 0.36;
      this.x = tree.x + Math.cos(this.climbAngle) * radial;
      this.z = tree.z + Math.sin(this.climbAngle) * radial;
      this.y = lerp(this.climbFromY, this.climbToY, t);
      // Face straight into the trunk while climbing!
      this.yaw = dampAngle(this.yaw, Math.atan2(tree.x - this.x, tree.z - this.z), 12, dt);
      this.speed = Math.abs(this.climbToY - this.climbFromY) / Math.max(0.4, this.climbDuration);
      this.animPhase += dt * 11;
      if (t >= 1) {
        this.y = this.climbToY;
        const goingUp = this.climbToY > this.climbFromY;
        this.onGround = !goingUp;
        this.speed = 0;
        if (goingUp) {
          // Arrived at crown! Pick eating ripe banana, resting, grooming, or jumping
          const treeNow = this.trees.get(this.currentTreeId);
          if (this.subAction === 'startled_flee') {
            this.state = 'REST';
            this.subAction = 'none';
            this.timer = this.rng.range(2.6, 4.4);
          } else if (treeNow?.hasRipeFruit && this.rng.chance(0.55)) {
            this.startEatingBanana();
          } else {
            this.state = 'IDLE';
            this.subAction = 'none';
            this.timer = this.rng.range(1.4, 3.0);
          }
        } else {
          this.state = 'IDLE';
          this.subAction = 'none';
          this.timer = this.rng.range(1.8, 3.5);
        }
      }
      return this.state;
    }

    // ── Active EAT banana sequence: search -> pick -> peel -> chew ──────────
    if (this.state === 'EAT') {
      this.speed = 0;
      this.timer -= dt;
      this.animPhase += dt * 6;
      if (this.eatingOfferedBanana && distToPlayer > 0.4) {
        this.yaw = dampAngle(this.yaw, Math.atan2(input.playerX - this.x, input.playerZ - this.z), 6, dt);
      }
      const elapsedEat = clamp(this.eatDuration - this.timer, 0, this.eatDuration);
      const frac = elapsedEat / Math.max(0.1, this.eatDuration);
      if (frac < 0.2) {
        if (this.subAction !== 'accept_offer') this.subAction = 'pick_banana';
        this.bananaVisible = true;
        this.bananaPeelProgress = 0;
        this.bananaEatProgress = 0;
      } else if (frac < 0.48) {
        this.subAction = 'peel_banana';
        this.bananaVisible = true;
        this.bananaPeelProgress = clamp((frac - 0.2) / 0.28, 0, 1);
        this.bananaEatProgress = 0;
      } else {
        this.subAction = 'chew_banana';
        this.bananaVisible = true;
        this.bananaPeelProgress = 1;
        this.bananaEatProgress = clamp((frac - 0.48) / 0.52, 0, 1);
      }
      if (this.timer <= 0) {
        this.bananaVisible = false;
        this.bananaPeelProgress = 0;
        this.bananaEatProgress = 0;
        this.eatingOfferedBanana = false;
        this.state = this.onGround ? 'IDLE' : 'REST';
        this.subAction = 'none';
        this.timer = this.rng.range(2.2, 4.2);
      }
      return this.state;
    }

    // ── Ground WALK (including startled flee to tree or playful exploration) ─
    if (this.state === 'WALK') {
      const dx = this.walkTarget.x - this.x;
      const dz = this.walkTarget.z - this.z;
      const dist = Math.hypot(dx, dz);
      if (dist > 0.45 && this.timer > 0) {
        this.timer -= dt;
        const moveSpd = this.subAction === 'startled_flee' ? 4.8 : 2.15;
        const step = Math.min(dist, moveSpd * dt);
        const nx = this.x + (dx / dist) * step;
        const nz = this.z + (dz / dist) * step;
        if (input.isValidGround(nx, nz)) {
          this.x = nx;
          this.z = nz;
          this.y = input.heightAt(nx, nz);
          this.speed = moveSpd;
          this.yaw = dampAngle(this.yaw, Math.atan2(dx, dz), 9, dt);
          this.animPhase += dt * (this.subAction === 'startled_flee' ? 14 : 7.5);
          return this.state;
        }
      }
      this.speed = 0;
      if (this.subAction === 'startled_flee') {
        const fleeTree = this.trees.get(this.currentTreeId);
        if (fleeTree) {
          this.startClimbUp(fleeTree, input.heightAt, true);
          return this.state;
        }
      }
      this.state = 'IDLE';
      this.subAction = 'none';
      this.timer = this.rng.range(1.6, 3.4);
      return this.state;
    }

    // ── Curious gaze when player holds a banana nearby! ─────────────────────
    if (input.playerHasBanana && distToPlayer < 9.5 && this.subAction !== 'groom') {
      this.subAction = 'curious_player';
      this.yaw = dampAngle(this.yaw, Math.atan2(input.playerX - this.x, input.playerZ - this.z), 5, dt);
    }

    // ── Timed stationary states (IDLE, REST, PLAY) ──────────────────────────
    this.speed = 0;
    this.animPhase += dt * (this.state === 'PLAY' ? 8.5 : 2.2);
    this.timer -= dt;
    if (this.timer > 0) {
      return this.state;
    }

    // Choose next natural tropical behavior!
    this.chooseNextBehavior(input);
    return this.state;
  }

  private chooseNextBehavior(input: MonkeyStepInput): void {
    const roll = this.rng.next();
    const tree = this.trees.get(this.currentTreeId) ?? this.allTrees[0];

    if (!this.onGround) {
      // Currently perched in a banana or papaya tree
      const connectedVines = this.vines.filter(
        (v) => v.fromTreeId === tree.id || v.toTreeId === tree.id,
      );
      if (roll < 0.24 && connectedVines.length > 0) {
        const vine = connectedVines[Math.floor(this.rng.next() * connectedVines.length)];
        this.startVineSwing(vine, vine.fromTreeId === tree.id, input.heightAt);
        return;
      }
      if (roll < 0.48 && tree.neighbors.length > 0) {
        const nextId = tree.neighbors[Math.floor(this.rng.next() * tree.neighbors.length)];
        const destTree = this.trees.get(nextId);
        if (destTree) {
          this.startTreeJump(destTree, input.heightAt);
          return;
        }
      }
      if (roll < 0.68 && tree.hasRipeFruit) {
        this.startEatingBanana();
        return;
      }
      if (roll < 0.8) {
        // Descend gracefully to the ground to explore or play
        this.startClimbDown(tree, input.heightAt);
        return;
      }
      if (roll < 0.91) {
        this.state = 'PLAY';
        this.subAction = this.hasNearbyPeer(input, 9.0) ? 'groom' : 'none';
        this.timer = this.rng.range(2.6, 4.4);
        return;
      }
      this.state = 'REST';
      this.subAction = this.hasNearbyPeer(input, 9.0) ? 'groom' : 'none';
      this.timer = this.rng.range(3.2, 5.5);
      return;
    }

    // Currently on the ground
    if (roll < 0.28) {
      const targetTree = this.findNearestTree(this.x, this.z) ?? tree;
      const dist = Math.hypot(targetTree.x - this.x, targetTree.z - this.z);
      if (dist < targetTree.trunkRadius + 1.8) {
        this.startClimbUp(targetTree, input.heightAt, false);
      } else {
        this.currentTreeId = targetTree.id;
        this.state = 'WALK';
        this.subAction = targetTree.hasRipeFruit ? 'search_banana' : 'none';
        const ang = Math.atan2(this.z - targetTree.z, this.x - targetTree.x);
        this.walkTarget = {
          x: targetTree.x + Math.cos(ang) * (targetTree.trunkRadius + 0.5),
          z: targetTree.z + Math.sin(ang) * (targetTree.trunkRadius + 0.5),
        };
        this.timer = 5.0;
      }
      return;
    }
    if (roll < 0.58) {
      // Wander softly around the clearing
      const ang = this.rng.range(0, Math.PI * 2);
      const rad = this.rng.range(2.2, 6.2);
      const wx = tree.x + Math.cos(ang) * rad;
      const wz = tree.z + Math.sin(ang) * rad;
      if (input.isValidGround(wx, wz)) {
        this.walkTarget = { x: wx, z: wz };
        this.state = 'WALK';
        this.subAction = 'none';
        this.timer = 4.2;
        return;
      }
    }
    if (roll < 0.78) {
      this.state = 'PLAY';
      this.subAction = this.hasNearbyPeer(input, 7.0) ? 'groom' : 'none';
      this.timer = this.rng.range(2.4, 4.2);
      return;
    }
    this.state = 'REST';
    this.subAction = 'none';
    this.timer = this.rng.range(2.6, 4.8);
  }

  private hasNearbyPeer(input: MonkeyStepInput, maxDist: number): boolean {
    if (!input.peerPositions) return false;
    return input.peerPositions.some(
      (p) => p.id !== this.id && Math.hypot(p.x - this.x, p.z - this.z) <= maxDist,
    );
  }

  private findNearestTree(x: number, z: number): MonkeyTreeAnchor | null {
    let best: MonkeyTreeAnchor | null = null;
    let bestD = Infinity;
    for (const t of this.allTrees) {
      const d = Math.hypot(t.x - x, t.z - z);
      if (d < bestD) {
        bestD = d;
        best = t;
      }
    }
    return best;
  }

  private startClimbUp(tree: MonkeyTreeAnchor, heightAt: TerrainHeightFn, startled: boolean): void {
    this.currentTreeId = tree.id;
    this.climbAngle = Math.atan2(this.z - tree.z, this.x - tree.x);
    const baseY = heightAt(tree.x, tree.z);
    this.climbFromY = baseY;
    this.climbToY = baseY + tree.branchY;
    this.climbProgress = 0;
    this.climbDuration = startled ? 0.95 : 1.75;
    this.onGround = false;
    this.bananaVisible = false;
    this.state = 'CLIMB';
    this.subAction = startled ? 'startled_flee' : 'none';
  }

  private startClimbDown(tree: MonkeyTreeAnchor, heightAt: TerrainHeightFn): void {
    this.currentTreeId = tree.id;
    const baseY = heightAt(tree.x, tree.z);
    this.climbFromY = baseY + tree.branchY;
    this.climbToY = baseY;
    this.climbProgress = 0;
    this.climbDuration = 1.6;
    this.bananaVisible = false;
    this.state = 'CLIMB';
    this.subAction = 'none';
  }

  private startTreeJump(destTree: MonkeyTreeAnchor, heightAt: TerrainHeightFn): void {
    const landingAngle = Math.atan2(this.z - destTree.z, this.x - destTree.x);
    const end = this.getPerchWorldPos(destTree, heightAt, landingAngle);
    this.jumpStart = { x: this.x, y: this.y, z: this.z };
    this.jumpEnd = end;
    const d = Math.hypot(end.x - this.x, end.z - this.z);
    this.jumpPeakBoost = clamp(1.2 + d * 0.16, 1.4, 3.0);
    this.jumpDuration = clamp(0.55 + d * 0.085, 0.65, 1.35);
    this.jumpProgress = 0;
    this.jumpToGround = false;
    this.jumpTargetTreeId = destTree.id;
    this.onGround = false;
    this.bananaVisible = false;
    this.state = 'JUMP';
    this.subAction = 'none';
  }

  private startVineSwing(
    vine: MonkeyVineAnchor,
    forward: boolean,
    heightAt: TerrainHeightFn,
  ): void {
    const from = this.trees.get(vine.fromTreeId);
    const to = this.trees.get(vine.toTreeId);
    if (!from || !to) return;
    this.activeVine = vine;
    this.vineForward = forward;
    this.vineStartWorldY = heightAt(from.x, from.z) + from.branchY;
    this.vineEndWorldY = heightAt(to.x, to.z) + to.branchY;
    const d = Math.hypot(to.x - from.x, to.z - from.z);
    this.vineDuration = clamp(0.95 + d * 0.1, 1.1, 2.2);
    this.vineProgress = 0;
    this.onGround = false;
    this.bananaVisible = false;
    this.state = 'SWING';
    this.subAction = 'none';
  }

  private startEatingBanana(): void {
    this.state = 'EAT';
    this.subAction = 'pick_banana';
    this.eatDuration = 5.4;
    this.timer = this.eatDuration;
    this.bananaVisible = true;
    this.bananaPeelProgress = 0;
    this.bananaEatProgress = 0;
  }
}
