import type { WeatherKind } from '../core/types';

/**
 * Lightweight Web Audio synthesizer for Roadcode Garden 2.0.
 * Zero external MP3 downloads required — all sounds are gentle, subtle, and optional.
 */
export class GardenAudio {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private rainGain: GainNode | null = null;
  private rainSource: AudioBufferSourceNode | null = null;
  private breezeGain: GainNode | null = null;
  private breezeSource: AudioBufferSourceNode | null = null;
  private muted = false;
  private volume = 0.6;
  private active = false;
  private lastFootstep = 0;

  private ensureContext(): AudioContext | null {
    if (this.muted || this.volume <= 0.01) return null;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.volume * 0.45;
      this.masterGain.connect(this.ctx.destination);
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume().catch(() => undefined);
    }
    return this.ctx;
  }

  configure(muted: boolean, volume: number): void {
    this.muted = muted;
    this.volume = Math.max(0, Math.min(1, volume));
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(
        this.muted ? 0 : this.volume * 0.45,
        this.ctx.currentTime,
        0.08,
      );
    }
  }

  setAmbience(weather: WeatherKind, playing: boolean): void {
    this.active = playing;
    if (!playing || this.muted) {
      if (this.rainGain && this.ctx) {
        this.rainGain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.2);
      }
      if (this.breezeGain && this.ctx) {
        this.breezeGain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.25);
      }
      return;
    }

    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;

    if (!this.breezeSource) {
      const buf = this.createNoiseBuffer(ctx, 2.5);
      const breezeSrc = ctx.createBufferSource();
      breezeSrc.buffer = buf;
      breezeSrc.loop = true;
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 340;
      const g = ctx.createGain();
      g.gain.value = 0;
      breezeSrc.connect(filter).connect(g).connect(this.masterGain);
      breezeSrc.start();
      this.breezeSource = breezeSrc;
      this.breezeGain = g;

      const rainSrc = ctx.createBufferSource();
      rainSrc.buffer = this.createNoiseBuffer(ctx, 2.0);
      rainSrc.loop = true;
      const rainFilter = ctx.createBiquadFilter();
      rainFilter.type = 'bandpass';
      rainFilter.frequency.value = 1850;
      rainFilter.Q.value = 0.7;
      const rg = ctx.createGain();
      rg.gain.value = 0;
      rainSrc.connect(rainFilter).connect(rg).connect(this.masterGain);
      rainSrc.start();
      this.rainSource = rainSrc;
      this.rainGain = rg;
    }

    const now = ctx.currentTime;
    this.breezeGain?.gain.setTargetAtTime(weather === 'rain' ? 0.04 : 0.06, now, 0.4);
    this.rainGain?.gain.setTargetAtTime(weather === 'rain' ? 0.16 : 0, now, 0.35);
  }

  private createNoiseBuffer(ctx: AudioContext, seconds: number): AudioBuffer {
    const length = Math.floor(ctx.sampleRate * seconds);
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    let last = 0;
    for (let i = 0; i < length; i++) {
      const white = Math.random() * 2 - 1;
      last = (last + 0.04 * white) / 1.04;
      data[i] = last * 3.2;
    }
    return buffer;
  }

  playFootstep(sprinting: boolean): void {
    const nowMs = performance.now();
    const minInterval = sprinting ? 235 : 360;
    if (nowMs - this.lastFootstep < minInterval) return;
    this.lastFootstep = nowMs;

    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;
    const t = ctx.currentTime;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'triangle';
    const base = 115 + Math.random() * 28;
    osc.frequency.setValueAtTime(base, t);
    osc.frequency.exponentialRampToValueAtTime(52, t + 0.055);
    g.gain.setValueAtTime(sprinting ? 0.06 : 0.04, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.06);
    osc.connect(g).connect(this.masterGain);
    osc.start(t);
    osc.stop(t + 0.065);
  }

  playJump(): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;
    const t = ctx.currentTime;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(220, t);
    osc.frequency.exponentialRampToValueAtTime(430, t + 0.13);
    g.gain.setValueAtTime(0.11, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.16);
    osc.connect(g).connect(this.masterGain);
    osc.start(t);
    osc.stop(t + 0.17);
  }

  playCollect(rare = false): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;
    const t = ctx.currentTime;
    const notes = rare ? [523.25, 659.25, 783.99, 1046.5] : [587.33, 880];
    notes.forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = rare ? 'sine' : 'triangle';
      const st = t + i * 0.065;
      osc.frequency.setValueAtTime(freq, st);
      g.gain.setValueAtTime(0.14, st);
      g.gain.exponentialRampToValueAtTime(0.001, st + 0.28);
      osc.connect(g).connect(this.masterGain!);
      osc.start(st);
      osc.stop(st + 0.3);
    });
  }

  playDiscovery(): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;
    const t = ctx.currentTime;
    const chord = [392.0, 493.88, 587.33, 783.99];
    chord.forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine';
      const st = t + i * 0.07;
      osc.frequency.setValueAtTime(freq, st);
      g.gain.setValueAtTime(0.001, st);
      g.gain.linearRampToValueAtTime(0.1, st + 0.05);
      g.gain.exponentialRampToValueAtTime(0.001, st + 0.72);
      osc.connect(g).connect(this.masterGain!);
      osc.start(st);
      osc.stop(st + 0.75);
    });
  }

  playZuno(mood: 'happy' | 'play' | 'eat' | 'sleepy' | 'excited'): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;
    const t = ctx.currentTime;

    if (mood === 'happy' || mood === 'excited') {
      const freqs = mood === 'excited' ? [480, 660, 820] : [420, 560];
      freqs.forEach((f, idx) => {
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = 'sine';
        const st = t + idx * 0.08;
        osc.frequency.setValueAtTime(f, st);
        osc.frequency.exponentialRampToValueAtTime(f * 1.18, st + 0.12);
        g.gain.setValueAtTime(0.11, st);
        g.gain.exponentialRampToValueAtTime(0.001, st + 0.17);
        osc.connect(g).connect(this.masterGain!);
        osc.start(st);
        osc.stop(st + 0.18);
      });
      return;
    }

    if (mood === 'eat') {
      for (let i = 0; i < 3; i++) {
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = 'triangle';
        const st = t + i * 0.14;
        osc.frequency.setValueAtTime(290 + i * 35, st);
        osc.frequency.exponentialRampToValueAtTime(160, st + 0.06);
        g.gain.setValueAtTime(0.1, st);
        g.gain.exponentialRampToValueAtTime(0.001, st + 0.08);
        osc.connect(g).connect(this.masterGain);
        osc.start(st);
        osc.stop(st + 0.09);
      }
      return;
    }

    if (mood === 'play') {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(340, t);
      osc.frequency.exponentialRampToValueAtTime(720, t + 0.14);
      osc.frequency.exponentialRampToValueAtTime(520, t + 0.28);
      g.gain.setValueAtTime(0.12, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.32);
      osc.connect(g).connect(this.masterGain);
      osc.start(t);
      osc.stop(t + 0.34);
      return;
    }

    // Sleepy gentle sigh
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(290, t);
    osc.frequency.exponentialRampToValueAtTime(180, t + 0.42);
    g.gain.setValueAtTime(0.06, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.46);
    osc.connect(g).connect(this.masterGain);
    osc.start(t);
    osc.stop(t + 0.48);
  }

  /** Subtle optional prehistoric ambience (low gentle sauropod hum / soft warning rumble). */
  playDinosaurAmbience(kind: 'sauropod' | 'warning' | 'ferry'): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;
    const t = ctx.currentTime;
    const osc = ctx.createOscillator();
    const filter = ctx.createBiquadFilter();
    const g = ctx.createGain();
    if (kind === 'sauropod') {
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(92, t);
      osc.frequency.exponentialRampToValueAtTime(64, t + 1.35);
      filter.type = 'lowpass';
      filter.frequency.value = 210;
      g.gain.setValueAtTime(0.001, t);
      g.gain.linearRampToValueAtTime(0.09, t + 0.28);
      g.gain.exponentialRampToValueAtTime(0.001, t + 1.45);
      osc.connect(filter).connect(g).connect(this.masterGain);
      osc.start(t);
      osc.stop(t + 1.5);
    } else if (kind === 'warning') {
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(84, t);
      osc.frequency.exponentialRampToValueAtTime(48, t + 0.65);
      filter.type = 'lowpass';
      filter.frequency.value = 260;
      g.gain.setValueAtTime(0.001, t);
      g.gain.linearRampToValueAtTime(0.11, t + 0.08);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.72);
      osc.connect(filter).connect(g).connect(this.masterGain);
      osc.start(t);
      osc.stop(t + 0.75);
    } else {
      // Gentle wooden boat chime / splash swell for ferry crossing
      osc.type = 'sine';
      osc.frequency.setValueAtTime(261.6, t);
      osc.frequency.exponentialRampToValueAtTime(392.0, t + 0.45);
      filter.type = 'lowpass';
      filter.frequency.value = 820;
      g.gain.setValueAtTime(0.001, t);
      g.gain.linearRampToValueAtTime(0.08, t + 0.08);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.55);
      osc.connect(filter).connect(g).connect(this.masterGain);
      osc.start(t);
      osc.stop(t + 0.58);
    }
  }

  /** Subtle icy crystalline chime, low Smilodon warning growl, or gentle Yeti mountain horn. */
  playFrostAmbience(kind: 'chime' | 'yeti' | 'warning'): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;
    const t = ctx.currentTime;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    if (kind === 'warning') {
      const filter = ctx.createBiquadFilter();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(102, t);
      osc.frequency.exponentialRampToValueAtTime(54, t + 0.55);
      filter.type = 'lowpass';
      filter.frequency.value = 320;
      g.gain.setValueAtTime(0.001, t);
      g.gain.linearRampToValueAtTime(0.1, t + 0.06);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.6);
      osc.connect(filter).connect(g).connect(this.masterGain);
      osc.start(t);
      osc.stop(t + 0.62);
    } else if (kind === 'yeti') {
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(110, t);
      osc.frequency.exponentialRampToValueAtTime(76, t + 1.1);
      g.gain.setValueAtTime(0.001, t);
      g.gain.linearRampToValueAtTime(0.08, t + 0.22);
      g.gain.exponentialRampToValueAtTime(0.001, t + 1.15);
      osc.connect(g).connect(this.masterGain);
      osc.start(t);
      osc.stop(t + 1.2);
    } else {
      osc.type = 'sine';
      osc.frequency.setValueAtTime(880, t);
      osc.frequency.exponentialRampToValueAtTime(1318.5, t + 0.35);
      g.gain.setValueAtTime(0.001, t);
      g.gain.linearRampToValueAtTime(0.055, t + 0.05);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.5);
      osc.connect(g).connect(this.masterGain);
      osc.start(t);
      osc.stop(t + 0.52);
    }
  }

  /** Playful tropical monkey trill or happy munch when offering a banana. */
  playMonkeyChatter(kind: 'happy' | 'eat' | 'sanctuary'): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;
    const t = ctx.currentTime;
    if (kind === 'sanctuary') {
      const notes = [392.0, 523.25, 659.25, 783.99];
      notes.forEach((f, i) => {
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = 'sine';
        const st = t + i * 0.09;
        osc.frequency.setValueAtTime(f, st);
        g.gain.setValueAtTime(0.08, st);
        g.gain.exponentialRampToValueAtTime(0.001, st + 0.45);
        osc.connect(g).connect(this.masterGain!);
        osc.start(st);
        osc.stop(st + 0.48);
      });
      return;
    }
    const bursts = kind === 'eat' ? 3 : 2;
    for (let i = 0; i < bursts; i++) {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = kind === 'eat' ? 'triangle' : 'sine';
      const st = t + i * 0.11;
      osc.frequency.setValueAtTime(kind === 'eat' ? 340 + i * 40 : 620 + i * 110, st);
      osc.frequency.exponentialRampToValueAtTime(kind === 'eat' ? 210 : 880, st + 0.08);
      g.gain.setValueAtTime(0.09, st);
      g.gain.exponentialRampToValueAtTime(0.001, st + 0.1);
      osc.connect(g).connect(this.masterGain);
      osc.start(st);
      osc.stop(st + 0.11);
    }
  }

  dispose(): void {
    this.active = false;
    try {
      this.breezeSource?.stop();
      this.rainSource?.stop();
    } catch {
      // Ignore already stopped sources
    }
    this.breezeSource = null;
    this.rainSource = null;
    if (this.ctx) {
      void this.ctx.close().catch(() => undefined);
      this.ctx = null;
    }
    this.masterGain = null;
    this.rainGain = null;
    this.breezeGain = null;
  }
}
