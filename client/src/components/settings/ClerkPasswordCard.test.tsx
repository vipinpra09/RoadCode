// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ClerkPasswordCard } from './ClerkPasswordCard';

const mocks = vi.hoisted(() => ({
  isLoaded: true,
  isSignedIn: true,
  toast: vi.fn(),
  reverificationResult: undefined as { passwordReset?: boolean } | undefined,
  reverificationError: null as unknown,
  cancelledError: false,
  clerk: {
    loaded: true,
    status: 'ready',
    __internal_environment: {
      userSettings: {
        passwordSettings: {
          min_length: 8,
          require_uppercase: true,
          require_lowercase: true,
          require_numbers: true,
          require_special_char: true,
        },
      },
    },
  },
  clerkUser: {
    id: 'user_1',
    username: 'old_clerk_name' as string | null,
    primaryEmailAddress: { emailAddress: 'learner@example.com' },
    passwordEnabled: false,
    updatePassword: vi.fn(),
    update: vi.fn(),
    reload: vi.fn(),
  } as {
    id: string;
    username: string | null;
    primaryEmailAddress?: { emailAddress: string } | null;
    passwordEnabled: boolean;
    updatePassword: ReturnType<typeof vi.fn>;
    update: ReturnType<typeof vi.fn>;
    reload: ReturnType<typeof vi.fn>;
  } | null,
}));

vi.mock('@clerk/react', () => ({
  useClerk: () => mocks.clerk,
  useAuth: () => ({ isLoaded: mocks.isLoaded, isSignedIn: mocks.isSignedIn }),
  useUser: () => ({ user: mocks.clerkUser }),
  useReverification:
    (
      fetcher: (...args: unknown[]) => unknown,
      options?: { passReverificationResult?: boolean },
    ) =>
    async (...args: unknown[]) => {
      if (mocks.reverificationError) throw mocks.reverificationError;
      return options?.passReverificationResult
        ? fetcher(mocks.reverificationResult, ...args)
        : fetcher(...args);
    },
}));

vi.mock('@clerk/react/errors', () => ({
  isReverificationCancelledError: () => mocks.cancelledError,
}));

vi.mock('../../hooks/useToast', () => ({
  useToast: () => ({ toast: mocks.toast }),
}));

beforeEach(() => {
  vi.clearAllMocks();
  mocks.isLoaded = true;
  mocks.isSignedIn = true;
  mocks.reverificationResult = undefined;
  mocks.reverificationError = null;
  mocks.cancelledError = false;
  mocks.clerk.loaded = true;
  mocks.clerk.status = 'ready';
  mocks.clerkUser = {
    id: 'user_1',
    username: 'old_clerk_name',
    primaryEmailAddress: { emailAddress: 'learner@example.com' },
    passwordEnabled: false,
    updatePassword: vi.fn().mockResolvedValue({}),
    update: vi.fn().mockResolvedValue({}),
    reload: vi.fn().mockResolvedValue({ passwordEnabled: true }),
  };
});

afterEach(cleanup);

