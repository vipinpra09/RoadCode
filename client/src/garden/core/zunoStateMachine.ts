import { SeededRng } from './random';
import type {
  GardenAreaId,
  TimeOfDayPreset,
  WeatherKind,
  ZunoCommandMode,
  ZunoEmotion,
  ZunoInteractionAction,
  ZunoState,
} from './types';

export interface ZunoDecisionInput {
  dt: number;
  distanceToPlayer: number;
  playerSpeed: number;
  playerSprinting: boolean;
  playerIdleSeconds: number;
  playerJustJumped: boolean;
  currentArea: GardenAreaId;
  areaJustChanged: boolean;
  timeOfDay: TimeOfDayPreset;
  weather: WeatherKind;
  commandMode: ZunoCommandMode;
  happiness: number;
  hunger: number;
  bond: number;
  hasNearbyInterest: boolean;
  playerReturnedAfterAway: boolean;
}

export interface ZunoBrainSnapshot {
  state: ZunoState;
  emotion: ZunoEmotion;
  actionTimer: number;
  emotionTimer: number;
  cooldownIdleSit: number;
  cooldownExplore: number;
  cooldownReact: number;
  isOneShotLocked: boolean;
  wanderTargetOffset: { x: number; z: number };
}

/**
 * Pure, testable finite state machine governing Zuno the Pet Panda.
 * Handles all 12 states, 6 emotions, cooldowns, and environmental personality reactions.
 */
export class ZunoStateMachine {
  state: ZunoState = 'IDLE';
  emotion: ZunoEmotion = 'happy';
  private actionTimer = 0;
  private emotionTimer = 0;
  private decisionCooldown = 0;
  private idleSitCooldown = 6;
  private exploreCooldown = 9;
  private reactCooldown = 2.5;
  private isLocked = false;
  private wanderOffset = { x: 0, z: 0 };
  private readonly rng: SeededRng;

  constructor(seed = 8842) {
    this.rng = new SeededRng(seed);
  }

  get locked(): boolean {
    return this.isLocked;
  }

  get wanderTargetOffset(): { x: number; z: number } {
    return this.wanderOffset;
  }

  setEmotion(emotion: ZunoEmotion, duration = 3.5): void {
    this.emotion = emotion;
    this.emotionTimer = duration;
  }

  /** Trigger a one-shot celebration/reaction without breaking follow recovery. */
  triggerReaction(emotion: ZunoEmotion, duration = 1.65): boolean {
    if (this.isLocked) return false;
    this.state = 'REACT';
    this.actionTimer = duration;
    this.isLocked = true;
    this.setEmotion(emotion, Math.max(duration + 1.8, 3.2));
    this.reactCooldown = 3.0;
    return true;
  }

  /** Handles player interaction commands. Rejects conflicting simultaneous actions. */
  triggerInteraction(action: ZunoInteractionAction, hasBamboo: boolean): { accepted: boolean; feedback: string } {
    if (action === 'follow') {
      this.isLocked = false;
      this.actionTimer = 0;
      this.state = 'FOLLOW';
      this.setEmotion('excited', 2.4);
      return { accepted: true, feedback: 'Zuno happily follows you!' };
    }
    if (action === 'call') {
      this.isLocked = false;
      this.actionTimer = 0;
      this.state = 'RUN';
      this.setEmotion('excited', 3.0);
      return { accepted: true, feedback: 'Zuno bounds right over!' };
    }
    if (action === 'sit') {
      this.isLocked = false;
      this.actionTimer = 0;
      this.state = 'SIT';
      this.setEmotion('curious', 3.2);
      return { accepted: true, feedback: 'Zuno sits peacefully.' };
    }

    if (this.isLocked) {
      return { accepted: false, feedback: 'Zuno is busy right now.' };
    }

    if (action === 'pet') {
      this.state = 'INTERACT';
      this.actionTimer = 2.0;
      this.isLocked = true;
      this.setEmotion('happy', 4.5);
      return { accepted: true, feedback: 'Zuno purrs and wiggles happily!' };
    }

    if (action === 'play') {
      this.state = 'PLAY';
      this.actionTimer = 2.6;
      this.isLocked = true;
      this.setEmotion('excited', 4.2);
      return { accepted: true, feedback: 'Zuno does a joyful little tumble!' };
    }

    if (action === 'feed') {
      if (!hasBamboo) {
        this.setEmotion('hungry', 3.5);
        return { accepted: false, feedback: 'Find fresh bamboo in the garden to feed Zuno!' };
      }
      this.state = 'EAT';
      this.actionTimer = 2.8;
      this.isLocked = true;
      this.setEmotion('happy', 5.5);
      return { accepted: true, feedback: 'Zuno munches the bamboo happily!' };
    }

    return { accepted: false, feedback: '' };
  }

