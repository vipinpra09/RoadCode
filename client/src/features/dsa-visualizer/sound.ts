import { useCallback, useEffect, useRef, useState } from 'react';
import type { VisualizerStep } from './types';

export type DsaStepAction = VisualizerStep['action'];

export interface DsaSoundPrefs {
  muted: boolean;
  volume: number;
}

export const DSA_SOUND_PREFS_STORAGE_KEY = 'roadcode-dsa-sound-prefs';
export const DEFAULT_DSA_SOUND_PREFS: DsaSoundPrefs = {
  muted: true,
  volume: 0.5,
};
export const DSA_SOUND_THROTTLE_MS = 75;

const MIN_FREQ_HZ = 40;
const MIN_GAIN = 0.0001;

type AudioContextCtor = typeof AudioContext;

interface ActiveVoice {
  osc: OscillatorNode;
  gain: GainNode;
}

interface ToneSpec {
  type: OscillatorType;
  freqStart: number;
  freqEnd?: number;
  duration: number;
  attack: number;
  peak: number;
  delay?: number;
}

const ACTION_TONES: Record<DsaStepAction, readonly ToneSpec[]> = {
  // Soft start tone
  init: [
    { type: 'sine', freqStart: 329.63, freqEnd: 392.0, duration: 0.14, attack: 0.018, peak: 0.1 },
  ],
  // Short, clean click
  compare: [
    { type: 'triangle', freqStart: 640, freqEnd: 420, duration: 0.042, attack: 0.004, peak: 0.075 },
  ],
  // Gentle ascending blip
  update: [
    { type: 'sine', freqStart: 440.0, freqEnd: 554.37, duration: 0.09, attack: 0.008, peak: 0.095 },
  ],
  // Light stack/queue ticks with distinct pitches
  push: [
    { type: 'triangle', freqStart: 493.88, freqEnd: 587.33, duration: 0.068, attack: 0.005, peak: 0.085 },
  ],
  pop: [
    { type: 'triangle', freqStart: 392.0, freqEnd: 311.13, duration: 0.068, attack: 0.005, peak: 0.08 },
  ],
  // Quick two-note movement sound
  swap: [
    { type: 'sine', freqStart: 392.0, freqEnd: 392.0, duration: 0.055, attack: 0.005, peak: 0.085, delay: 0 },
    { type: 'sine', freqStart: 523.25, freqEnd: 523.25, duration: 0.065, attack: 0.005, peak: 0.09, delay: 0.055 },
  ],
  // Subtle node-discovery chime for BFS/DFS/Dijkstra
  visit: [
    { type: 'sine', freqStart: 587.33, freqEnd: 587.33, duration: 0.17, attack: 0.01, peak: 0.085, delay: 0 },
    { type: 'sine', freqStart: 1174.66, freqEnd: 1174.66, duration: 0.12, attack: 0.008, peak: 0.022, delay: 0 },
  ],
  // Positive confirmation tone
  found: [
    { type: 'triangle', freqStart: 523.25, freqEnd: 523.25, duration: 0.1, attack: 0.008, peak: 0.09, delay: 0 },
    { type: 'sine', freqStart: 659.25, freqEnd: 659.25, duration: 0.16, attack: 0.01, peak: 0.11, delay: 0.065 },
  ],
  // Short, satisfying success sound
  done: [
    { type: 'triangle', freqStart: 523.25, freqEnd: 523.25, duration: 0.12, attack: 0.008, peak: 0.085, delay: 0 },
    { type: 'triangle', freqStart: 659.25, freqEnd: 659.25, duration: 0.13, attack: 0.008, peak: 0.095, delay: 0.065 },
    { type: 'sine', freqStart: 783.99, freqEnd: 783.99, duration: 0.24, attack: 0.012, peak: 0.11, delay: 0.13 },
  ],
};

export function clampVolume(value: number): number {
  if (!Number.isFinite(value)) return DEFAULT_DSA_SOUND_PREFS.volume;
  return Math.max(0, Math.min(1, value));
}

export function readDsaSoundPrefs(): DsaSoundPrefs {
  if (typeof window === 'undefined') return { ...DEFAULT_DSA_SOUND_PREFS };
  try {
    const raw = window.localStorage.getItem(DSA_SOUND_PREFS_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_DSA_SOUND_PREFS };
    const parsed: unknown = JSON.parse(raw);
    if (typeof parsed !== 'object' || parsed === null) {
      return { ...DEFAULT_DSA_SOUND_PREFS };
    }
    const candidate = parsed as Partial<Record<keyof DsaSoundPrefs, unknown>>;
    return {
      muted:
        typeof candidate.muted === 'boolean'
          ? candidate.muted
          : DEFAULT_DSA_SOUND_PREFS.muted,
      volume:
        typeof candidate.volume === 'number'
          ? clampVolume(candidate.volume)
          : DEFAULT_DSA_SOUND_PREFS.volume,
    };
  } catch {
    return { ...DEFAULT_DSA_SOUND_PREFS };
  }
}

