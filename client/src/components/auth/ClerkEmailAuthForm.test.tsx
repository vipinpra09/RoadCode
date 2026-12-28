// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ClerkEmailAuthForm } from './ClerkEmailAuthForm';

const mocks = vi.hoisted(() => ({
  navigate: vi.fn(),
  isLoaded: true,
  isSignedIn: false,
  clerk: {
    __internal_environment: {
      userSettings: {
        passwordSettings: { min_length: 15 },
      },
    },
    signOut: vi.fn(),
    client: {
      signIn: { __internal_future: null as Record<string, unknown> | null },
      signUp: { __internal_future: null as Record<string, unknown> | null },
    },
  },
}));

vi.mock('react-router-dom', async () => {
  const actual = await vi.importActual<typeof import('react-router-dom')>('react-router-dom');
  return { ...actual, useNavigate: () => mocks.navigate };
});

vi.mock('@clerk/react', () => ({
  useClerk: () => mocks.clerk,
  useAuth: () => ({ isLoaded: mocks.isLoaded, isSignedIn: mocks.isSignedIn }),
}));

function makeSignUpAttempt(overrides: Record<string, unknown> = {}) {
  return {
    id: undefined as string | undefined,
    status: 'missing_requirements',
    missingFields: ['username', 'password'],
    unverifiedFields: ['email_address'],
    reset: vi.fn().mockResolvedValue({ error: null }),
    create: vi.fn().mockResolvedValue({ error: null }),
    update: vi.fn().mockResolvedValue({ error: null }),
    finalize: vi.fn().mockResolvedValue({ error: null }),
    verifications: {
      sendEmailCode: vi.fn().mockResolvedValue({ error: null }),
      verifyEmailCode: vi.fn().mockResolvedValue({ error: null }),
    },
    ...overrides,
  };
}

function makeSignInAttempt(overrides: Record<string, unknown> = {}) {
  return {
    id: undefined as string | undefined,
    status: 'complete',
    supportedFirstFactors: [{ strategy: 'reset_password_email_code' }, { strategy: 'email_code' }],
    supportedSecondFactors: [{ strategy: 'email_code' }],
    reset: vi.fn().mockResolvedValue({ error: null }),
    create: vi.fn().mockResolvedValue({ error: null }),
    password: vi.fn().mockResolvedValue({ error: null }),
    finalize: vi.fn().mockResolvedValue({ error: null }),
    emailCode: {
      sendCode: vi.fn().mockResolvedValue({ error: null }),
      verifyCode: vi.fn().mockResolvedValue({ error: null }),
    },
    mfa: {
      sendEmailCode: vi.fn().mockResolvedValue({ error: null }),
      verifyEmailCode: vi.fn().mockResolvedValue({ error: null }),
    },
    resetPasswordEmailCode: {
      sendCode: vi.fn().mockResolvedValue({ error: null }),
      verifyCode: vi.fn().mockResolvedValue({ error: null }),
      submitPassword: vi.fn().mockResolvedValue({ error: null }),
    },
    ...overrides,
  };
}

beforeEach(() => {
  vi.clearAllMocks();
  mocks.isLoaded = true;
  mocks.isSignedIn = false;
  mocks.clerk.client.signIn = { __internal_future: makeSignInAttempt() };
  mocks.clerk.client.signUp = { __internal_future: makeSignUpAttempt() };
});

afterEach(cleanup);

