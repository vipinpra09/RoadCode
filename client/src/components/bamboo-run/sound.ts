export type BambooSoundKind =
  | 'jump'
  | 'land'
  | 'slide'
  | 'lane'
  | 'shoot'
  | 'golden_bamboo'
  | 'scroll'
  | 'shield'
  | 'powerup'
  | 'stumble'
  | 'caught'
  | 'milestone'
  | 'achievement'
  | 'revive';

let audioCtx: AudioContext | null = null;
let ambienceGain: GainNode | null = null;
let ambienceSource: AudioBufferSourceNode | null = null;

function getCtx(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const Ctor =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctor) return null;
  if (!audioCtx) {
    audioCtx = new Ctor();
  }
  if (audioCtx.state === 'suspended') {
    void audioCtx.resume().catch(() => {});
  }
  return audioCtx;
}

function playTone(
  ctx: AudioContext,
  freqStart: number,
  freqEnd: number,
  duration: number,
  type: OscillatorType,
  gainPeak: number,
  delay = 0,
) {
  const now = ctx.currentTime + delay;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freqStart, now);
  osc.frequency.exponentialRampToValueAtTime(Math.max(40, freqEnd), now + duration);

  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.linearRampToValueAtTime(gainPeak, now + 0.014);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(now);
  osc.stop(now + duration + 0.02);
}

/**
 * Lightweight procedural Web Audio chimes for Bamboo Run (zero audio asset downloads).
 */
export function playBambooRunSound(kind: BambooSoundKind, muted: boolean): void {
  if (muted) return;
  try {
    const ctx = getCtx();
    if (!ctx) return;
    switch (kind) {
      case 'jump':
        playTone(ctx, 260, 540, 0.14, 'triangle', 0.08);
        break;
      case 'land':
        playTone(ctx, 130, 72, 0.09, 'sine', 0.06);
        break;
      case 'slide':
        playTone(ctx, 280, 140, 0.13, 'sine', 0.07);
        break;
      case 'lane':
        playTone(ctx, 340, 420, 0.06, 'sine', 0.04);
        break;
      case 'shoot':
        playTone(ctx, 560, 780, 0.09, 'sine', 0.07);
        break;
      case 'golden_bamboo':
        playTone(ctx, 660, 880, 0.1, 'triangle', 0.08);
        playTone(ctx, 880, 1175, 0.14, 'sine', 0.07, 0.05);
        break;
      case 'scroll':
        playTone(ctx, 523.25, 659.25, 0.1, 'triangle', 0.08);
        playTone(ctx, 659.25, 880, 0.14, 'triangle', 0.08, 0.07);
        break;
      case 'shield':
      case 'powerup':
        playTone(ctx, 440, 660, 0.16, 'sine', 0.08);
        playTone(ctx, 660, 990, 0.19, 'triangle', 0.07, 0.06);
        break;
      case 'revive':
        playTone(ctx, 392, 523.25, 0.14, 'triangle', 0.09);
        playTone(ctx, 523.25, 783.99, 0.22, 'sine', 0.09, 0.09);
        break;
      case 'milestone':
        playTone(ctx, 587.33, 783.99, 0.12, 'triangle', 0.07);
        playTone(ctx, 783.99, 1046.5, 0.18, 'triangle', 0.07, 0.08);
        break;
      case 'achievement':
        playTone(ctx, 523.25, 659.25, 0.1, 'sine', 0.08);
        playTone(ctx, 659.25, 783.99, 0.1, 'sine', 0.08, 0.07);
        playTone(ctx, 783.99, 1046.5, 0.2, 'triangle', 0.09, 0.14);
        break;
      case 'stumble':
        playTone(ctx, 190, 90, 0.22, 'sawtooth', 0.09);
        break;
      case 'caught':
        playTone(ctx, 300, 140, 0.22, 'sawtooth', 0.08);
        playTone(ctx, 210, 95, 0.28, 'triangle', 0.09, 0.14);
        break;
    }
  } catch {
    // Ignore audio errors on restricted devices
  }
}

/**
 * Starts subtle filtered forest-breeze ambience (only after user interaction).
 */
export function setBambooAmbienceActive(active: boolean): void {
  try {
    if (!active) {
      if (ambienceGain && audioCtx) {
        ambienceGain.gain.setTargetAtTime(0.0001, audioCtx.currentTime, 0.12);
      }
      return;
    }
    const ctx = getCtx();
    if (!ctx) return;

    if (!ambienceSource) {
      const bufferSize = ctx.sampleRate * 2;
      const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
      const data = buffer.getChannelData(0);
      let lastOut = 0;
      for (let i = 0; i < bufferSize; i++) {
        const white = Math.random() * 2 - 1;
        data[i] = (lastOut + 0.02 * white) / 1.02;
        lastOut = data[i];
      }
      const source = ctx.createBufferSource();
      source.buffer = buffer;
      source.loop = true;

      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 380;

      const gain = ctx.createGain();
      gain.gain.value = 0.0001;

      source.connect(filter);
      filter.connect(gain);
      gain.connect(ctx.destination);
      source.start();

      ambienceSource = source;
      ambienceGain = gain;
    }

    ambienceGain?.gain.setTargetAtTime(0.028, ctx.currentTime, 0.25);
  } catch {
    // Ignore restricted audio environments
  }
}

export function stopBambooAmbience(): void {
  try {
    if (ambienceSource) {
      ambienceSource.stop();
      ambienceSource.disconnect();
      ambienceSource = null;
    }
    if (ambienceGain) {
      ambienceGain.disconnect();
      ambienceGain = null;
    }
  } catch {
    // ignore cleanup errors
  }
}
