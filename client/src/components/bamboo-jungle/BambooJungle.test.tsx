import { act, cleanup, fireEvent, render } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { BambooJungle } from './BambooJungle';
import { dispatchBambooCelebrate } from './preferences';

function setScrollMetrics({
  scrollY,
  scrollHeight = 2600,
  innerHeight = 800,
}: {
  scrollY: number;
  scrollHeight?: number;
  innerHeight?: number;
}) {
  Object.defineProperty(window, 'scrollY', { value: scrollY, configurable: true, writable: true });
  Object.defineProperty(window, 'innerHeight', {
    value: innerHeight,
    configurable: true,
    writable: true,
  });
  Object.defineProperty(document.documentElement, 'scrollHeight', {
    value: scrollHeight,
    configurable: true,
    writable: true,
  });
}

function mockMatchMedia(reducedMotion: boolean) {
  Object.defineProperty(window, 'matchMedia', {
    configurable: true,
    writable: true,
    value: vi.fn().mockImplementation((query: string) => ({
      matches: query.includes('prefers-reduced-motion') ? reducedMotion : false,
      media: query,
      onchange: null,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      addListener: vi.fn(),
      removeListener: vi.fn(),
      dispatchEvent: vi.fn(),
    })),
  });
}

describe('BambooJungle', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    mockMatchMedia(false);
    setScrollMetrics({ scrollY: 0 });
    Object.defineProperty(document, 'visibilityState', {
      value: 'visible',
      configurable: true,
    });
  });

  afterEach(() => {
    cleanup();
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('renders decorative non-interactive right-edge strip with responsive classes', () => {
    render(<BambooJungle />);
    const root = document.querySelector('[data-bamboo-jungle="true"]');
    expect(root).not.toBeNull();
    expect(root?.getAttribute('aria-hidden')).toBe('true');
    expect(root?.className).toContain('pointer-events-none');
    expect(root?.className).toContain('fixed');
    expect(root?.className).toContain('right-0');
    expect(root?.className).toContain('w-[42px]');
    expect(root?.className).toContain('md:w-[64px]');
    expect(root?.className).toContain('lg:w-[88px]');
    expect(root?.getAttribute('data-panda-state')).toBe('HIDDEN');
  });

  it('supports hiding on mobile via hideOnMobile prop', () => {
    render(<BambooJungle hideOnMobile />);
    const root = document.querySelector('[data-bamboo-jungle="true"]');
    expect(root?.className).toContain('hidden md:block');
  });

  it('reacts to scrolling down, fast scrolling, scrolling up, stopping, and reaching bottom', () => {
    render(<BambooJungle />);
    const root = document.querySelector('[data-bamboo-jungle="true"]');

    // Advance clock so initial scroll gesture reflects a slow scroll pace (~160px/s)
    act(() => {
      vi.advanceTimersByTime(500);
      setScrollMetrics({ scrollY: 80 });
      window.dispatchEvent(new Event('scroll'));
    });
    expect(root?.getAttribute('data-panda-state')).toBe('SCROLLING_DOWN');
    expect(root?.getAttribute('data-panda-direction')).toBe('down');

    // Fast scroll down (large jump in a short frame)
    act(() => {
      vi.advanceTimersByTime(16);
      setScrollMetrics({ scrollY: 520 });
      window.dispatchEvent(new Event('scroll'));
    });
    expect(root?.getAttribute('data-panda-state')).toBe('FAST_SCROLL');
    expect(root?.getAttribute('data-panda-direction')).toBe('down');

    // Stop scrolling -> STOPPED
    act(() => {
      vi.advanceTimersByTime(300);
    });
    expect(root?.getAttribute('data-panda-state')).toBe('STOPPED');

    // Scroll up slowly
    act(() => {
      vi.advanceTimersByTime(600);
      setScrollMetrics({ scrollY: 420 });
      window.dispatchEvent(new Event('scroll'));
    });
    expect(root?.getAttribute('data-panda-state')).toBe('SCROLLING_UP');
    expect(root?.getAttribute('data-panda-direction')).toBe('up');

    // Scroll to bottom -> BOTTOM_WAVE
    act(() => {
      vi.advanceTimersByTime(500);
      setScrollMetrics({ scrollY: 1800 });
      window.dispatchEvent(new Event('scroll'));
    });
    expect(root?.getAttribute('data-panda-state')).toBe('BOTTOM_WAVE');

    // Wait long enough for panda to hide back behind bamboo
    act(() => {
      vi.advanceTimersByTime(4500);
    });
    expect(root?.getAttribute('data-panda-state')).toBe('HIDDEN');
  });

  it('triggers subtle peeking while hidden and pauses when page is hidden', () => {
    vi.spyOn(Math, 'random').mockReturnValue(0.1);
    render(<BambooJungle />);
    const root = document.querySelector('[data-bamboo-jungle="true"]');

    // Advance past random peek delay (4200 + 0.1 * 5200 = 4720ms)
    act(() => {
      vi.advanceTimersByTime(5000);
    });
    expect(root?.getAttribute('data-panda-state')).toBe('PEEKING');

    // Pause when tab becomes hidden
    act(() => {
      Object.defineProperty(document, 'visibilityState', {
        value: 'hidden',
        configurable: true,
      });
      document.dispatchEvent(new Event('visibilitychange'));
    });
    expect(root?.getAttribute('data-page-visible')).toBe('false');
    expect(root?.className).toContain('bj-paused');
  });

  it('respects prefers-reduced-motion preference', () => {
    mockMatchMedia(true);
    render(<BambooJungle />);
    const root = document.querySelector('[data-bamboo-jungle="true"]');
    expect(root?.getAttribute('data-reduced-motion')).toBe('true');
    expect(root?.className).toContain('bj-paused');
  });

  it('supports horizontal orientation for the dashboard top strip', () => {
    render(<BambooJungle orientation="horizontal" />);
    const root = document.querySelector('[data-bamboo-jungle="true"]');
    expect(root?.getAttribute('data-orientation')).toBe('horizontal');
    expect(root?.className).toContain('relative');
    expect(root?.className).toContain('w-full');
    expect(root?.className).not.toContain('fixed');
  });

  it('supports clicking the panda to boop it and responds to celebration events', () => {
    render(<BambooJungle />);
    const root = document.querySelector('[data-bamboo-jungle="true"]');
    const boopBtn = document.querySelector('button[aria-label="Say hi to the bamboo panda"]') as HTMLButtonElement;
    expect(boopBtn).not.toBeNull();

    fireEvent.click(boopBtn);
    expect(root?.getAttribute('data-panda-state')).toBe('BOOP');

    act(() => {
      dispatchBambooCelebrate();
    });
    expect(root?.getAttribute('data-panda-state')).toBe('CELEBRATING');

    act(() => {
      vi.advanceTimersByTime(3400);
    });
    expect(root?.getAttribute('data-panda-state')).toBe('HIDDEN');
  });

  it('cleans up scroll, pointer, resize, and visibility listeners on unmount', () => {
    const removeWin = vi.spyOn(window, 'removeEventListener');
    const removeDoc = vi.spyOn(document, 'removeEventListener');

    const { unmount } = render(<BambooJungle />);
    unmount();

    expect(removeWin).toHaveBeenCalledWith('scroll', expect.any(Function));
    expect(removeWin).toHaveBeenCalledWith('pointermove', expect.any(Function));
    expect(removeWin).toHaveBeenCalledWith('resize', expect.any(Function));
    expect(removeDoc).toHaveBeenCalledWith('visibilitychange', expect.any(Function));
  });
});
