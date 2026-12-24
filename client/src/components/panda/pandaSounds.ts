import type { PandaMoodState } from './types';

type AudioContextCtor = typeof AudioContext;

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const ctor =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: AudioContextCtor }).webkitAudioContext;
  if (!ctor) return null;
  try {
    return new ctor();
  } catch {
    return null;
  }
}

function playToneSequence(notes: Array<{ freq: number; delay: number; duration: number; gain?: number }>) {
  const ctx = getAudioContext();
  if (!ctx) return;

  const now = ctx.currentTime;
  for (const note of notes) {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(note.freq, now + note.delay);
    const peak = note.gain ?? 0.05;
    gain.gain.setValueAtTime(0.0001, now + note.delay);
    gain.gain.exponentialRampToValueAtTime(peak, now + note.delay + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + note.delay + note.duration);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now + note.delay);
    osc.stop(now + note.delay + note.duration + 0.02);
  }

  window.setTimeout(() => {
    void ctx.close().catch(() => undefined);
  }, 1400);
}

/** Plays a very gentle, nature-inspired chime for major panda mood changes. */
export function playPandaSound(state: PandaMoodState, soundEnabled: boolean): void {
  if (!soundEnabled) return;

  switch (state) {
    case 'HAPPY':
    case 'EXCITED':
      playToneSequence([
        { freq: 523.25, delay: 0, duration: 0.16, gain: 0.04 },
        { freq: 659.25, delay: 0.09, duration: 0.22, gain: 0.045 },
      ]);
      break;
    case 'CELEBRATING':
      playToneSequence([
        { freq: 523.25, delay: 0, duration: 0.16, gain: 0.045 },
        { freq: 659.25, delay: 0.08, duration: 0.16, gain: 0.045 },
        { freq: 783.99, delay: 0.16, duration: 0.18, gain: 0.05 },
        { freq: 1046.5, delay: 0.26, duration: 0.34, gain: 0.05 },
      ]);
      break;
    case 'WAKING_UP':
      playToneSequence([{ freq: 440, delay: 0, duration: 0.18, gain: 0.025 }]);
      break;
    case 'ENCOURAGING':
      playToneSequence([
        { freq: 392, delay: 0, duration: 0.2, gain: 0.03 },
        { freq: 440, delay: 0.14, duration: 0.25, gain: 0.03 },
      ]);
      break;
    default:
      break;
  }
}
