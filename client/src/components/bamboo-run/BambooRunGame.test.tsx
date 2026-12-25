import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ThemeProvider } from '../../hooks/useTheme';
import { BambooRunGame } from './BambooRunGame';
import { BAMBOO_RUN_HIGH_SCORE_KEY, BAMBOO_RUN_MUTED_KEY } from './types';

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
    lineWidth: 1,
    lineCap: 'round',
    globalAlpha: 1,
  };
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

  it('renders ready overlay, loads high score, starts and pauses the game', () => {
    window.localStorage.setItem(BAMBOO_RUN_HIGH_SCORE_KEY, '420');

    render(
      <ThemeProvider>
        <BambooRunGame />
      </ThemeProvider>,
    );

    const arena = document.querySelector('[data-bamboo-run-phase]');
    expect(arena?.getAttribute('data-bamboo-run-phase')).toBe('READY');
    expect(screen.getByText('420')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Start Running' }));
    expect(arena?.getAttribute('data-bamboo-run-phase')).toBe('PLAYING');

    fireEvent.click(screen.getByRole('button', { name: 'Pause game' }));
    expect(arena?.getAttribute('data-bamboo-run-phase')).toBe('PAUSED');

    fireEvent.click(screen.getByRole('button', { name: 'Resume' }));
    expect(arena?.getAttribute('data-bamboo-run-phase')).toBe('PLAYING');
  });

  it('persists mute toggle preference', () => {
    render(
      <ThemeProvider>
        <BambooRunGame />
      </ThemeProvider>,
    );

    fireEvent.click(screen.getByRole('button', { name: 'Mute game audio' }));
    expect(window.localStorage.getItem(BAMBOO_RUN_MUTED_KEY)).toBe('true');

    fireEvent.click(screen.getByRole('button', { name: 'Unmute game audio' }));
    expect(window.localStorage.getItem(BAMBOO_RUN_MUTED_KEY)).toBe('false');
  });
});
