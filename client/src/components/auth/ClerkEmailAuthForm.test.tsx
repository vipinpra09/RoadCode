// @vitest-environment jsdom

import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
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
        passwordSettings: {
          min_length: 8,
          require_uppercase: true,
          require_lowercase: true,
          require_numbers: true,
          require_special_char: true,
        },
      },
    },
    session: null as Record<string, unknown> | null,
    user: null as Record<string, unknown> | null,
    setActive: vi.fn().mockResolvedValue(undefined),
    signOut: vi.fn().mockResolvedValue(undefined),
    client: {
      signedInSessions: [] as Array<Record<string, unknown>>,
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
  mocks.clerk.session = null;
  mocks.clerk.user = null;
  mocks.clerk.client.signedInSessions = [];
  mocks.clerk.client.signIn = { __internal_future: makeSignInAttempt() };
  mocks.clerk.client.signUp = { __internal_future: makeSignUpAttempt() };
});

afterEach(cleanup);

describe('ClerkEmailAuthForm', () => {
  it('completes progressive sign-up: email -> OTP -> username, password & legal consent', async () => {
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
      freshSignUp.missingFields = ['username', 'password', 'legal_accepted'];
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

    // Verify OTP moves to username, password & legal consent step with Clerk's live complexity rules
    fireEvent.change(screen.getByLabelText(/verification code/i), { target: { value: '123456' } });
    fireEvent.click(screen.getByRole('button', { name: /verify email/i }));

    await waitFor(() => expect(screen.getByLabelText(/^password$/i)).toBeTruthy());
    expect(screen.getByText(/at least 8 characters/i)).toBeTruthy();
    expect(screen.getByText(/uppercase & lowercase/i)).toBeTruthy();
    expect(screen.getByText(/one special character/i)).toBeTruthy();

    // Rejects password missing uppercase before calling update
    fireEvent.change(screen.getByLabelText(/^username$/i), { target: { value: 'alex_builds' } });
    fireEvent.change(screen.getByLabelText(/^password$/i), { target: { value: 'weakpass1!' } });
    fireEvent.change(screen.getByLabelText(/confirm password/i), { target: { value: 'weakpass1!' } });
    fireEvent.click(screen.getByRole('button', { name: /complete sign-up/i }));
    await waitFor(() => expect(screen.getByRole('alert').textContent).toContain('Uppercase & lowercase'));
    expect(freshSignUp.update).not.toHaveBeenCalled();

    // Rejects unchecked legal_accepted before calling update
    fireEvent.change(screen.getByLabelText(/^password$/i), { target: { value: 'StrongPass!1' } });
    fireEvent.change(screen.getByLabelText(/confirm password/i), { target: { value: 'StrongPass!1' } });
    fireEvent.click(screen.getByRole('button', { name: /complete sign-up/i }));
    await waitFor(() => expect(screen.getByRole('alert').textContent).toContain('Privacy Notice'));
    expect(freshSignUp.update).not.toHaveBeenCalled();

    // Accepting legal consent completes sign-up and routes to /onboarding
    fireEvent.click(screen.getByRole('checkbox'));
    fireEvent.click(screen.getByRole('button', { name: /complete sign-up/i }));

    await waitFor(() => expect(freshSignUp.update).toHaveBeenCalledWith({
      username: 'alex_builds',
      password: 'StrongPass!1',
      legalAccepted: true,
    }));
    await waitFor(() => expect(freshSignUp.finalize).toHaveBeenCalledTimes(1));
    expect(mocks.navigate).toHaveBeenCalledWith('/onboarding', { replace: true });
  });

  it('offers switch to sign-in when email already exists inside ClerkAPIResponseError wrapper', async () => {
    const onModeChange = vi.fn();
    mocks.clerk.client.signUp = {
      __internal_future: makeSignUpAttempt({
        create: vi.fn().mockResolvedValue({
          error: {
            code: 'api_response_error',
            errors: [{ code: 'form_identifier_exists', message: 'That email address is taken.' }],
          },
        }),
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

  it('shows recovery card instead of dead-end error when ClerkAPIResponseError returns session_exists', async () => {
    const onSessionBlockedChange = vi.fn();
    mocks.clerk.client.signIn = {
      __internal_future: makeSignInAttempt({
        password: vi.fn().mockResolvedValue({
          error: {
            code: 'api_response_error',
            message: "You're already signed in.",
            errors: [{ code: 'session_exists', message: "You're already signed in." }],
          },
        }),
      }),
    };

    render(
      <MemoryRouter>
        <ClerkEmailAuthForm mode="signin" onSessionBlockedChange={onSessionBlockedChange} />
      </MemoryRouter>,
    );

    fireEvent.change(screen.getByLabelText(/email or username/i), { target: { value: 'roadcode' } });
    fireEvent.change(screen.getByLabelText(/^password$/i), { target: { value: 'StrongPass!1' } });
    fireEvent.click(screen.getByRole('button', { name: /^sign in$/i }));

    expect(await screen.findByRole('button', { name: /continue to roadcode/i })).toBeTruthy();
    expect(screen.getByText(/you're already signed in/i)).toBeTruthy();
    expect(screen.queryByRole('alert')).toBeNull();
    await waitFor(() => expect(onSessionBlockedChange).toHaveBeenLastCalledWith(true));

    fireEvent.click(screen.getByRole('button', { name: /sign out & switch/i }));
    await waitFor(() => expect(mocks.clerk.signOut).toHaveBeenCalledWith(expect.any(Function)));
    expect(await screen.findByLabelText(/email or username/i)).toBeTruthy();
    await waitFor(() => expect(onSessionBlockedChange).toHaveBeenLastCalledWith(false));
  });

  it('activates a pending/existing Clerk session from client.signedInSessions when continuing', async () => {
    mocks.clerk.client.signedInSessions = [
      { id: 'sess_existing_1', status: 'pending', user: { username: 'roadcode' } },
    ];

    render(
      <MemoryRouter>
        <ClerkEmailAuthForm mode="signin" />
      </MemoryRouter>,
    );

    expect(screen.getByText('roadcode')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /continue to roadcode/i }));
    await waitFor(() => expect(mocks.clerk.setActive).toHaveBeenCalledWith({ session: 'sess_existing_1' }));
    expect(mocks.navigate).toHaveBeenCalledWith('/onboarding', { replace: true });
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

  it('shows continue/switch prompt when Clerk session is already active', async () => {
    mocks.isSignedIn = true;
    render(
      <MemoryRouter>
        <ClerkEmailAuthForm mode="signin" />
      </MemoryRouter>,
    );

    expect(screen.getByText(/you're already signed in/i)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /continue to roadcode/i }));
    await waitFor(() => expect(mocks.navigate).toHaveBeenCalledWith('/onboarding', { replace: true }));
  });

  it('does not leak stale sign-in error onto the already-signed-in panel when existingSession is returned', async () => {
    const onError = vi.fn();
    mocks.clerk.client.signIn = {
      __internal_future: makeSignInAttempt({
        password: vi.fn().mockImplementation(async () => {
          mocks.clerk.client.signedInSessions = [
            { id: 'sess_pending', status: 'pending', user: { primaryEmailAddress: { emailAddress: 'pending@example.com' } } },
            { id: 'sess_active', status: 'active', user: { primaryEmailAddress: { emailAddress: 'active@example.com' } } },
          ];
          return {
            error: {
              code: 'api_response_error',
              message: 'Could not complete sign-in. Please try again.',
              errors: [{ code: 'form_param_nil', message: 'Could not complete sign-in. Please try again.' }],
            },
          };
        }),
      }),
    };

    render(
      <MemoryRouter>
        <ClerkEmailAuthForm mode="signin" onError={onError} />
      </MemoryRouter>,
    );

    fireEvent.change(screen.getByLabelText(/email or username/i), { target: { value: 'active@example.com' } });
    fireEvent.change(screen.getByLabelText(/^password$/i), { target: { value: 'StrongPass!1' } });
    fireEvent.click(screen.getByRole('button', { name: /^sign in$/i }));

    await waitFor(() => expect(screen.getByText(/you're already signed in/i)).toBeTruthy());
    // Prefers active session over pending session
    expect(screen.getByText('active@example.com')).toBeTruthy();
    // No stale error message inside the recovery card
    expect(screen.queryByRole('alert')).toBeNull();
    expect(onError).toHaveBeenLastCalledWith(null);
  });

  it('handles attempt.existingSession cleanly without showing an error', async () => {
    mocks.clerk.client.signIn = {
      __internal_future: makeSignInAttempt({
        password: vi.fn().mockImplementation(async function (this: Record<string, unknown>) {
          this.status = 'needs_identifier';
          this.existingSession = { sessionId: 'sess_existing_99' };
          return { error: null };
        }),
      }),
    };

    render(
      <MemoryRouter>
        <ClerkEmailAuthForm mode="signin" />
      </MemoryRouter>,
    );

    fireEvent.change(screen.getByLabelText(/email or username/i), { target: { value: 'learner@example.com' } });
    fireEvent.change(screen.getByLabelText(/^password$/i), { target: { value: 'StrongPass!1' } });
    fireEvent.click(screen.getByRole('button', { name: /^sign in$/i }));

    await waitFor(() => expect(screen.getByText(/you're already signed in/i)).toBeTruthy());
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('offers Forgot password shortcut on signup when email already exists and opens reset step on login', async () => {
    mocks.clerk.client.signUp = {
      __internal_future: makeSignUpAttempt({
        create: vi.fn().mockResolvedValue({
          error: {
            code: 'api_response_error',
            errors: [{ code: 'form_identifier_exists', message: 'That email address is taken.' }],
          },
        }),
      }),
    };

    render(
      <MemoryRouter>
        <ClerkEmailAuthForm mode="signup" />
      </MemoryRouter>,
    );

    fireEvent.change(screen.getByLabelText(/email address/i), { target: { value: 'taken@example.com' } });
    fireEvent.click(screen.getByRole('button', { name: /send verification code/i }));

    await waitFor(() => expect(screen.getByRole('button', { name: /forgot password/i })).toBeTruthy());
    fireEvent.click(screen.getByRole('button', { name: /forgot password/i }));
    expect(mocks.navigate).toHaveBeenCalledWith('/login', {
      state: { email: 'taken@example.com', openReset: true },
    });

    cleanup();

    render(
      <MemoryRouter initialEntries={[{ pathname: '/login', state: { email: 'taken@example.com', openReset: true } }]}>
        <ClerkEmailAuthForm mode="signin" />
      </MemoryRouter>,
    );

    expect(screen.getByRole('button', { name: /send reset code/i })).toBeTruthy();
    expect((screen.getByLabelText(/email address/i) as HTMLInputElement).value).toBe('taken@example.com');
  });

  it('shows live password match indicator during sign-up credential step', async () => {
    const signUp = makeSignUpAttempt();
    signUp.create = vi.fn(async () => {
      signUp.id = 'sua_match';
      return { error: null };
    });
    signUp.verifications.verifyEmailCode = vi.fn(async () => {
      signUp.unverifiedFields = [];
      signUp.missingFields = ['password'];
      return { error: null };
    });
    mocks.clerk.client.signUp = { __internal_future: signUp };

    render(
      <MemoryRouter>
        <ClerkEmailAuthForm mode="signup" />
      </MemoryRouter>,
    );

    fireEvent.change(screen.getByLabelText(/email address/i), { target: { value: 'match@example.com' } });
    fireEvent.click(screen.getByRole('button', { name: /send verification code/i }));
    await waitFor(() => expect(screen.getByLabelText(/verification code/i)).toBeTruthy());
    fireEvent.change(screen.getByLabelText(/verification code/i), { target: { value: '123456' } });
    fireEvent.click(screen.getByRole('button', { name: /verify email/i }));
    await waitFor(() => expect(screen.getByLabelText(/^password$/i)).toBeTruthy());

    fireEvent.change(screen.getByLabelText(/^password$/i), { target: { value: 'StrongPass!1' } });
    fireEvent.change(screen.getByLabelText(/confirm password/i), { target: { value: 'StrongPass!2' } });
    expect(screen.getByText('Passwords do not match')).toBeTruthy();

    fireEvent.change(screen.getByLabelText(/confirm password/i), { target: { value: 'StrongPass!1' } });
    expect(screen.getByText('Passwords match')).toBeTruthy();
  });

  it('keeps sign-in button enabled when clerk.loaded is true even if useAuth().isLoaded is stuck false after logout', () => {
    mocks.isLoaded = false;
    (mocks.clerk as Record<string, unknown>).loaded = true;
    try {
      render(
        <MemoryRouter>
          <ClerkEmailAuthForm mode="signin" />
        </MemoryRouter>,
      );

      const signInBtn = screen.getByRole('button', { name: /^sign in$/i }) as HTMLButtonElement;
      expect(signInBtn.disabled).toBe(false);
    } finally {
      delete (mocks.clerk as Record<string, unknown>).loaded;
    }
  });

  it('re-enables sign-in buttons when attempt.finalize rejects with a thrown error', async () => {
    const signIn = makeSignInAttempt({
      password: vi.fn().mockResolvedValue({ error: null }),
      finalize: vi.fn().mockRejectedValue(new Error('Network failure activating session')),
    });
    mocks.clerk.client.signIn = { __internal_future: signIn };

    render(
      <MemoryRouter>
        <ClerkEmailAuthForm mode="signin" />
      </MemoryRouter>,
    );

    fireEvent.change(screen.getByLabelText(/email or username/i), { target: { value: 'learner@example.com' } });
    fireEvent.change(screen.getByLabelText(/^password$/i), { target: { value: 'StrongPass!1' } });
    fireEvent.click(screen.getByRole('button', { name: /^sign in$/i }));

    await waitFor(() =>
      expect(screen.getByRole('alert').textContent).toContain('Network failure activating session'),
    );
    const signInBtn = screen.getByRole('button', { name: /^sign in$/i }) as HTMLButtonElement;
    expect(signInBtn.disabled).toBe(false);
  });

  it('unlocks sign-in button automatically when Clerk finishes loading via status/listener without useAuth updating', async () => {
    const clerkRecord = mocks.clerk as Record<string, unknown>;
    const statusListeners = new Set<(status: string) => void>();
    const resourceListeners = new Set<() => void>();
    mocks.isLoaded = false;
    clerkRecord.loaded = false;
    clerkRecord.status = 'loading';
    clerkRecord.on = (event: string, cb: (status: string) => void) => {
      if (event === 'status') statusListeners.add(cb);
    };
    clerkRecord.off = (event: string, cb: (status: string) => void) => {
      if (event === 'status') statusListeners.delete(cb);
    };
    clerkRecord.addListener = (cb: () => void) => {
      resourceListeners.add(cb);
      return () => resourceListeners.delete(cb);
    };

    try {
      render(
        <MemoryRouter>
          <ClerkEmailAuthForm mode="signin" />
        </MemoryRouter>,
      );

      const signInBtn = screen.getByRole('button', { name: /^sign in$/i }) as HTMLButtonElement;
      expect(signInBtn.disabled).toBe(true);
      expect(screen.getByRole('status').textContent).toContain('Connecting to sign-in');

      act(() => {
        clerkRecord.loaded = true;
        clerkRecord.status = 'ready';
        statusListeners.forEach((cb) => cb('ready'));
        resourceListeners.forEach((cb) => cb());
      });

      await waitFor(() => expect(signInBtn.disabled).toBe(false));
    } finally {
      delete clerkRecord.loaded;
      delete clerkRecord.status;
      delete clerkRecord.on;
      delete clerkRecord.off;
      delete clerkRecord.addListener;
    }
  });

  it('shows a reload prompt when Clerk fails to load instead of leaving sign-in silently disabled', () => {
    const clerkRecord = mocks.clerk as Record<string, unknown>;
    mocks.isLoaded = false;
    clerkRecord.loaded = false;
    clerkRecord.status = 'error';

    try {
      render(
        <MemoryRouter>
          <ClerkEmailAuthForm mode="signin" />
        </MemoryRouter>,
      );

      const signInBtn = screen.getByRole('button', { name: /^sign in$/i }) as HTMLButtonElement;
      expect(signInBtn.disabled).toBe(true);
      expect(screen.getByRole('alert').textContent).toContain("couldn't load");
      expect(screen.getByRole('button', { name: /reload page/i })).toBeTruthy();
    } finally {
      delete clerkRecord.loaded;
      delete clerkRecord.status;
    }
  });

  it('shows clear recovery guidance when password sign-in returns strategy_for_user_invalid', async () => {
    mocks.clerk.client.signIn = {
      __internal_future: makeSignInAttempt({
        password: vi.fn().mockResolvedValue({
          error: {
            code: 'api_response_error',
            errors: [
              {
                code: 'strategy_for_user_invalid',
                longMessage: 'The verification strategy is not valid for this account',
              },
            ],
          },
        }),
      }),
    };

    render(
      <MemoryRouter>
        <ClerkEmailAuthForm mode="signin" />
      </MemoryRouter>,
    );

    fireEvent.change(screen.getByLabelText(/email or username/i), { target: { value: 'demo' } });
    fireEvent.change(screen.getByLabelText(/^password$/i), { target: { value: 'StrongPass!1' } });
    fireEvent.click(screen.getByRole('button', { name: /^sign in$/i }));

    const alert = await screen.findByRole('alert');
    expect(alert.textContent).toContain('Password sign-in is not set up for this account yet');
    expect(screen.getByRole('button', { name: /use email code \(otp\)/i })).toBeTruthy();
  });
});
