import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  clampVolume,
  DEFAULT_DSA_SOUND_PREFS,
  DSA_SOUND_PREFS_STORAGE_KEY,
  DsaSoundEngine,
  readDsaSoundPrefs,
  writeDsaSoundPrefs,
  type DsaStepAction,
} from './sound';

const ALL_ACTIONS: DsaStepAction[] = [
  'init',
  'compare',
  'update',
  'push',
  'pop',
  'swap',
  'visit',
  'found',
  'done',
];

interface RecordedOscillator {
  type: OscillatorType;
  startFreq: number;
  endFreq: number;
  startTime: number;
  stopTime: number;
  stopped: boolean;
  disconnected: boolean;
  onended: (() => void) | null;
}

class FakeGainParam {
  value = 1;
  events: Array<{ method: string; value: number; time: number }> = [];
  setValueAtTime(value: number, time: number) {
    this.value = value;
    this.events.push({ method: 'set', value, time });
  }
  linearRampToValueAtTime(value: number, time: number) {
    this.value = value;
    this.events.push({ method: 'linear', value, time });
  }
  exponentialRampToValueAtTime(value: number, time: number) {
    this.value = value;
    this.events.push({ method: 'exp', value, time });
  }
  cancelScheduledValues(time: number) {
    this.events.push({ method: 'cancel', value: this.value, time });
  }
}

class FakeAudioContext {
  static instances: FakeAudioContext[] = [];
  static initialState: AudioContextState = 'running';

  state: AudioContextState = FakeAudioContext.initialState;
  currentTime = 1.0;
  destination = {};
  oscillators: RecordedOscillator[] = [];
  masterGains: FakeGainParam[] = [];
  resumeCalls = 0;
  closeCalls = 0;

  constructor() {
    FakeAudioContext.instances.push(this);
  }

  createGain() {
    const param = new FakeGainParam();
    const isMaster = this.masterGains.length === 0;
    if (isMaster) this.masterGains.push(param);
    return {
      gain: param,
      connect: vi.fn(),
      disconnect: vi.fn(),
    } as unknown as GainNode;
  }

  createOscillator() {
    const rec: RecordedOscillator = {
      type: 'sine',
      startFreq: 0,
      endFreq: 0,
      startTime: 0,
      stopTime: 0,
      stopped: false,
      disconnected: false,
      onended: null,
    };
    this.oscillators.push(rec);

    const node = {
      get type() {
        return rec.type;
      },
      set type(v: OscillatorType) {
        rec.type = v;
      },
      frequency: {
        setValueAtTime: (val: number) => {
          rec.startFreq = val;
          rec.endFreq = val;
        },
        exponentialRampToValueAtTime: (val: number) => {
          rec.endFreq = val;
        },
      },
      connect: vi.fn(),
      disconnect: vi.fn(() => {
        rec.disconnected = true;
      }),
      start: (when: number) => {
        rec.startTime = when;
      },
      stop: (when?: number) => {
        rec.stopTime = when ?? this.currentTime;
        rec.stopped = true;
      },
      get onended() {
        return rec.onended;
      },
      set onended(fn: (() => void) | null) {
        rec.onended = fn;
      },
    };
    return node as unknown as OscillatorNode;
  }

  resume() {
    this.resumeCalls += 1;
    if (this.state === 'suspended') {
      this.state = 'running';
    }
    return Promise.resolve();
  }

  close() {
    this.closeCalls += 1;
    this.state = 'closed';
    return Promise.resolve();
  }
}

