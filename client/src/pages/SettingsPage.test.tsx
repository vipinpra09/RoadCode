// @vitest-environment jsdom

import { QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { PandaMascotProvider } from '../components/panda';
import { SettingsPage } from './SettingsPage';
import { queryClient } from '../lib/queryClient';

const mocks = vi.hoisted(() => ({
  logout: vi.fn(),
  navigate: vi.fn(),
  toast: vi.fn(),
  apiRequest: vi.fn(),
  setUser: vi.fn(),
  clerkLinked: false,
}));

vi.mock('react-router-dom', async () => {
  const actual = await vi.importActual<typeof import('react-router-dom')>('react-router-dom');
  return {
    ...actual,
    useNavigate: () => mocks.navigate,
  };
});

vi.mock('../hooks/useAuth', () => ({
  useAuth: () => ({
    user: {
      id: 'user-1',
      name: 'Test User',
      username: 'testuser',
      role: 'USER',
      status: 'ACTIVE',
      authProvider: mocks.clerkLinked ? 'LEGACY_LINKED' : 'LEGACY',
      clerkLinked: mocks.clerkLinked,
      hasPassword: true,
      createdAt: '2026-01-01T00:00:00.000Z',
      updatedAt: '2026-01-01T00:00:00.000Z',
    },
    setUser: mocks.setUser,
    refreshUser: vi.fn().mockResolvedValue(undefined),
    logout: mocks.logout,
    getClerkToken: vi.fn().mockResolvedValue(null),
    clearClerkSession: vi.fn().mockResolvedValue(undefined),
  }),
}));

vi.mock('../hooks/useTheme', () => ({
  useTheme: () => ({
    theme: 'light',
    setTheme: vi.fn(),
  }),
}));

vi.mock('../hooks/useToast', () => ({
  useToast: () => ({
    toast: mocks.toast,
  }),
}));

vi.mock('../lib/api', () => ({
  apiRequest: mocks.apiRequest,
}));

vi.mock('../components/privacy/DpdpRightsCenter', () => ({
  DpdpRightsCenter: () => <div data-testid="dpdp-center" />,
}));

describe('SettingsPage logout', () => {
  afterEach(() => {
    cleanup();
  });

  beforeEach(() => {
    queryClient.clear();
    mocks.clerkLinked = false;
    mocks.logout.mockReset();
    mocks.navigate.mockReset();
    mocks.toast.mockReset();
    mocks.apiRequest.mockReset();
    mocks.apiRequest.mockImplementation((path: string) => {
      if (path === '/users/preferences') {
        return Promise.resolve({
          dailyGoalMinutes: 60,
          preferredDifficulty: 'INTERMEDIATE',
          learningStyle: 'Project-first',
        });
      }
      return Promise.resolve({});
    });
  });

  it('logs out the user and redirects to /login on success', async () => {
    mocks.logout.mockResolvedValue(undefined);

    render(
      <MemoryRouter>
        <QueryClientProvider client={queryClient}>
          <PandaMascotProvider>
            <SettingsPage />
          </PandaMascotProvider>
        </QueryClientProvider>
      </MemoryRouter>,
    );

    fireEvent.click(screen.getByRole('button', { name: /log out/i }));

    await waitFor(() => {
      expect(mocks.logout).toHaveBeenCalledTimes(1);
      expect(mocks.toast).toHaveBeenCalledWith({
        title: 'Signed out',
        description: 'Your session has been revoked.',
      });
      expect(mocks.navigate).toHaveBeenCalledWith('/login');
    });
  });

  it('reports a retryable error and stays on Settings when logout fails', async () => {
    mocks.logout.mockRejectedValue(new Error('Network error'));

    render(
      <MemoryRouter>
        <QueryClientProvider client={queryClient}>
          <PandaMascotProvider>
            <SettingsPage />
          </PandaMascotProvider>
        </QueryClientProvider>
      </MemoryRouter>,
    );

    fireEvent.click(screen.getByRole('button', { name: /log out/i }));

    await waitFor(() => {
      expect(mocks.logout).toHaveBeenCalledTimes(1);
      expect(mocks.toast).toHaveBeenCalledWith({
        variant: 'error',
        title: 'Sign-out failed',
        description: 'Your session may still be active. Please try signing out again.',
      });
      expect(mocks.navigate).not.toHaveBeenCalled();
    });
  });

  it('warns when local logout succeeds but Clerk provider sign-out fails', async () => {
    mocks.logout.mockResolvedValue({ providerSignOutFailed: true });

    render(
      <MemoryRouter>
        <QueryClientProvider client={queryClient}>
          <PandaMascotProvider>
            <SettingsPage />
          </PandaMascotProvider>
        </QueryClientProvider>
      </MemoryRouter>,
    );

    fireEvent.click(screen.getByRole('button', { name: /log out/i }));

    await waitFor(() => {
      expect(mocks.toast).toHaveBeenCalledWith({
        variant: 'warning',
        title: 'Signed out of RoadCode',
        description: expect.stringContaining('Clerk session could not be ended'),
      });
      expect(mocks.navigate).toHaveBeenCalledWith('/login');
    });
  });

  it('does not offer unlink when Clerk is the only available sign-in method', async () => {
    mocks.clerkLinked = true;
    mocks.apiRequest.mockImplementation((path: string) =>
      Promise.resolve(
        path === '/auth/clerk/unlink-policy'
          ? {
              allowed: false,
              reason: 'Clerk cannot be unlinked because it is your only available sign-in method.',
            }
          : {
              dailyGoalMinutes: 60,
              preferredDifficulty: 'INTERMEDIATE',
              learningStyle: 'Project-first',
            },
      ),
    );
    render(
      <MemoryRouter>
        <QueryClientProvider client={queryClient}>
          <PandaMascotProvider>
            <SettingsPage />
          </PandaMascotProvider>
        </QueryClientProvider>
      </MemoryRouter>,
    );
    expect(await screen.findByText(/only available sign-in method/i)).toBeTruthy();
    expect(screen.queryByRole('button', { name: /unlink clerk/i })).toBeNull();
  });

  it('directs an eligible restricted user to the password entry after unlinking', async () => {
    mocks.clerkLinked = true;
    mocks.logout.mockResolvedValue({ providerSignOutFailed: false });
    mocks.apiRequest.mockImplementation((path: string) =>
      Promise.resolve(
        path === '/auth/clerk/unlink-policy'
          ? { allowed: true, loginPath: '/admin' }
          : path === '/auth/clerk/unlink'
            ? { unlinked: true, loginPath: '/admin' }
            : {
                dailyGoalMinutes: 60,
                preferredDifficulty: 'INTERMEDIATE',
                learningStyle: 'Project-first',
              },
      ),
    );
    render(
      <MemoryRouter>
        <QueryClientProvider client={queryClient}>
          <PandaMascotProvider>
            <SettingsPage />
          </PandaMascotProvider>
        </QueryClientProvider>
      </MemoryRouter>,
    );
    const unlinkButton = await screen.findByRole('button', { name: /unlink clerk/i });
    fireEvent.change(screen.getByLabelText('Current RoadCode Password'), {
      target: { value: 'StrongPass123!' },
    });
    fireEvent.click(unlinkButton);
    await waitFor(() => {
      expect(mocks.apiRequest).toHaveBeenCalledWith('/auth/clerk/unlink', {
        method: 'POST',
        body: JSON.stringify({ currentPassword: 'StrongPass123!' }),
      });
      expect(mocks.navigate).toHaveBeenCalledWith('/admin', { replace: true });
    });
  });
});
