// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { OAuthButtons } from './OAuthButtons';

const { clerk } = vi.hoisted(() => {
  type Attempt = {
    id?: string;
    reset: () => Promise<{ error: { message: string } | null }>;
    sso: () => Promise<{ error: { message: string } | null }>;
  };

  return { clerk: { client: { signIn: { __internal_future: null as Attempt | null } } } };
});

vi.mock('@clerk/react', () => ({
  useClerk: () => clerk,
  useAuth: () => ({ isLoaded: true }),
  useSignIn: () => ({ signIn: clerk.client.signIn.__internal_future }),
}));

afterEach(cleanup);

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
});