  /** Step FSM timers & pick next state on a controlled decision cadence. */
  update(input: ZunoDecisionInput): ZunoState {
    const dt = Math.min(input.dt, 0.1);
    this.idleSitCooldown = Math.max(0, this.idleSitCooldown - dt);
    this.exploreCooldown = Math.max(0, this.exploreCooldown - dt);
    this.reactCooldown = Math.max(0, this.reactCooldown - dt);

    if (this.emotionTimer > 0) {
      this.emotionTimer -= dt;
      if (this.emotionTimer <= 0) {
        this.emotion = this.pickAmbientEmotion(input);
      }
    } else {
      this.emotion = this.pickAmbientEmotion(input);
    }

    // Active one-shot animation timer
    if (this.actionTimer > 0) {
      this.actionTimer -= dt;
      // Always break out if player sprints far away so Zuno never lags behind
      if (input.distanceToPlayer > 14 && this.isLocked) {
        this.actionTimer = 0;
        this.isLocked = false;
      } else if (this.actionTimer > 0) {
        return this.state;
      } else {
        this.isLocked = false;
        this.state = 'IDLE';
      }
    }

    // Excited reaction when player returns after leaving Zuno behind
    if (input.playerReturnedAfterAway && this.reactCooldown <= 0) {
      this.triggerReaction('excited', 1.45);
      return this.state;
    }

    // Stay sitting when commanded (unless player moves super far away)
    if (input.commandMode === 'sit' && input.distanceToPlayer < 22) {
      if (input.timeOfDay === 'night' && input.playerIdleSeconds > 8) {
        this.state = 'SLEEP';
        this.emotion = 'sleepy';
      } else {
        this.state = 'SIT';
      }
      return this.state;
    }

    // Immediate jump/area-discovery playful reactions when nearby
    if (input.areaJustChanged && input.distanceToPlayer < 10 && this.reactCooldown <= 0) {
      this.triggerReaction('curious', 1.35);
      return this.state;
    }
    if (input.playerJustJumped && input.distanceToPlayer < 6.5 && this.reactCooldown <= 0) {
      if (this.rng.chance(0.45)) {
        this.triggerReaction('surprised', 0.95);
        return this.state;
      }
    }

    // Priority 1: Follow the player if beyond comfort distance
    const dist = input.distanceToPlayer;
    if (dist > 10.5 || (input.playerSprinting && dist > 4.2)) {
      this.state = 'SPRINT';
      return this.state;
    }
    if (dist > 6.2 || (input.playerSpeed > 5.0 && dist > 3.6)) {
      this.state = 'RUN';
      return this.state;
    }
    if (dist > 3.6) {
      this.state = input.playerSpeed > 1.2 ? 'WALK' : 'FOLLOW';
      return this.state;
    }

    // Priority 2: Controlled decision interval for calm/idle personality behaviors
    this.decisionCooldown -= dt;
    if (this.decisionCooldown > 0) {
      return this.state;
    }
    this.decisionCooldown = 0.35 + this.rng.next() * 0.4;

    if (input.playerSpeed > 0.6 && dist > 2.6) {
      this.state = 'WALK';
      return this.state;
    }

    // Nighttime sleepy personality
    if (input.timeOfDay === 'night' && input.playerIdleSeconds > 9) {
      this.state = 'SLEEP';
      this.setEmotion('sleepy', 6.0);
      this.actionTimer = 5.5 + this.rng.next() * 4.5;
      return this.state;
    }

    // Rain curiosity
    if (input.weather === 'rain' && input.playerIdleSeconds > 3.5 && this.rng.chance(0.28)) {
      this.state = 'IDLE';
      this.setEmotion('surprised', 3.0);
      return this.state;
    }

    // Occasional nearby exploration of flowers/ponds/bamboo
    if (
      input.playerIdleSeconds > 4.0 &&
      this.exploreCooldown <= 0 &&
      (input.hasNearbyInterest || input.currentArea === 'bamboo' || input.currentArea === 'waterfall') &&
      this.rng.chance(0.32)
    ) {
      const ang = this.rng.range(0, Math.PI * 2);
      const rad = this.rng.range(1.8, 3.6);
      this.wanderOffset = { x: Math.cos(ang) * rad, z: Math.sin(ang) * rad };
      this.state = 'EXPLORE';
      this.actionTimer = 3.2 + this.rng.next() * 2.2;
      this.exploreCooldown = 11;
      this.setEmotion('curious', 3.5);
      return this.state;
    }

    // Sit after player stands still for a while
    if (input.playerIdleSeconds > 6.5 && this.idleSitCooldown <= 0) {
      this.state = input.timeOfDay === 'night' ? 'SLEEP' : 'SIT';
      this.actionTimer = 4.5 + this.rng.next() * 4.0;
      this.idleSitCooldown = 12;
      if (this.state === 'SLEEP') this.setEmotion('sleepy', 5.0);
      return this.state;
    }

    // Keep playful/idle rhythm lively without flicker
    if (this.state === 'WALK' || this.state === 'RUN' || this.state === 'SPRINT' || this.state === 'FOLLOW') {
      this.state = 'IDLE';
    }
    return this.state;
  }

  private pickAmbientEmotion(input: ZunoDecisionInput): ZunoEmotion {
    if (input.hunger < 30) return 'hungry';
    if (input.timeOfDay === 'night') return 'sleepy';
    if (input.currentArea === 'bamboo') return 'excited';
    if (input.weather === 'rain') return 'curious';
    if (input.happiness >= 75) return 'happy';
    return 'curious';
  }

  snapshot(): ZunoBrainSnapshot {
    return {
      state: this.state,
      emotion: this.emotion,
      actionTimer: this.actionTimer,
      emotionTimer: this.emotionTimer,
      cooldownIdleSit: this.idleSitCooldown,
      cooldownExplore: this.exploreCooldown,
      cooldownReact: this.reactCooldown,
      isOneShotLocked: this.isLocked,
      wanderTargetOffset: { ...this.wanderOffset },
    };
  }
}
