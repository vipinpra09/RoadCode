import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  isOnboardingPending,
  markOnboardingCompleted,
  markOnboardingPending,
  OnboardingGuideModal,
  openOnboardingGuide,
} from './OnboardingGuideModal';

function renderModal(userId = 'user-1', userName = 'Ananya') {
  return render(
    <MemoryRouter>
      <OnboardingGuideModal userId={userId} userName={userName} />
    </MemoryRouter>,
  );
}

beforeEach(() => {
  localStorage.clear();
});

afterEach(() => {
  cleanup();
  localStorage.clear();
});

describe('OnboardingGuideModal', () => {
  it('stays hidden for returning users without a pending onboarding flag', () => {
    renderModal('user-existing', 'Alex');
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('opens automatically for a newly registered user and greets them by name', () => {
    markOnboardingPending('user-new');
    renderModal('user-new', 'Ananya');

    expect(screen.getByRole('dialog')).toBeTruthy();
    expect(screen.getByText('Welcome to RoadCode, Ananya!')).toBeTruthy();
    expect(screen.getByText('Step 1 of 6')).toBeTruthy();
  });

  it('navigates forward, backward, and completes while persisting state', () => {
    markOnboardingPending('user-new');
    renderModal('user-new', 'Ananya');

    fireEvent.click(screen.getByRole('button', { name: /Next/i }));
    expect(screen.getByText('Step 2 of 6')).toBeTruthy();
    expect(screen.getByText('Create, Explore, or Import Roadmaps')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: /Back/i }));
    expect(screen.getByText('Step 1 of 6')).toBeTruthy();

    // Jump to final step via keyboard ArrowRight
    for (let i = 0; i < 5; i++) {
      fireEvent.keyDown(window, { key: 'ArrowRight' });
    }
    expect(screen.getByText('Step 6 of 6')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: /Get Started/i }));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(isOnboardingPending('user-new')).toBe(false);
  });

  it('skips cleanly and does not reopen automatically after dismissal', () => {
    markOnboardingPending('user-skip');
    const { unmount } = renderModal('user-skip', 'Sam');

    fireEvent.click(screen.getByRole('button', { name: /Skip tour/i }));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(isOnboardingPending('user-skip')).toBe(false);

    unmount();
    renderModal('user-skip', 'Sam');
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('reopens from step 1 when openOnboardingGuide is triggered', () => {
    markOnboardingCompleted('user-replay');
    renderModal('user-replay', 'Dev');
    expect(screen.queryByRole('dialog')).toBeNull();

    act(() => {
      openOnboardingGuide();
    });
    expect(screen.getByRole('dialog')).toBeTruthy();
    expect(screen.getByText('Step 1 of 6')).toBeTruthy();
  });
});
