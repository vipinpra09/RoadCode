// @vitest-environment jsdom
import { QueryClientProvider } from '@tanstack/react-query';
import { PRIVACY_CONTACT } from '@roadcode/shared';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  readHighScore,
  readUnlockedAchievements,
  writeHighScore,
  writeUnlockedAchievements,
} from '../components/bamboo-run/types';
import {
  isOnboardingPending,
  markOnboardingCompleted,
  markOnboardingPending,
} from '../components/onboarding/OnboardingGuideModal';
import { PANDA_SEEN_EVENTS_STORAGE_KEY } from '../components/panda/types';
import { DpdpRightsCenter } from '../components/privacy/DpdpRightsCenter';
import {
  createInitialSaveData,
  readGardenSave,
  saveGardenProgress,
} from '../garden/persistence/gardenSave';
import { ANALYTICS_PREFERENCE_KEY } from './analyticsPreference';
import { clearAccountBrowserData } from './accountStorage';
import { PENDING_CHALLENGE_STORAGE_KEY } from './clerkConfig';
import { queryClient } from './queryClient';

const mocks = vi.hoisted(() => ({
  apiRequest: vi.fn(),
  toast: vi.fn(),
  setUser: vi.fn(),
  navigate: vi.fn(),
  clearClerkSession: vi.fn(),
}));

vi.mock('react-router-dom', async () => {
  const actual = await vi.importActual<typeof import('react-router-dom')>('react-router-dom');
  return { ...actual, useNavigate: () => mocks.navigate };
});

vi.mock('../hooks/useAuth', () => ({
  useAuth: () => ({
    user: { id: 'deleted-user', username: 'deleted_u', hasPassword: true },
    setUser: mocks.setUser,
    getClerkToken: vi.fn().mockResolvedValue(null),
    clearClerkSession: mocks.clearClerkSession,
  }),
}));

vi.mock('../hooks/useToast', () => ({
  useToast: () => ({ toast: mocks.toast }),
}));

vi.mock('./api', () => ({
  ApiError: class ApiError extends Error {},
  apiRequest: mocks.apiRequest,
  setCsrfToken: vi.fn(),
}));

function seedAccountData() {
  saveGardenProgress(createInitialSaveData(), 'deleted-user');
  saveGardenProgress(createInitialSaveData(), 'other-user');
  saveGardenProgress(createInitialSaveData());

  writeHighScore(320, 'deleted-user');
  writeUnlockedAchievements(['first_100'], 'deleted-user');
  writeHighScore(990, 'other-user');
  writeUnlockedAchievements(['other_badge'], 'other-user');
  writeHighScore(150);

  markOnboardingPending('deleted-user');
  markOnboardingCompleted('other-user');

  window.sessionStorage.setItem(PENDING_CHALLENGE_STORAGE_KEY, '{"x":1}');
  window.sessionStorage.setItem(PANDA_SEEN_EVENTS_STORAGE_KEY, '["evt-1"]');
  window.localStorage.setItem(ANALYTICS_PREFERENCE_KEY, 'allowed');
}