export function writeDsaSoundPrefs(prefs: DsaSoundPrefs): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(
      DSA_SOUND_PREFS_STORAGE_KEY,
      JSON.stringify({
        muted: Boolean(prefs.muted),
        volume: clampVolume(prefs.volume),
      }),
    );
  } catch {
    // Ignore storage quota or privacy-mode errors
  }
}

function getDefaultAudioContextCtor(): AudioContextCtor | undefined {
  if (typeof window === 'undefined') return undefined;
  return (
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: AudioContextCtor }).webkitAudioContext
  );
}

export interface DsaSoundEngineOptions {
  initialPrefs?: DsaSoundPrefs;
  throttleMs?: number;
  now?: () => number;
  getAudioContextCtor?: () => AudioContextCtor | undefined;
}

/**
 * Lightweight, isolated Web Audio API synthesizer for DSA Visualizer step cues.
 * Lazily creates an AudioContext on user gesture, prevents overlapping voices,
 * throttles rapid bursts, and safely no-ops when audio is unavailable or suspended.
 */
export class DsaSoundEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private readonly activeVoices = new Set<ActiveVoice>();
  private muted: boolean;
  private volume: number;
  private lastPlayedAt = -Infinity;
  private readonly throttleMs: number;
  private readonly now: () => number;
  private readonly getAudioContextCtor: () => AudioContextCtor | undefined;

  constructor(options: DsaSoundEngineOptions = {}) {
    const initial = options.initialPrefs ?? DEFAULT_DSA_SOUND_PREFS;
    this.muted = Boolean(initial.muted);
    this.volume = clampVolume(initial.volume);
    this.throttleMs = Math.max(0, options.throttleMs ?? DSA_SOUND_THROTTLE_MS);
    this.now = options.now ?? (() => (typeof performance !== 'undefined' ? performance.now() : Date.now()));
    this.getAudioContextCtor = options.getAudioContextCtor ?? getDefaultAudioContextCtor;
  }

  getMuted(): boolean {
    return this.muted;
  }

  getVolume(): number {
    return this.volume;
  }

  setMuted(muted: boolean): void {
    this.muted = Boolean(muted);
    if (this.muted) {
      this.stopAll();
    }
  }

  setVolume(volume: number): void {
    this.volume = clampVolume(volume);
    if (this.volume <= 0) {
      this.stopAll();
    }
    if (this.masterGain && this.ctx) {
      try {
        this.masterGain.gain.setValueAtTime(this.volume, this.ctx.currentTime);
      } catch {
        // Ignore audio scheduling errors
      }
    }
  }

  private ensureContext(): AudioContext | null {
    if (this.ctx) return this.ctx;
    try {
      const Ctor = this.getAudioContextCtor();
      if (!Ctor) return null;
      const ctx = new Ctor();
      const masterGain = ctx.createGain();
      masterGain.gain.setValueAtTime(this.volume, ctx.currentTime);
      masterGain.connect(ctx.destination);
      this.ctx = ctx;
      this.masterGain = masterGain;
      return ctx;
    } catch {
      return null;
    }
  }

  /**
   * Creates or resumes the AudioContext. Call only from a user interaction.
   */
  unlock(): void {
    if (this.muted) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    if (ctx.state === 'suspended') {
      try {
        const result = ctx.resume();
        if (result && typeof result.catch === 'function') {
          void result.catch(() => {});
        }
      } catch {
        // Ignore resume errors in restricted environments
      }
    }
  }

  /**
   * Plays the synthesized cue for a step action.
   * Returns true if voices were scheduled, false if muted, throttled, or unavailable.
   */
  playAction(action: DsaStepAction): boolean {
    if (this.muted || this.volume <= 0) return false;
    const tones = ACTION_TONES[action];
    if (!tones || tones.length === 0) return false;

    const nowMs = this.now();
    const isTerminalCue = action === 'found' || action === 'done';
    if (!isTerminalCue && nowMs - this.lastPlayedAt < this.throttleMs) {
      return false;
    }

    const ctx = this.ensureContext();
    const masterGain = this.masterGain;
    if (!ctx || !masterGain) return false;

    if (ctx.state === 'suspended') {
      try {
        const result = ctx.resume();
        if (result && typeof result.catch === 'function') {
          void result.catch(() => {});
        }
      } catch {
        // Ignore resume errors
      }
      // Do not queue notes while suspended so they never burst later on resume.
      return false;
    }

    if (ctx.state !== 'running') {
      return false;
    }

    // Stop any ringing or scheduled voice from the previous step to prevent overlap.
    this.stopAll();
    this.lastPlayedAt = nowMs;

    const baseTime = ctx.currentTime;
    try {
      for (const spec of tones) {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        const start = baseTime + (spec.delay ?? 0);
        const attackEnd = start + Math.min(spec.attack, spec.duration * 0.5);
        const end = start + spec.duration;
        const startFreq = Math.max(MIN_FREQ_HZ, spec.freqStart);
        const endFreq = Math.max(MIN_FREQ_HZ, spec.freqEnd ?? spec.freqStart);

        osc.type = spec.type;
        osc.frequency.setValueAtTime(startFreq, start);
        if (endFreq !== startFreq) {
          osc.frequency.exponentialRampToValueAtTime(endFreq, end);
        }

        gain.gain.setValueAtTime(MIN_GAIN, start);
        gain.gain.linearRampToValueAtTime(spec.peak, attackEnd);
        gain.gain.exponentialRampToValueAtTime(MIN_GAIN, end);

        osc.connect(gain);
        gain.connect(masterGain);

        const voice: ActiveVoice = { osc, gain };
        this.activeVoices.add(voice);
        osc.onended = () => {
          this.activeVoices.delete(voice);
          try {
            osc.disconnect();
            gain.disconnect();
          } catch {
            // Already disconnected
          }
        };

        osc.start(start);
        osc.stop(end + 0.015);
      }
      return true;
    } catch {
      this.stopAll();
      return false;
    }
  }

  stopAll(): void {
    if (this.activeVoices.size === 0) return;
    const now = this.ctx?.currentTime ?? 0;
    for (const voice of this.activeVoices) {
      voice.osc.onended = null;
      try {
        voice.gain.gain.cancelScheduledValues(now);
        voice.gain.gain.setValueAtTime(MIN_GAIN, now);
      } catch {
        // Ignore envelope cleanup errors
      }
      try {
        voice.osc.stop(now);
      } catch {
        // Oscillator may already have stopped or not yet started
      }
      try {
        voice.osc.disconnect();
        voice.gain.disconnect();
      } catch {
        // Already disconnected
      }
    }
    this.activeVoices.clear();
  }

  dispose(): void {
    this.stopAll();
    const ctx = this.ctx;
    const masterGain = this.masterGain;
    this.ctx = null;
    this.masterGain = null;
    if (masterGain) {
      try {
        masterGain.disconnect();
      } catch {
        // Already disconnected
      }
    }
    if (ctx && typeof ctx.close === 'function' && ctx.state !== 'closed') {
      try {
        const result = ctx.close();
        if (result && typeof result.catch === 'function') {
          void result.catch(() => {});
        }
      } catch {
        // Ignore close errors
      }
    }
  }
}

