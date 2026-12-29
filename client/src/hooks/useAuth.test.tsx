// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '../lib/api';
import { AuthProvider, useAuth } from './useAuth';

const mocks = vi.hoisted(() => ({
  apiRequest: vi.fn(),
  setCsrfToken: vi.fn(),
  signOut: vi.fn(),
  getToken: vi.fn(),
  clerkEnabled: true,
}));

vi.mock('@clerk/react', () => ({
  useClerk: () => ({ signOut: mocks.signOut }),
  useAuth: () => ({ getToken: mocks.getToken }),
  useReverification: (fn: unknown) => fn,
}));

vi.mock('./useClerkConfig', () => ({
  useClerkConfig: () => ({ enabled: mocks.clerkEnabled, ready: true }),
}));

vi.mock('../lib/api', async () => {
  const actual = await vi.importActual<typeof import('../lib/api')>('../lib/api');
  return {
    ...actual,
    apiRequest: mocks.apiRequest,
    setCsrfToken: mocks.setCsrfToken,
  };
});

function Probe() {
  const { user, loading, authError, refreshUser, logout } = useAuth();
  return (
    <div>
      <div data-testid="loading">{String(loading)}</div>
      <div data-testid="user">{user ? user.username : 'none'}</div>
      <div data-testid="auth-error">{authError ?? 'none'}</div>
      <button type="button" onClick={() => void refreshUser()}>
        Retry Auth
      </button>
      <button type="button" onClick={() => void logout()}>
        Do Logout
      </button>
    </div>
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  mocks.clerkEnabled = true;
  mocks.getToken.mockResolvedValue('tok');
  mocks.signOut.mockResolvedValue(undefined);
});

afterEach(cleanup);

describe('AuthProvider', () => {
  it('completes local logout and shows a retry banner when Clerk signOut fails', async () => {
    mocks.apiRequest.mockImplementation((path: string) => {
      if (path === '/auth/me') {
        return Promise.resolve({
          user: {
            id: 'u1',
            name: 'Alice',
            username: 'alice',
            role: 'USER',
            status: 'ACTIVE',
            authProvider: 'CLERK',
            clerkLinked: true,
            hasPassword: false,
            createdAt: '2026-01-01T00:00:00.000Z',
            updatedAt: '2026-01-01T00:00:00.000Z',
          },
          csrfToken: 'csrf-1',
        });
      }
      if (path === '/auth/logout') return Promise.resolve({ message: 'ok' });
      return Promise.resolve({});
    });
    mocks.signOut
      .mockRejectedValueOnce(new Error('Clerk unreachable'))
      .mockResolvedValueOnce(undefined);

    render(
      <AuthProvider>
        <Probe />
      </AuthProvider>,
    );

    await waitFor(() => expect(screen.getByTestId('user').textContent).toBe('alice'));
    fireEvent.click(screen.getByRole('button', { name: 'Do Logout' }));

    await waitFor(() => expect(screen.getByTestId('user').textContent).toBe('none'));
    expect(await screen.findByRole('alert')).toBeTruthy();
    expect(screen.getByRole('alert').textContent).toContain('Clerk identity session could not be ended');

    fireEvent.click(screen.getByRole('button', { name: /retry sign-out/i }));
    await waitFor(() => expect(screen.queryByRole('alert')).toBeNull());
    expect(mocks.signOut).toHaveBeenCalledTimes(2);
  });

  it('distinguishes transient 503 outage from 401 signed-out state', async () => {
    mocks.apiRequest
      .mockRejectedValueOnce(new ApiError('Service unavailable', 503, 'DATABASE_UNAVAILABLE'))
      .mockRejectedValueOnce(new ApiError('Service unavailable', 503, 'DATABASE_UNAVAILABLE'))
      .mockResolvedValueOnce({
        user: {
          id: 'u2',
          name: 'Bob',
          username: 'bob',
          role: 'USER',
          status: 'ACTIVE',
          createdAt: '2026-01-01T00:00:00.000Z',
          updatedAt: '2026-01-01T00:00:00.000Z',
        },
      });

    render(
      <AuthProvider>
        <Probe />
      </AuthProvider>,
    );

    await waitFor(() => expect(screen.getByTestId('auth-error').textContent).toBe('Service unavailable'));
    expect(screen.getByTestId('user').textContent).toBe('none');

    fireEvent.click(screen.getByRole('button', { name: 'Retry Auth' }));
    await waitFor(() => expect(screen.getByTestId('user').textContent).toBe('bob'));
    expect(screen.getByTestId('auth-error').textContent).toBe('none');
  });

  it('clears authError and treats 401 as signed out without retrying', async () => {
    mocks.apiRequest.mockRejectedValueOnce(new ApiError('Authentication required', 401, 'UNAUTHORIZED'));

    render(
      <AuthProvider>
        <Probe />
      </AuthProvider>,
    );

    await waitFor(() => expect(screen.getByTestId('loading').textContent).toBe('false'));
    expect(screen.getByTestId('user').textContent).toBe('none');
    expect(screen.getByTestId('auth-error').textContent).toBe('none');
    expect(mocks.apiRequest).toHaveBeenCalledTimes(1);
  });
});