describe('ClerkEmailAuthForm', () => {
  it('completes progressive sign-up: email -> OTP -> username & password', async () => {
    const freshSignUp = makeSignUpAttempt();
    const reset = vi.fn(async () => {
      mocks.clerk.client.signUp = { __internal_future: freshSignUp };
      return { error: null };
    });
    freshSignUp.create = vi.fn(async () => {
      freshSignUp.id = 'sua_1';
      return { error: null };
    });
    freshSignUp.verifications.verifyEmailCode = vi.fn(async () => {
      freshSignUp.unverifiedFields = [];
      freshSignUp.missingFields = ['username', 'password'];
      return { error: null };
    });
    freshSignUp.update = vi.fn(async () => {
      freshSignUp.missingFields = [];
      freshSignUp.status = 'complete';
      return { error: null };
    });
    mocks.clerk.client.signUp = { __internal_future: makeSignUpAttempt({ id: 'stale_sua', reset }) };

    render(
      <MemoryRouter>
        <ClerkEmailAuthForm mode="signup" />
      </MemoryRouter>,
    );

    // Invalid email blocked client-side
    fireEvent.change(screen.getByLabelText(/email address/i), { target: { value: 'not-an-email' } });
    fireEvent.click(screen.getByRole('button', { name: /send verification code/i }));
    await waitFor(() => expect(screen.getByRole('alert').textContent).toContain('valid email'));
    expect(reset).not.toHaveBeenCalled();

    // Valid email resets stale attempt, creates sign-up, and sends OTP
    fireEvent.change(screen.getByLabelText(/email address/i), { target: { value: 'learner@example.com' } });
    fireEvent.click(screen.getByRole('button', { name: /send verification code/i }));

    await waitFor(() => expect(screen.getByLabelText(/verification code/i)).toBeTruthy());
    expect(reset).toHaveBeenCalledTimes(1);
    expect(freshSignUp.create).toHaveBeenCalledWith({ emailAddress: 'learner@example.com' });
    expect(freshSignUp.verifications.sendEmailCode).toHaveBeenCalledTimes(1);

    // Verify OTP moves to username & password step with Clerk's min length (15)
    fireEvent.change(screen.getByLabelText(/verification code/i), { target: { value: '123456' } });
    fireEvent.click(screen.getByRole('button', { name: /verify email/i }));

    await waitFor(() => expect(screen.getByLabelText(/^password$/i)).toBeTruthy());
    expect(screen.getByText(/at least 15 characters/i)).toBeTruthy();

    // Rejects short password before calling update
    fireEvent.change(screen.getByLabelText(/^username$/i), { target: { value: 'alex_builds' } });
    fireEvent.change(screen.getByLabelText(/^password$/i), { target: { value: 'ShortPass1!' } });
    fireEvent.change(screen.getByLabelText(/confirm password/i), { target: { value: 'ShortPass1!' } });
    fireEvent.click(screen.getByRole('button', { name: /complete sign-up/i }));
    await waitFor(() => expect(screen.getByRole('alert').textContent).toContain('at least 15 characters'));
    expect(freshSignUp.update).not.toHaveBeenCalled();

    // Strong 15+ char password completes sign-up and routes to /onboarding
    fireEvent.change(screen.getByLabelText(/^password$/i), { target: { value: 'VeryStrongPass!2026' } });
    fireEvent.change(screen.getByLabelText(/confirm password/i), { target: { value: 'VeryStrongPass!2026' } });
    fireEvent.click(screen.getByRole('button', { name: /complete sign-up/i }));

    await waitFor(() => expect(freshSignUp.update).toHaveBeenCalledWith({
      username: 'alex_builds',
      password: 'VeryStrongPass!2026',
    }));
    await waitFor(() => expect(freshSignUp.finalize).toHaveBeenCalledTimes(1));
    expect(mocks.navigate).toHaveBeenCalledWith('/onboarding', { replace: true });
  });

  it('offers switch to sign-in when email already exists', async () => {
    const onModeChange = vi.fn();
    mocks.clerk.client.signUp = {
      __internal_future: makeSignUpAttempt({
        create: vi.fn().mockResolvedValue({ error: { code: 'form_identifier_exists', message: 'Taken' } }),
      }),
    };

    render(
      <MemoryRouter>
        <ClerkEmailAuthForm mode="signup" onModeChange={onModeChange} />
      </MemoryRouter>,
    );

    fireEvent.change(screen.getByLabelText(/email address/i), { target: { value: 'existing@example.com' } });
    fireEvent.click(screen.getByRole('button', { name: /send verification code/i }));

    await waitFor(() => expect(screen.getByRole('button', { name: /switch to sign in/i })).toBeTruthy());
    fireEvent.click(screen.getByRole('button', { name: /switch to sign in/i }));
    expect(onModeChange).toHaveBeenCalledWith('signin', 'existing@example.com');
  });

  it('signs in with password and handles Device Trust email OTP verification', async () => {
    const signIn = makeSignInAttempt();
    signIn.password = vi.fn(async () => {
      signIn.id = 'sia_trust';
      signIn.status = 'needs_client_trust';
      return { error: null };
    });
    signIn.mfa.verifyEmailCode = vi.fn(async () => {
      signIn.status = 'complete';
      return { error: null };
    });
    mocks.clerk.client.signIn = { __internal_future: signIn };

    render(
      <MemoryRouter>
        <ClerkEmailAuthForm mode="signin" />
      </MemoryRouter>,
    );

    fireEvent.change(screen.getByLabelText(/email or username/i), { target: { value: 'learner@example.com' } });
    fireEvent.change(screen.getByLabelText(/^password$/i), { target: { value: 'VeryStrongPass!2026' } });
    fireEvent.click(screen.getByRole('button', { name: /^sign in$/i }));

    await waitFor(() => expect(signIn.mfa.sendEmailCode).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(screen.getByLabelText(/verification code/i)).toBeTruthy());

    fireEvent.change(screen.getByLabelText(/verification code/i), { target: { value: '654321' } });
    fireEvent.click(screen.getByRole('button', { name: /verify & sign in/i }));

    await waitFor(() => expect(signIn.mfa.verifyEmailCode).toHaveBeenCalledWith({ code: '654321' }));
    await waitFor(() => expect(signIn.finalize).toHaveBeenCalledTimes(1));
    expect(mocks.navigate).toHaveBeenCalledWith('/onboarding', { replace: true });
  });

  it('supports passwordless sign-in via Email code (OTP) tab', async () => {
    const signIn = makeSignInAttempt();
    signIn.emailCode.sendCode = vi.fn(async () => {
      signIn.id = 'sia_otp';
      return { error: null };
    });
    signIn.emailCode.verifyCode = vi.fn(async () => {
      signIn.status = 'complete';
      return { error: null };
    });
    mocks.clerk.client.signIn = { __internal_future: signIn };

    render(
      <MemoryRouter>
        <ClerkEmailAuthForm mode="signin" />
      </MemoryRouter>,
    );

    fireEvent.click(screen.getByRole('tab', { name: /email code/i }));
    fireEvent.change(screen.getByLabelText(/email address/i), { target: { value: 'otp@example.com' } });
    fireEvent.click(screen.getByRole('button', { name: /send sign-in code/i }));

    await waitFor(() => expect(screen.getByLabelText(/verification code/i)).toBeTruthy());
    fireEvent.change(screen.getByLabelText(/verification code/i), { target: { value: '112233' } });
    fireEvent.click(screen.getByRole('button', { name: /verify & sign in/i }));

    await waitFor(() => expect(signIn.emailCode.verifyCode).toHaveBeenCalledWith({ code: '112233' }));
    await waitFor(() => expect(signIn.finalize).toHaveBeenCalledTimes(1));
  });

  it('supports forgot password via email reset OTP and new password', async () => {
    const signIn = makeSignInAttempt();
    signIn.create = vi.fn(async () => {
      signIn.id = 'sia_reset';
      return { error: null };
    });
    signIn.resetPasswordEmailCode.verifyCode = vi.fn(async () => {
      signIn.status = 'needs_new_password';
      return { error: null };
    });
    signIn.resetPasswordEmailCode.submitPassword = vi.fn(async () => {
      signIn.status = 'complete';
      return { error: null };
    });
    mocks.clerk.client.signIn = { __internal_future: signIn };

    render(
      <MemoryRouter>
        <ClerkEmailAuthForm mode="signin" />
      </MemoryRouter>,
    );

    fireEvent.click(screen.getByRole('button', { name: /forgot password/i }));
    fireEvent.change(screen.getByLabelText(/email address/i), { target: { value: 'reset@example.com' } });
    fireEvent.click(screen.getByRole('button', { name: /send reset code/i }));

    await waitFor(() => expect(screen.getByLabelText(/reset code/i)).toBeTruthy());
    fireEvent.change(screen.getByLabelText(/reset code/i), { target: { value: '998877' } });
    fireEvent.click(screen.getByRole('button', { name: /verify reset code/i }));

    await waitFor(() => expect(screen.getByLabelText(/^new password$/i)).toBeTruthy());
    fireEvent.change(screen.getByLabelText(/^new password$/i), { target: { value: 'BrandNewStrong!2026' } });
    fireEvent.change(screen.getByLabelText(/confirm new password/i), { target: { value: 'BrandNewStrong!2026' } });
    fireEvent.click(screen.getByRole('button', { name: /save new password/i }));

    await waitFor(() => expect(signIn.resetPasswordEmailCode.submitPassword).toHaveBeenCalledWith({
      password: 'BrandNewStrong!2026',
      signOutOfOtherSessions: true,
    }));
    await waitFor(() => expect(signIn.finalize).toHaveBeenCalledTimes(1));
  });

  it('shows continue/switch prompt when Clerk session is already active', () => {
    mocks.isSignedIn = true;
    render(
      <MemoryRouter>
        <ClerkEmailAuthForm mode="signin" />
      </MemoryRouter>,
    );

    expect(screen.getByText(/already verified/i)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /continue setup/i }));
    expect(mocks.navigate).toHaveBeenCalledWith('/onboarding', { replace: true });
  });
});