export interface UseDsaSoundResult {
  muted: boolean;
  volume: number;
  toggleMute: () => void;
  setVolume: (next: number) => void;
  unlock: () => void;
  playAction: (action: DsaStepAction) => void;
  stopAll: () => void;
}

/**
 * Manages persisted mute/volume preferences and an isolated DsaSoundEngine lifecycle.
 * Defaults to muted; never initializes Web Audio during render or hydration.
 */
export function useDsaSound(): UseDsaSoundResult {
  const [prefs, setPrefs] = useState<DsaSoundPrefs>(readDsaSoundPrefs);
  const prefsRef = useRef<DsaSoundPrefs>(prefs);
  prefsRef.current = prefs;
  const engineRef = useRef<DsaSoundEngine | null>(null);

  const getEngine = useCallback(() => {
    if (!engineRef.current) {
      engineRef.current = new DsaSoundEngine({ initialPrefs: prefsRef.current });
    }
    return engineRef.current;
  }, []);

  useEffect(() => {
    return () => {
      engineRef.current?.dispose();
    };
  }, []);

  const toggleMute = useCallback(() => {
    const prev = prefsRef.current;
    const next: DsaSoundPrefs = { ...prev, muted: !prev.muted };
    prefsRef.current = next;
    setPrefs(next);
    writeDsaSoundPrefs(next);
    const engine = getEngine();
    engine.setMuted(next.muted);
    if (!next.muted) {
      engine.setVolume(next.volume);
      engine.unlock();
    }
  }, [getEngine]);

  const setVolume = useCallback((rawVolume: number) => {
    const volume = clampVolume(rawVolume);
    const next: DsaSoundPrefs = { ...prefsRef.current, volume };
    prefsRef.current = next;
    setPrefs(next);
    writeDsaSoundPrefs(next);
    const engine = engineRef.current;
    if (engine) {
      engine.setVolume(volume);
    }
  }, []);

  const unlock = useCallback(() => {
    const current = prefsRef.current;
    if (current.muted) return;
    const engine = getEngine();
    engine.setMuted(current.muted);
    engine.setVolume(current.volume);
    engine.unlock();
  }, [getEngine]);

  const playAction = useCallback(
    (action: DsaStepAction) => {
      const current = prefsRef.current;
      if (current.muted || current.volume <= 0) return;
      const engine = getEngine();
      engine.setMuted(current.muted);
      engine.setVolume(current.volume);
      engine.playAction(action);
    },
    [getEngine],
  );

  const stopAll = useCallback(() => {
    engineRef.current?.stopAll();
  }, []);

  return {
    muted: prefs.muted,
    volume: prefs.volume,
    toggleMute,
    setVolume,
    unlock,
    playAction,
    stopAll,
  };
}