describe('Account browser data cleanup on erasure', () => {
  beforeEach(() => {
    window.localStorage.clear();
    window.sessionStorage.clear();
    queryClient.clear();
    mocks.apiRequest.mockReset();
    mocks.toast.mockReset();
    mocks.setUser.mockReset();
    mocks.navigate.mockReset();
    mocks.clearClerkSession.mockResolvedValue(undefined);
  });

  afterEach(() => {
    cleanup();
  });

  it('clears only the target account browser data and preserves guest, other accounts, and device prefs', () => {
    seedAccountData();

    clearAccountBrowserData('deleted-user');

    expect(readGardenSave('deleted-user').status).toBe('missing');
    expect(readGardenSave('other-user').status).toBe('saved');
    expect(readGardenSave().status).toBe('saved');

    expect(readHighScore('deleted-user')).toBe(0);
    expect(readUnlockedAchievements('deleted-user')).toEqual([]);
    expect(readHighScore('other-user')).toBe(990);
    expect(readUnlockedAchievements('other-user')).toEqual(['other_badge']);
    expect(readHighScore()).toBe(150);

    expect(isOnboardingPending('deleted-user')).toBe(false);
    expect(window.localStorage.getItem('roadcode_onboarding_completed_other-user')).toBe('1');
    expect(window.sessionStorage.getItem(PENDING_CHALLENGE_STORAGE_KEY)).toBeNull();
    expect(window.sessionStorage.getItem(PANDA_SEEN_EVENTS_STORAGE_KEY)).toBeNull();
    expect(window.localStorage.getItem(ANALYTICS_PREFERENCE_KEY)).toBe('allowed');
  });

  it('clears local data only after successful erasure and displays TinyFish disclosure & verified contact', async () => {
    seedAccountData();
    mocks.apiRequest.mockImplementation((path: string, init?: RequestInit) => {
      if (path === '/privacy/consent') {
        return Promise.resolve({
          noticeVersion: '2026.1',
          current: {
            CORE_ACCOUNT: { granted: true, updatedAt: null, noticeVersion: '2026.1' },
            AI_PROCESSING: { granted: false, updatedAt: null, noticeVersion: '2026.1' },
            EXTERNAL_INTEGRATIONS: { granted: false, updatedAt: null, noticeVersion: '2026.1' },
          },
          history: [],
        });
      }
      if (path === '/privacy/nominee') return Promise.resolve({ nominee: null });
      if (path === '/privacy/grievances') {
        return Promise.resolve({
          officer: {
            name: PRIVACY_CONTACT.officerName,
            email: PRIVACY_CONTACT.email,
            address: PRIVACY_CONTACT.address,
            acknowledgementSlaHours: 24,
            resolutionSlaDays: 7,
          },
          tickets: [],
        });
      }
      if (path === '/privacy/account' && init?.method === 'DELETE') {
        return Promise.reject(new Error('Wrong password'));
      }
      return Promise.resolve({});
    });

    render(
      <MemoryRouter>
        <QueryClientProvider client={queryClient}>
          <DpdpRightsCenter />
        </QueryClientProvider>
      </MemoryRouter>,
    );

    expect(screen.getByText(/TinyFish Search API/i)).toBeTruthy();
    expect(await screen.findByText(new RegExp(PRIVACY_CONTACT.email))).toBeTruthy();

    fireEvent.change(screen.getByLabelText(/Current Password/i), {
      target: { value: 'WrongPass!' },
    });
    fireEvent.change(screen.getByLabelText(/Type DELETE to confirm/i), {
      target: { value: 'DELETE' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Permanently Erase My Data/i }));

    await waitFor(() => {
      expect(mocks.toast).toHaveBeenCalledWith(
        expect.objectContaining({ title: 'Account erasure failed' }),
      );
    });
    // Failed erasure must NOT wipe local Garden progress
    expect(readGardenSave('deleted-user').status).toBe('saved');

    // Now simulate successful erasure
    mocks.apiRequest.mockImplementation((path: string, init?: RequestInit) => {
      if (path === '/privacy/account' && init?.method === 'DELETE') {
        return Promise.resolve({
          erased: true,
          scope: { roadcodeDataDeleted: true, clerkIdentityStatus: 'failed' },
        });
      }
      return Promise.resolve({});
    });

    fireEvent.click(screen.getByRole('button', { name: /Permanently Erase My Data/i }));

    await waitFor(() => {
      expect(readGardenSave('deleted-user').status).toBe('missing');
      expect(readHighScore('deleted-user')).toBe(0);
      expect(readGardenSave('other-user').status).toBe('saved');
      expect(mocks.toast).toHaveBeenCalledWith(
        expect.objectContaining({
          description: expect.stringContaining(PRIVACY_CONTACT.email),
        }),
      );
      expect(mocks.navigate).toHaveBeenCalledWith('/');
    });
  });
});
