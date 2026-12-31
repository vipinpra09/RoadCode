import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { GRAPHS_AND_DP_PATTERNS } from '../features/dsa-visualizer/engine/graphsAndDp';
import { DSA_SOUND_PREFS_STORAGE_KEY } from '../features/dsa-visualizer/sound';
import { DsaVisualizerPage } from './DsaVisualizerPage';

function installMockAudioContext() {
  const createdOscillators: Array<{
    type: OscillatorType;
    startFreq: number;
    stopTime: number | null;
    disconnected: boolean;
  }> = [];
  let instances = 0;
  let closed = 0;

  class MockAudioContext {
    state: AudioContextState = 'running';
    currentTime = 0;
    destination = {};
    constructor() {
      instances += 1;
    }
    createGain() {
      return {
        gain: {
          value: 1,
          setValueAtTime: vi.fn(),
          linearRampToValueAtTime: vi.fn(),
          exponentialRampToValueAtTime: vi.fn(),
          cancelScheduledValues: vi.fn(),
        },
        connect: vi.fn(),
        disconnect: vi.fn(),
      };
    }
    createOscillator() {
      const rec = {
        type: 'sine' as OscillatorType,
        startFreq: 0,
        stopTime: null as number | null,
        disconnected: false,
      };
      createdOscillators.push(rec);
      return {
        get type() {
          return rec.type;
        },
        set type(v: OscillatorType) {
          rec.type = v;
        },
        frequency: {
          setValueAtTime: (freq: number) => {
            rec.startFreq = freq;
          },
          exponentialRampToValueAtTime: vi.fn(),
        },
        connect: vi.fn(),
        disconnect: () => {
          rec.disconnected = true;
        },
        start: vi.fn(),
        stop: (when?: number) => {
          rec.stopTime = when ?? this.currentTime;
        },
        onended: null,
      };
    }
    resume() {
      this.state = 'running';
      return Promise.resolve();
    }
    close() {
      closed += 1;
      this.state = 'closed';
      return Promise.resolve();
    }
  }

  const original = window.AudioContext;
  Object.defineProperty(window, 'AudioContext', {
    configurable: true,
    writable: true,
    value: MockAudioContext,
  });

  return {
    get instances() {
      return instances;
    },
    get closed() {
      return closed;
    },
    oscillators: createdOscillators,
    restore() {
      Object.defineProperty(window, 'AudioContext', {
        configurable: true,
        writable: true,
        value: original,
      });
    },
  };
}

describe('DsaVisualizerPage pattern switching', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  afterEach(() => {
    cleanup();
  });

  it('switches cleanly from Fast & Slow Pointers to other patterns without snapping back', () => {
    render(
      <MemoryRouter initialEntries={['/dsa-visualizer?pattern=fast-slow-pointers']}>
        <DsaVisualizerPage />
      </MemoryRouter>,
    );

    expect(screen.getByRole('heading', { name: 'Fast & Slow Pointers' })).toBeTruthy();

    // Switch to Sliding Window
    fireEvent.click(screen.getByRole('button', { name: /Sliding Window/i }));
    expect(screen.getByRole('heading', { name: 'Sliding Window' })).toBeTruthy();

    // Switch to Dijkstra
    fireEvent.click(screen.getByRole('button', { name: /Dijkstra/i }));
    expect(screen.getByRole('heading', { name: 'Shortest Path (Dijkstra)' })).toBeTruthy();

    // Switch to 0/1 Knapsack DP
    fireEvent.click(screen.getByRole('button', { name: /0\/1 Knapsack DP/i }));
    expect(
      screen.getByRole('heading', { name: 'Dynamic Programming (0/1 Knapsack)' }),
    ).toBeTruthy();
  });

  it('dynamically reconstructs Dijkstra shortest paths of cost 13 and excludes cost-14 path', () => {
    const dijkstra = GRAPHS_AND_DP_PATTERNS.find((p) => p.id === 'shortest-path-dijkstra');
    expect(dijkstra).toBeDefined();
    const steps = dijkstra!.generateSteps();
    const finalStep = steps[steps.length - 1];

    expect(finalStep.explanation).toContain('Shortest distance from A to F is 13');
    expect(finalStep.explanation).toContain('A → C → E → F');
    expect(finalStep.explanation).toContain('A → C → B → D → E → F');
    expect(finalStep.explanation).not.toContain('A → C → B → D → F');
  });
});

