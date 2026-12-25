import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ThemeProvider } from '../../hooks/useTheme';
import { BambooRunGame } from './BambooRunGame';
import { getBlendedBiomePalette } from './biomes';
import {
  BAMBOO_RUN_AMBIENCE_MUTED_KEY,
  BAMBOO_RUN_HIGH_SCORE_KEY,
  BAMBOO_RUN_MUTED_KEY,
  BAMBOO_RUN_QUALITY_KEY,
} from './types';

function createMockCanvasContext() {
  return {
    save: vi.fn(),
    restore: vi.fn(),
    translate: vi.fn(),
    rotate: vi.fn(),
    scale: vi.fn(),
    setTransform: vi.fn(),
    fillRect: vi.fn(),
    beginPath: vi.fn(),
    closePath: vi.fn(),
    moveTo: vi.fn(),
    lineTo: vi.fn(),
    quadraticCurveTo: vi.fn(),
    ellipse: vi.fn(),
    arc: vi.fn(),
    roundRect: vi.fn(),
    fill: vi.fn(),
    stroke: vi.fn(),
    strokeText: vi.fn(),
    fillText: vi.fn(),
    createLinearGradient: vi.fn(() => ({ addColorStop: vi.fn() })),
    createRadialGradient: vi.fn(() => ({ addColorStop: vi.fn() })),
    fillStyle: '',
    strokeStyle: '',
    font: '',
    textAlign: 'center',
    textBaseline: 'middle',
    lineWidth: 1,
    lineCap: 'round',
    globalAlpha: 1,
  };
}

function renderGame() {
  return render(
    <MemoryRouter>
      <ThemeProvider>
        <BambooRunGame />
      </ThemeProvider>
    </MemoryRouter>,
  );
}

describe('BambooRunGame', () => {
  beforeEach(() => {
    window.localStorage.clear();
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(
      () => createMockCanvasContext() as unknown as CanvasRenderingContext2D,
    );
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it('renders ready overlay, loads high score, starts, pauses, resumes, and exits', () => {
    window.localStorage.setItem(BAMBOO_RUN_HIGH_SCORE_KEY, '420');
    renderGame();

    const arena = document.querySelector('[data-bamboo-run-phase]');
    expect(arena?.getAttribute('data-bamboo-run-phase')).toBe('READY');
    expect(arena?.getAttribute('data-bamboo-run-biome')).toBe('bamboo_forest');
    expect(screen.getByText('420')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Start Running' }));
    expect(arena?.getAttribute('data-bamboo-run-phase')).toBe('PLAYING');

    fireEvent.click(screen.getByRole('button', { name: 'Pause game' }));
    expect(arena?.getAttribute('data-bamboo-run-phase')).toBe('PAUSED');

    fireEvent.click(screen.getByRole('button', { name: 'Resume' }));
    expect(arena?.getAttribute('data-bamboo-run-phase')).toBe('PLAYING');

    fireEvent.click(screen.getByRole('button', { name: 'Pause game' }));
    fireEvent.click(screen.getByRole('button', { name: 'Exit' }));
    expect(arena?.getAttribute('data-bamboo-run-phase')).toBe('READY');
  });

  it('persists mute, ambience, and graphics quality preferences', () => {
    renderGame();

    fireEvent.click(screen.getByRole('button', { name: 'Mute game audio' }));
    expect(window.localStorage.getItem(BAMBOO_RUN_MUTED_KEY)).toBe('true');

    fireEvent.click(screen.getByRole('button', { name: 'Mute forest ambience' }));
    expect(window.localStorage.getItem(BAMBOO_RUN_AMBIENCE_MUTED_KEY)).toBe('true');

    fireEvent.click(
      screen.getByRole('button', { name: 'Graphics quality: High. Click to toggle' }),
    );
    expect(window.localStorage.getItem(BAMBOO_RUN_QUALITY_KEY)).toBe('low');
    expect(screen.getByRole('button', { name: 'Graphics quality: Low. Click to toggle' })).toBeTruthy();
  });

  it('transitions smoothly across all 5 bamboo jungle biomes by distance', () => {
    expect(getBlendedBiomePalette(0, false).id).toBe('bamboo_forest');
    expect(getBlendedBiomePalette(320, false).id).toBe('ancient_temple');
    expect(getBlendedBiomePalette(620, false).id).toBe('mountain_bridge');
    expect(getBlendedBiomePalette(920, false).id).toBe('waterfall_valley');
    expect(getBlendedBiomePalette(1220, true).id).toBe('dark_jungle');
  });
});
