import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import React from 'react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { PandaMascot, PandaMascotProvider, usePandaMascot } from './index';
import { PANDA_PREFS_STORAGE_KEY } from './types';

const mockUser = {
  id: 'u1',
  username: 'alex',
  name: 'Alex',
  role: 'USER' as const,
};

vi.mock('../../hooks/useAuth', () => ({
  useAuth: () => ({
    user: mockUser,
    loading: false,
    refreshUser: vi.fn(),
    setUser: vi.fn(),
    logout: vi.fn(),
  }),
}));

vi.mock('../../lib/api', () => ({
  apiRequest: vi.fn(async () => ({
    totalRoadmaps: 2,
    activeRoadmaps: 1,
    completedRoadmaps: 1,
    totalTopics: 10,
    completedTopics: 6,
    inProgressTopics: 2,
    overallPercentage: 60,
    totalLearningHours: 12,
    currentStreakDays: 3,
    longestStreakDays: 5,
  })),
}));

function TestHarness() {
  const { triggerEvent } = usePandaMascot();
  return (
    <div>
      <button onClick={() => triggerEvent({ type: 'TOPIC_COMPLETED', dedupeKey: 't1', contextTitle: 'Binary Trees' })}>
        Complete Topic
      </button>
      <button onClick={() => triggerEvent({ type: 'ROADMAP_COMPLETED', dedupeKey: 'r1', contextTitle: 'DSA Track', badge: 'Roadmap Completed' })}>
        Complete Roadmap
      </button>
      <button onClick={() => triggerEvent({ type: 'INACTIVE' })}>Go Inactive</button>
      <button onClick={() => triggerEvent({ type: 'WAKE_UP' })}>Wake Up</button>
      <button onClick={() => triggerEvent({ type: 'STREAK_MISSED', dedupeKey: 'sm1' })}>Miss Streak</button>
      <button onClick={() => triggerEvent({ type: 'MILESTONE_5', dedupeKey: 'm5', badge: '5 Topics' })}>Milestone 5</button>
    </div>
  );
}

function renderWithProviders(initialRoute = '/dashboard') {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={qc}>
      <MemoryRouter initialEntries={[initialRoute]}>
        <PandaMascotProvider>
          <TestHarness />
          <PandaMascot />
        </PandaMascotProvider>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

describe('PandaMascot interactive system', () => {
  beforeEach(() => {
    window.localStorage.clear();
    window.sessionStorage.clear();
    vi.useFakeTimers();
  });

  afterEach(() => {
    cleanup();
    vi.useRealTimers();
  });

  it('renders on /dashboard and stays hidden on /login', () => {
    const { unmount } = renderWithProviders('/dashboard');
    expect(document.querySelector('[data-panda-widget]')).not.toBeNull();
    unmount();

    renderWithProviders('/login');
    expect(document.querySelector('[data-panda-widget]')).toBeNull();
  });

  it('triggers HAPPY state on topic completion and deduplicates identical keys', () => {
    renderWithProviders('/explore');
    const btn = screen.getByRole('button', { name: 'Complete Topic' });

    fireEvent.click(btn);
    expect(document.querySelector('[data-panda-widget]')?.getAttribute('data-panda-widget')).toBe('HAPPY');
    expect(screen.getByRole('status')).toBeTruthy();

    // Advance past revert timer
    act(() => {
      vi.advanceTimersByTime(4500);
    });
    expect(document.querySelector('[data-panda-widget]')?.getAttribute('data-panda-widget')).toBe('IDLE');

    // Duplicate event key should NOT re-trigger
    fireEvent.click(btn);
    expect(document.querySelector('[data-panda-widget]')?.getAttribute('data-panda-widget')).toBe('IDLE');
  });

  it('triggers CELEBRATING with completion badge and blocks lower-priority events', () => {
    renderWithProviders('/explore');

    fireEvent.click(screen.getByRole('button', { name: 'Complete Roadmap' }));
    expect(document.querySelector('[data-panda-widget]')?.getAttribute('data-panda-widget')).toBe('CELEBRATING');
    expect(screen.getAllByText('Roadmap Completed').length).toBeGreaterThan(0);

    // Lower-priority INACTIVE must not override CELEBRATING
    fireEvent.click(screen.getByRole('button', { name: 'Go Inactive' }));
    expect(document.querySelector('[data-panda-widget]')?.getAttribute('data-panda-widget')).toBe('CELEBRATING');
  });

  it('transitions SLEEPING -> WAKING_UP -> IDLE on return activity', () => {
    renderWithProviders('/explore');
    // Allow initial login greeting (EXCITED) to settle back to IDLE
    act(() => {
      vi.advanceTimersByTime(5000);
    });

    fireEvent.click(screen.getByRole('button', { name: 'Go Inactive' }));
    expect(document.querySelector('[data-panda-widget]')?.getAttribute('data-panda-widget')).toBe('SLEEPING');

    fireEvent.pointerDown(window);
    expect(document.querySelector('[data-panda-widget]')?.getAttribute('data-panda-widget')).toBe('WAKING_UP');

    act(() => {
      vi.advanceTimersByTime(2400);
    });
    expect(document.querySelector('[data-panda-widget]')?.getAttribute('data-panda-widget')).toBe('IDLE');
  });

  it('shows encouraging expression on missed streak', () => {
    renderWithProviders('/explore');
    // Allow initial login greeting (EXCITED) to settle back to IDLE
    act(() => {
      vi.advanceTimersByTime(5000);
    });
    fireEvent.click(screen.getByRole('button', { name: 'Miss Streak' }));
    expect(document.querySelector('[data-panda-widget]')?.getAttribute('data-panda-widget')).toBe('ENCOURAGING');
    expect(screen.getByRole('status')).toBeTruthy();
  });

  it('opens conversation panel, toggles sound & motion, minimizes and persists preferences', async () => {
    renderWithProviders('/explore');
    const pandaBtn = document.querySelector('[data-panda-widget]') as HTMLButtonElement;
    fireEvent.click(pandaBtn);

    expect(screen.getByRole('dialog', { name: 'Panda learning companion' })).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Unmute panda sounds' }));
    fireEvent.click(screen.getByRole('button', { name: 'Disable panda animations' }));

    const saved = JSON.parse(window.localStorage.getItem(PANDA_PREFS_STORAGE_KEY) || '{}');
    expect(saved.soundEnabled).toBe(true);
    expect(saved.animationsEnabled).toBe(false);

    fireEvent.click(screen.getByRole('button', { name: 'Minimize panda widget' }));
    expect(screen.getByRole('button', { name: 'Show panda learning companion' })).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Show panda learning companion' }));
    expect(document.querySelector('[data-panda-widget]')).not.toBeNull();
  });
});