describe('DSA Visualizer sound engine', () => {
  beforeEach(() => {
    window.localStorage.clear();
    FakeAudioContext.instances = [];
    FakeAudioContext.initialState = 'running';
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('defaults to muted with 0.5 volume and validates persisted preferences', () => {
    expect(readDsaSoundPrefs()).toEqual(DEFAULT_DSA_SOUND_PREFS);
    expect(readDsaSoundPrefs().muted).toBe(true);

    writeDsaSoundPrefs({ muted: false, volume: 0.75 });
    expect(readDsaSoundPrefs()).toEqual({ muted: false, volume: 0.75 });

    // Clamps out-of-range volume
    writeDsaSoundPrefs({ muted: false, volume: 2.5 });
    expect(readDsaSoundPrefs()).toEqual({ muted: false, volume: 1 });
    expect(clampVolume(-0.4)).toBe(0);
    expect(clampVolume(Number.NaN)).toBe(DEFAULT_DSA_SOUND_PREFS.volume);

    // Recovers from malformed JSON
    window.localStorage.setItem(DSA_SOUND_PREFS_STORAGE_KEY, '{bad-json');
    expect(readDsaSoundPrefs()).toEqual(DEFAULT_DSA_SOUND_PREFS);

    // Recovers from wrong field types
    window.localStorage.setItem(
      DSA_SOUND_PREFS_STORAGE_KEY,
      JSON.stringify({ muted: 'nope', volume: 'loud' }),
    );
    expect(readDsaSoundPrefs()).toEqual(DEFAULT_DSA_SOUND_PREFS);
  });

  it('never creates an AudioContext while muted or before user action', () => {
    const engine = new DsaSoundEngine({
      getAudioContextCtor: () => FakeAudioContext as unknown as typeof AudioContext,
    });

    engine.unlock();
    expect(engine.playAction('compare')).toBe(false);
    expect(FakeAudioContext.instances).toHaveLength(0);
  });

  it('produces distinct synthesized signatures for every step action', () => {
    let clock = 0;
    const engine = new DsaSoundEngine({
      initialPrefs: { muted: false, volume: 0.5 },
      now: () => clock,
      getAudioContextCtor: () => FakeAudioContext as unknown as typeof AudioContext,
    });

    const signatures = new Map<DsaStepAction, string>();
    for (const action of ALL_ACTIONS) {
      clock += 200;
      const ctxBefore = FakeAudioContext.instances[0]?.oscillators.length ?? 0;
      expect(engine.playAction(action)).toBe(true);
      const ctx = FakeAudioContext.instances[0];
      const created = ctx.oscillators.slice(ctxBefore);
      expect(created.length).toBeGreaterThanOrEqual(1);
      const sig = created
        .map((o) => `${o.type}:${o.startFreq}->${o.endFreq}`)
        .join('|');
      signatures.set(action, sig);
    }

    // All 9 actions must have unique signatures
    expect(new Set(signatures.values()).size).toBe(ALL_ACTIONS.length);

    // Spot-check push vs pop pitch contrast & multi-note motifs
    const pushFreq = Number(signatures.get('push')!.split(':')[1].split('->')[0]);
    const popFreq = Number(signatures.get('pop')!.split(':')[1].split('->')[0]);
    expect(pushFreq).toBeGreaterThan(popFreq);
    expect(signatures.get('swap')!.split('|')).toHaveLength(2);
    expect(signatures.get('visit')!.split('|')).toHaveLength(2);
    expect(signatures.get('found')!.split('|')).toHaveLength(2);
    expect(signatures.get('done')!.split('|')).toHaveLength(3);
  });

  it('throttles rapid step sounds and prevents overlapping voices', () => {
    let clock = 100;
    const engine = new DsaSoundEngine({
      initialPrefs: { muted: false, volume: 0.6 },
      throttleMs: 75,
      now: () => clock,
      getAudioContextCtor: () => FakeAudioContext as unknown as typeof AudioContext,
    });

    expect(engine.playAction('compare')).toBe(true);
    const firstOsc = FakeAudioContext.instances[0].oscillators[0];

    // Inside throttle window -> suppressed
    clock += 20;
    expect(engine.playAction('compare')).toBe(false);
    expect(FakeAudioContext.instances[0].oscillators).toHaveLength(1);

    // Outside throttle window -> stops previous voice before playing new one
    clock += 80;
    expect(engine.playAction('update')).toBe(true);
    expect(firstOsc.disconnected).toBe(true);
    expect(FakeAudioContext.instances[0].oscillators).toHaveLength(2);

    // Terminal cue ('done') preempts even within throttle window without overlap
    const secondOsc = FakeAudioContext.instances[0].oscillators[1];
    clock += 10;
    expect(engine.playAction('done')).toBe(true);
    expect(secondOsc.disconnected).toBe(true);
  });

  it('stops all pending notes on stopAll, mute, volume=0, and dispose', () => {
    let clock = 0;
    const engine = new DsaSoundEngine({
      initialPrefs: { muted: false, volume: 0.5 },
      now: () => clock,
      getAudioContextCtor: () => FakeAudioContext as unknown as typeof AudioContext,
    });

    // Multi-note 'done' schedules 3 oscillators
    expect(engine.playAction('done')).toBe(true);
    const ctx = FakeAudioContext.instances[0];
    expect(ctx.oscillators).toHaveLength(3);

    engine.stopAll();
    expect(ctx.oscillators.every((o) => o.stopped && o.disconnected)).toBe(true);

    // Muting stops active sound and blocks further playback
    clock += 200;
    expect(engine.playAction('visit')).toBe(true);
    const visitOscs = ctx.oscillators.slice(3);
    engine.setMuted(true);
    expect(visitOscs.every((o) => o.disconnected)).toBe(true);
    clock += 200;
    expect(engine.playAction('visit')).toBe(false);

    // Unmuting and setting volume to 0 produces silence
    engine.setMuted(false);
    engine.setVolume(0);
    expect(ctx.masterGains[0].value).toBe(0);
    clock += 200;
    expect(engine.playAction('init')).toBe(false);

    // Dispose closes AudioContext
    engine.dispose();
    expect(ctx.closeCalls).toBe(1);
  });

  it('handles suspended and unavailable AudioContext gracefully', () => {
    // Unavailable AudioContext
    const noAudioEngine = new DsaSoundEngine({
      initialPrefs: { muted: false, volume: 0.5 },
      getAudioContextCtor: () => undefined,
    });
    expect(() => noAudioEngine.unlock()).not.toThrow();
    expect(noAudioEngine.playAction('init')).toBe(false);

    // Throwing AudioContext constructor
    const throwingEngine = new DsaSoundEngine({
      initialPrefs: { muted: false, volume: 0.5 },
      getAudioContextCtor: () => {
        throw new Error('blocked');
      },
    });
    expect(() => throwingEngine.unlock()).not.toThrow();
    expect(throwingEngine.playAction('init')).toBe(false);

    // Suspended AudioContext triggers resume and does not queue notes while suspended
    FakeAudioContext.initialState = 'suspended';
    const suspendedEngine = new DsaSoundEngine({
      initialPrefs: { muted: false, volume: 0.5 },
      now: () => 500,
      getAudioContextCtor: () => FakeAudioContext as unknown as typeof AudioContext,
    });
    expect(suspendedEngine.playAction('visit')).toBe(false);
    const ctx = FakeAudioContext.instances[0];
    expect(ctx.resumeCalls).toBe(1);
    expect(ctx.oscillators).toHaveLength(0);

    // Once resumed to running, subsequent steps play cleanly
    expect(suspendedEngine.playAction('visit')).toBe(true);
    expect(ctx.oscillators.length).toBeGreaterThanOrEqual(1);
  });
});