describe('ClerkPasswordCard', () => {
  it('lets an OAuth-only user set a password without asking for a current password', async () => {
    render(<ClerkPasswordCard />);

    expect(screen.getByText('Set Password')).toBeTruthy();
    expect(screen.queryByLabelText(/current password/i)).toBeNull();

    // Weak password is rejected client-side before calling Clerk.
    fireEvent.change(screen.getByLabelText(/^new password$/i), { target: { value: 'weakpass' } });
    fireEvent.change(screen.getByLabelText(/confirm new password/i), { target: { value: 'weakpass' } });
    fireEvent.click(screen.getByRole('button', { name: /save password/i }));
    expect(await screen.findByRole('alert')).toBeTruthy();
    expect(mocks.clerkUser?.updatePassword).not.toHaveBeenCalled();

    // Mismatched password is rejected client-side.
    fireEvent.change(screen.getByLabelText(/^new password$/i), { target: { value: 'StrongPass!1' } });
    fireEvent.change(screen.getByLabelText(/confirm new password/i), { target: { value: 'StrongPass!2' } });
    fireEvent.click(screen.getByRole('button', { name: /save password/i }));
    expect((await screen.findByRole('alert')).textContent).toContain('do not match');
    expect(mocks.clerkUser?.updatePassword).not.toHaveBeenCalled();

    // Valid password saves and clears fields.
    fireEvent.change(screen.getByLabelText(/confirm new password/i), { target: { value: 'StrongPass!1' } });
    fireEvent.click(screen.getByRole('button', { name: /save password/i }));

    await waitFor(() =>
      expect(mocks.clerkUser?.updatePassword).toHaveBeenCalledWith({
        newPassword: 'StrongPass!1',
        signOutOfOtherSessions: true,
      }),
    );
    expect(mocks.toast).toHaveBeenCalledWith(
      expect.objectContaining({ variant: 'success', title: 'Password set' }),
    );
    expect((screen.getByLabelText(/^new password$/i) as HTMLInputElement).value).toBe('');
  });

  it('requires current password when the user already has a Clerk password', async () => {
    mocks.clerkUser!.passwordEnabled = true;

    render(<ClerkPasswordCard />);

    expect(screen.getByText('Change Password')).toBeTruthy();
    fireEvent.change(screen.getByLabelText(/^new password$/i), { target: { value: 'StrongPass!1' } });
    fireEvent.change(screen.getByLabelText(/confirm new password/i), { target: { value: 'StrongPass!1' } });
    fireEvent.click(screen.getByRole('button', { name: /update password/i }));

    expect((await screen.findByRole('alert')).textContent).toContain('current password');
    expect(mocks.clerkUser?.updatePassword).not.toHaveBeenCalled();

    fireEvent.change(screen.getByLabelText(/current password/i), { target: { value: 'OldPass!1' } });
    fireEvent.click(screen.getByRole('button', { name: /update password/i }));

    await waitFor(() =>
      expect(mocks.clerkUser?.updatePassword).toHaveBeenCalledWith({
        currentPassword: 'OldPass!1',
        newPassword: 'StrongPass!1',
        signOutOfOtherSessions: true,
      }),
    );
  });

  it('reloads instead of re-sending updatePassword when reverification already reset the password', async () => {
    mocks.reverificationResult = { passwordReset: true };

    render(<ClerkPasswordCard />);

    fireEvent.change(screen.getByLabelText(/^new password$/i), { target: { value: 'StrongPass!1' } });
    fireEvent.change(screen.getByLabelText(/confirm new password/i), { target: { value: 'StrongPass!1' } });
    fireEvent.click(screen.getByRole('button', { name: /save password/i }));

    await waitFor(() => expect(mocks.clerkUser?.reload).toHaveBeenCalledTimes(1));
    expect(mocks.clerkUser?.updatePassword).not.toHaveBeenCalled();
  });

  it('shows a calm notice when reverification is cancelled and surfaces Clerk errors', async () => {
    mocks.reverificationError = new Error('cancelled');
    mocks.cancelledError = true;

    render(<ClerkPasswordCard />);

    fireEvent.change(screen.getByLabelText(/^new password$/i), { target: { value: 'StrongPass!1' } });
    fireEvent.change(screen.getByLabelText(/confirm new password/i), { target: { value: 'StrongPass!1' } });
    fireEvent.click(screen.getByRole('button', { name: /save password/i }));

    expect((await screen.findByRole('alert')).textContent).toContain('Verification was cancelled');

    mocks.cancelledError = false;
    mocks.reverificationError = {
      code: 'api_response_error',
      errors: [{ longMessage: 'Password has been found in an online data breach.' }],
    };
    fireEvent.click(screen.getByRole('button', { name: /save password/i }));

    expect((await screen.findByRole('alert')).textContent).toContain('online data breach');
  });

  it('explains how to proceed when the Clerk session is not active', () => {
    mocks.isSignedIn = false;
    mocks.clerkUser = null;

    render(<ClerkPasswordCard />);

    expect(screen.getByText(/session isn't active in this tab/i)).toBeTruthy();
    expect(screen.queryByRole('button', { name: /save password/i })).toBeNull();
  });

  it('fails loudly instead of toasting success if passwordEnabled stays false after reload', async () => {
    mocks.clerkUser!.reload.mockResolvedValue({ passwordEnabled: false });

    render(<ClerkPasswordCard />);

    fireEvent.change(screen.getByLabelText(/^new password$/i), { target: { value: 'StrongPass!1' } });
    fireEvent.change(screen.getByLabelText(/confirm new password/i), { target: { value: 'StrongPass!1' } });
    fireEvent.click(screen.getByRole('button', { name: /save password/i }));

    expect((await screen.findByRole('alert')).textContent).toContain('was not enabled');
    expect(mocks.toast).not.toHaveBeenCalled();
  });

  it('warns when RoadCode handle differs from sign-in username and lets the user sync it', async () => {
    render(<ClerkPasswordCard roadcodeUsername="demo" />);

    expect(screen.getByText('old_clerk_name')).toBeTruthy();
    expect(screen.getByText('learner@example.com')).toBeTruthy();
    expect(screen.getByText(/@demo/)).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: /update sign-in username to demo/i }));
    await waitFor(() => expect(mocks.clerkUser?.update).toHaveBeenCalledWith({ username: 'demo' }));
    expect(mocks.clerkUser?.reload).toHaveBeenCalledTimes(1);
    expect(mocks.toast).toHaveBeenCalledWith(
      expect.objectContaining({ variant: 'success', title: 'Sign-in username updated' }),
    );
  });
});
