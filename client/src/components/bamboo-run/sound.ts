export type BambooSoundKind =
  | 'jump'
  | 'slide'
  | 'lane'
  | 'shoot'
  | 'scroll'
  | 'shield'
  | 'stumble'
  | 'caught';

let audioCtx: AudioContext | null = null;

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
  gain.gain.linearRampToValueAtTime(gainPeak, now + 0.015);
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
        playTone(ctx, 260, 520, 0.14, 'triangle', 0.08);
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
      case 'scroll':
        playTone(ctx, 523.25, 659.25, 0.1, 'triangle', 0.08);
        playTone(ctx, 659.25, 880, 0.14, 'triangle', 0.08, 0.07);
        break;
      case 'shield':
        playTone(ctx, 440, 660, 0.18, 'sine', 0.08);
        playTone(ctx, 660, 990, 0.2, 'triangle', 0.07, 0.06);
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