describe('DsaVisualizerPage interactive sound effects', () => {
  let mockAudio: ReturnType<typeof installMockAudioContext>;

  beforeEach(() => {
    window.localStorage.clear();
    vi.useFakeTimers();
    mockAudio = installMockAudioContext();
  });

  afterEach(() => {
    cleanup();
    mockAudio.restore();
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('defaults to muted, persists mute/volume prefs, and never initializes audio on hydration', () => {
    const { unmount } = render(
      <MemoryRouter initialEntries={['/dsa-visualizer?pattern=sliding-window']}>
        <DsaVisualizerPage />
      </MemoryRouter>,
    );

    const muteBtn = screen.getByRole('button', { name: /Unmute sound effects/i });
    const volumeSlider = screen.getByRole('slider', { name: /Sound effects volume/i });
    expect(muteBtn.getAttribute('aria-pressed')).toBe('false');
    expect((volumeSlider as HTMLInputElement).value).toBe('0.5');
    expect(mockAudio.instances).toBe(0);

    // Stepping while muted produces no audio context or sounds
    fireEvent.click(screen.getByRole('button', { name: /Next step/i }));
    expect(mockAudio.instances).toBe(0);

    // Adjust volume and unmute -> persisted locally
    fireEvent.change(volumeSlider, { target: { value: '0.35' } });
    fireEvent.click(muteBtn);
    expect(screen.getByRole('button', { name: /Mute sound effects/i }).getAttribute('aria-pressed')).toBe('true');
    expect(mockAudio.oscillators).toHaveLength(0);

    const saved = JSON.parse(window.localStorage.getItem(DSA_SOUND_PREFS_STORAGE_KEY) || '{}');
    expect(saved).toEqual({ muted: false, volume: 0.35 });
    unmount();
    expect(mockAudio.closed).toBe(1);

    // Remount restores saved prefs without playing any sound on hydration
    render(
      <MemoryRouter initialEntries={['/dsa-visualizer?pattern=sliding-window']}>
        <DsaVisualizerPage />
      </MemoryRouter>,
    );
    expect(screen.getByRole('button', { name: /Mute sound effects/i }).getAttribute('aria-pressed')).toBe('true');
    expect((screen.getByRole('slider', { name: /Sound effects volume/i }) as HTMLInputElement).value).toBe('0.35');
    expect(mockAudio.instances).toBe(1); // still only from prior mount
  });

  it('plays sounds only on forward navigation and autoplay steps, not on rerenders, backward, or reset', () => {
    let fakeNow = 1000;
    vi.spyOn(performance, 'now').mockImplementation(() => {
      fakeNow += 200;
      return fakeNow;
    });

    render(
      <MemoryRouter initialEntries={['/dsa-visualizer?pattern=shortest-path-dijkstra']}>
        <DsaVisualizerPage />
      </MemoryRouter>,
    );

    // Unmute
    fireEvent.click(screen.getByRole('button', { name: /Unmute sound effects/i }));
    expect(mockAudio.oscillators).toHaveLength(0);

    // Unrelated UI rerender (filter patterns input) triggers zero sounds
    fireEvent.change(screen.getByRole('searchbox', { name: /Filter DSA patterns/i }), {
      target: { value: 'tree' },
    });
    expect(mockAudio.oscillators).toHaveLength(0);

    // Manual forward step plays sound
    fireEvent.click(screen.getByRole('button', { name: /Next step/i }));
    const afterStep1 = mockAudio.oscillators.length;
    expect(afterStep1).toBeGreaterThan(0);

    // Keyboard forward plays sound
    const stage = screen.getByRole('region', { name: /DSA visualization/i });
    fireEvent.keyDown(stage, { key: 'ArrowRight' });
    const afterStep2 = mockAudio.oscillators.length;
    expect(afterStep2).toBeGreaterThan(afterStep1);

    // Backward step and reset play NO new sounds
    fireEvent.click(screen.getByRole('button', { name: /Previous step/i }));
    expect(mockAudio.oscillators).toHaveLength(afterStep2);

    fireEvent.keyDown(stage, { key: 'ArrowLeft' });
    expect(mockAudio.oscillators).toHaveLength(afterStep2);

    fireEvent.click(screen.getByRole('button', { name: /Reset visualization/i }));
    expect(mockAudio.oscillators).toHaveLength(afterStep2);

    // Keyboard Reset (r) also plays NO sound
    fireEvent.keyDown(stage, { key: 'r' });
    expect(mockAudio.oscillators).toHaveLength(afterStep2);
  });

  it('plays init on Play, steps during autoplay, stops on pause/pattern switch, and lets done finish', () => {
    let fakeNow = 1000;
    vi.spyOn(performance, 'now').mockImplementation(() => {
      fakeNow += 200;
      return fakeNow;
    });

    const { unmount } = render(
      <MemoryRouter initialEntries={['/dsa-visualizer?pattern=tree-traversal']}>
        <DsaVisualizerPage />
      </MemoryRouter>,
    );

    fireEvent.click(screen.getByRole('button', { name: /Unmute sound effects/i }));

    // Speed up autoplay to 2.5x (300ms)
    fireEvent.click(screen.getByRole('button', { name: '2.5x' }));

    // Play from step 0 plays init cue
    fireEvent.click(screen.getByRole('button', { name: /Play animation/i }));
    const afterInit = mockAudio.oscillators.length;
    expect(afterInit).toBeGreaterThan(0);

    // Advance one autoplay tick
    act(() => {
      vi.advanceTimersByTime(300);
    });
    const afterTick1 = mockAudio.oscillators.length;
    expect(afterTick1).toBeGreaterThan(afterInit);

    // Pause stops active oscillators immediately without playing a new sound
    fireEvent.click(screen.getByRole('button', { name: /Pause animation/i }));
    expect(mockAudio.oscillators).toHaveLength(afterTick1);
    expect(mockAudio.oscillators.every((o) => o.disconnected && o.stopTime === 0)).toBe(true);

    // Step forward then switch mode -> stops pending oscillators without playing a new sound
    fireEvent.click(screen.getByRole('button', { name: /Next step/i }));
    const afterNext = mockAudio.oscillators.length;
    expect(afterNext).toBeGreaterThan(afterTick1);
    fireEvent.click(screen.getByRole('button', { name: 'Inorder' }));
    expect(mockAudio.oscillators).toHaveLength(afterNext);
    expect(mockAudio.oscillators.every((o) => o.disconnected && o.stopTime === 0)).toBe(true);

    // Step forward then switch pattern -> stops pending oscillators without playing a new sound
    fireEvent.click(screen.getByRole('button', { name: /Next step/i }));
    const beforePatternSwitch = mockAudio.oscillators.length;
    expect(beforePatternSwitch).toBeGreaterThan(afterNext);
    fireEvent.click(screen.getByRole('button', { name: /Cyclic Sort/i }));
    expect(mockAudio.oscillators).toHaveLength(beforePatternSwitch);
    expect(mockAudio.oscillators.every((o) => o.disconnected && o.stopTime === 0)).toBe(true);

    // Switch back to Tree Traversal, jump to penultimate step, autoplay to end -> done sound is NOT cut off
    fireEvent.click(screen.getByRole('button', { name: /Tree BFS \/ DFS/i }));
    const scrubber = screen.getByRole('slider', { name: /Timeline step scrubber/i }) as HTMLInputElement;
    const maxStep = Number(scrubber.max);
    fireEvent.change(scrubber, { target: { value: String(maxStep - 1) } });
    const beforeDoneCount = mockAudio.oscillators.length;

    fireEvent.click(screen.getByRole('button', { name: /Play animation/i }));
    // Resuming mid-way does not replay current step
    expect(mockAudio.oscillators).toHaveLength(beforeDoneCount);

    act(() => {
      vi.advanceTimersByTime(300);
    });
    const doneOscs = mockAudio.oscillators.slice(beforeDoneCount);
    expect(doneOscs).toHaveLength(3); // 3-note 'done' motif
    expect(doneOscs.every((o) => !o.disconnected && (o.stopTime ?? 0) > 0)).toBe(true);

    // Unmount cleans up remaining oscillators
    unmount();
    expect(mockAudio.oscillators.every((o) => o.disconnected && o.stopTime === 0)).toBe(true);
    expect(mockAudio.closed).toBe(1);
  });
});
