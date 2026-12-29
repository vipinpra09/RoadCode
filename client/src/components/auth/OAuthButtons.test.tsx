// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { OAuthButtons } from './OAuthButtons';

const state = vi.hoisted(() => {
  type Attempt = {
    id?: string;
    reset: () => Promise<{ error: { message: string } | null }>;
    sso: () => Promise<{ error: { message: string } | null }>;
  };

  return {
    isLoaded: true,
    hookSignIn: undefined as Record<string, unknown> | null | undefined,
    clerk: {
      loaded: undefined as boolean | undefined,
      client: { signIn: { __internal_future: null as Attempt | null } },
    },
  };
});

const { clerk } = state;

vi.mock('@clerk/react', () => ({
  useClerk: () => state.clerk,
  useAuth: () => ({ isLoaded: state.isLoaded }),
  useSignIn: () => ({
    signIn: state.hookSignIn !== undefined ? state.hookSignIn : state.clerk.client.signIn.__internal_future,
  }),
}));

afterEach(() => {
  cleanup();
  state.isLoaded = true;
  state.hookSignIn = undefined;
  state.clerk.loaded = undefined;
});

describe('OAuth buttons', () => {
  it('uses the replacement Clerk attempt immediately when retrying legacy verification', async () => {
    const freshSso = vi.fn().mockResolvedValue({ error: null });
    const staleSso = vi.fn();
    const reset = vi.fn(async () => {
      clerk.client.signIn = { __internal_future: { reset: vi.fn(), sso: freshSso } };
      return { error: null };
    });
    clerk.client.signIn = { __internal_future: { id: 'stale-attempt', reset, sso: staleSso } };

    render(<OAuthButtons redirectUrl="/verify-clerk" labelPrefix="Verify" />);
    fireEvent.click(screen.getByRole('button', { name: 'Verify with Google' }));

    await waitFor(() => expect(freshSso).toHaveBeenCalledWith({
      strategy: 'oauth_google',
      redirectCallbackUrl: new URL('/sso-callback', window.location.origin).href,
      redirectUrl: new URL('/verify-clerk', window.location.origin).href,
    }));
    expect(reset).toHaveBeenCalledTimes(1);
    expect(staleSso).not.toHaveBeenCalled();
  });

  it('shows a Clerk error and allows another attempt', async () => {
    const message = 'This OAuth connection is unavailable.';
    const sso = vi.fn().mockResolvedValue({ error: { message } });
    clerk.client.signIn = { __internal_future: { reset: vi.fn(), sso } };
    const onError = vi.fn();

    render(<OAuthButtons redirectUrl="/onboarding" onError={onError} />);
    const github = screen.getByRole('button', { name: 'Continue with GitHub' }) as HTMLButtonElement;
    fireEvent.click(github);

    await waitFor(() => expect(onError).toHaveBeenCalledWith(message));
    expect(github.disabled).toBe(false);
  });

  it('extracts detailed longMessage from wrapped ClerkAPIResponseError', async () => {
    const detailed = 'OAuth redirect URI is not allowed for this instance.';
    const sso = vi.fn().mockResolvedValue({
      error: {
        code: 'api_response_error',
        message: 'Generic wrapper error',
        errors: [{ code: 'oauth_error', longMessage: detailed }],
      },
    });
    clerk.client.signIn = { __internal_future: { reset: vi.fn(), sso } };
    const onError = vi.fn();

    render(<OAuthButtons redirectUrl="/onboarding" onError={onError} />);
    fireEvent.click(screen.getByRole('button', { name: 'Continue with Google' }));

    await waitFor(() => expect(onError).toHaveBeenCalledWith(detailed));
  });

  it('keeps OAuth buttons disabled while Clerk is not ready even if useSignIn returns a proxy object', () => {
    state.isLoaded = false;
    state.clerk.loaded = false;
    state.clerk.client.signIn = { __internal_future: null };
    state.hookSignIn = { sso: vi.fn(), reset: vi.fn() };

    render(<OAuthButtons redirectUrl="/onboarding" />);
    const google = screen.getByRole('button', { name: 'Continue with Google' }) as HTMLButtonElement;
    const github = screen.getByRole('button', { name: 'Continue with GitHub' }) as HTMLButtonElement;
    expect(google.disabled).toBe(true);
    expect(github.disabled).toBe(true);
  });
});
