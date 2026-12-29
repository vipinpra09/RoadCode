// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { OnboardingPage } from './OnboardingPage';

const mocks = vi.hoisted(() => ({
  navigate: vi.fn(),
  isLoaded: true,
  isSignedIn: false,
  getToken: vi.fn(),
  apiRequest: vi.fn(),
  clearClerkSession: vi.fn().mockResolvedValue(undefined),
  signUp: null as null | {
    status: string;
    missingFields: string[];
    unverifiedFields: string[];
    finalize: ReturnType<typeof vi.fn>;
    update: ReturnType<typeof vi.fn>;
    verifications: { sendEmailCode: ReturnType<typeof vi.fn>; verifyEmailCode: ReturnType<typeof vi.fn> };
  },
  clerk: {
    session: null,
    user: null,
    setActive: vi.fn(),
    signOut: vi.fn().mockResolvedValue(undefined),
    client: {
      signedInSessions: [],
      signUp: { __internal_future: null as unknown },
    },
  },
}));

vi.mock('react-router-dom', async () => {
  const actual = await vi.importActual<typeof import('react-router-dom')>('react-router-dom');
  return { ...actual, useNavigate: () => mocks.navigate };
});

vi.mock('@clerk/react', () => ({
  useAuth: () => ({
    isLoaded: mocks.isLoaded,
    isSignedIn: mocks.isSignedIn,
    getToken: mocks.getToken,
  }),
  useSignUp: () => ({ signUp: mocks.signUp }),
  useUser: () => ({ user: mocks.clerk.user }),
  useClerk: () => mocks.clerk,
}));

vi.mock('../hooks/useAuth', () => ({
  useAuth: () => ({ setUser: vi.fn(), clearClerkSession: mocks.clearClerkSession }),
}));

vi.mock('../hooks/useClerkConfig', () => ({
  useClerkConfig: () => ({ enabled: true, ready: true, restrictedPasswordLogin: false }),
}));

vi.mock('../hooks/useToast', () => ({
  useToast: () => ({ toast: vi.fn() }),
}));

vi.mock('../lib/api', () => ({
  apiRequest: mocks.apiRequest,
  setCsrfToken: vi.fn(),
}));

beforeEach(() => {
  vi.clearAllMocks();
  mocks.isLoaded = true;
  mocks.isSignedIn = false;
  mocks.getToken.mockResolvedValue('mock-token');
  mocks.signUp = null;
  mocks.clerk.client.signUp = { __internal_future: null };
});

afterEach(cleanup);

describe('OnboardingPage', () => {
  it('handles fulfilled finalize error and lets the user retry activation', async () => {
    const finalize = vi
      .fn()
      .mockResolvedValueOnce({ error: { message: 'Session activation failed' } })
      .mockResolvedValueOnce({ error: null });
    mocks.signUp = {
      status: 'complete',
      missingFields: [],
      unverifiedFields: [],
      finalize,
      update: vi.fn(),
      verifications: { sendEmailCode: vi.fn(), verifyEmailCode: vi.fn() },
    };
    mocks.clerk.client.signUp = { __internal_future: mocks.signUp };

    render(
      <MemoryRouter>
        <OnboardingPage />
      </MemoryRouter>,
    );

    await waitFor(() =>
      expect(screen.getByRole('alert').textContent).toContain('Session activation failed'),
    );
    expect(finalize).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole('button', { name: /retry activation/i }));
    await waitFor(() => expect(finalize).toHaveBeenCalledTimes(2));
  });

  it('handles rejected finalize promise without getting stuck on the loading screen', async () => {
    const finalize = vi.fn().mockRejectedValueOnce(new Error('Clerk transport error'));
    mocks.signUp = {
      status: 'complete',
      missingFields: [],
      unverifiedFields: [],
      finalize,
      update: vi.fn(),
      verifications: { sendEmailCode: vi.fn(), verifyEmailCode: vi.fn() },
    };
    mocks.clerk.client.signUp = { __internal_future: mocks.signUp };

    render(
      <MemoryRouter>
        <OnboardingPage />
      </MemoryRouter>,
    );

    await waitFor(() =>
      expect(screen.getByRole('alert').textContent).toContain('Clerk transport error'),
    );
    expect(screen.getByRole('button', { name: /retry activation/i })).toBeTruthy();
  });

  it('requires explicit 18+ confirmation before allowing AI consent opt-in', async () => {
    mocks.isSignedIn = true;
    mocks.apiRequest.mockResolvedValueOnce({ status: 'ONBOARDING_REQUIRED' });

    render(
      <MemoryRouter>
        <OnboardingPage />
      </MemoryRouter>,
    );

    fireEvent.click(await screen.findByRole('button', { name: /no — i'm new to roadcode/i }));

    const checkboxes = await screen.findAllByRole('checkbox');
    const coreCheckbox = checkboxes[0] as HTMLInputElement;
    const adultCheckbox = checkboxes[1] as HTMLInputElement;
    const aiCheckbox = checkboxes[2] as HTMLInputElement;
    const submitBtn = screen.getByRole('button', {
      name: /create roadcode account/i,
    }) as HTMLButtonElement;

    expect(adultCheckbox.checked).toBe(false);
    expect(aiCheckbox.disabled).toBe(true);
    expect(submitBtn.disabled).toBe(true);

    // Core consent alone is insufficient without age confirmation
    fireEvent.click(coreCheckbox);
    expect(aiCheckbox.disabled).toBe(true);
    expect(submitBtn.disabled).toBe(true);

    // Confirming 18+ unlocks AI consent and submission
    fireEvent.click(adultCheckbox);
    expect(aiCheckbox.disabled).toBe(false);
    expect(submitBtn.disabled).toBe(false);

    // Unchecking 18+ clears and disables AI consent again
    fireEvent.click(aiCheckbox);
    expect(aiCheckbox.checked).toBe(true);
    fireEvent.click(adultCheckbox);
    expect(aiCheckbox.checked).toBe(false);
    expect(aiCheckbox.disabled).toBe(true);
  });

  it('shows a reload prompt instead of spinning forever when Clerk fails to load', () => {
    const clerkRecord = mocks.clerk as Record<string, unknown>;
    mocks.isLoaded = false;
    clerkRecord.loaded = false;
    clerkRecord.status = 'error';
    try {
      render(
        <MemoryRouter>
          <OnboardingPage />
        </MemoryRouter>,
      );

      expect(screen.getByRole('alert').textContent).toContain("couldn't load");
      expect(screen.getByRole('button', { name: /reload page/i })).toBeTruthy();
    } finally {
      delete clerkRecord.loaded;
      delete clerkRecord.status;
    }
  });

  it('does not fire a duplicate finalize() when completing sign-up transitions back to checking', async () => {
    const finalize = vi.fn().mockResolvedValue({ error: null });
    const update = vi.fn(async () => {
      mocks.signUp!.missingFields = [];
      mocks.signUp!.status = 'complete';
      return { error: null };
    });
    mocks.signUp = {
      status: 'missing_requirements',
      missingFields: ['username'],
      unverifiedFields: [],
      finalize,
      update,
      verifications: { sendEmailCode: vi.fn(), verifyEmailCode: vi.fn() },
    };
    mocks.clerk.client.signUp = { __internal_future: mocks.signUp };

    render(
      <MemoryRouter>
        <OnboardingPage />
      </MemoryRouter>,
    );

    const usernameInput = await screen.findByLabelText(/^username$/i);
    fireEvent.change(usernameInput, { target: { value: 'alex_builds' } });
    fireEvent.click(screen.getByRole('button', { name: /^continue$/i }));

    await waitFor(() => expect(finalize).toHaveBeenCalledTimes(1));
    // Give React effects a tick to confirm auto-finalize does not fire a second call.
    await new Promise((resolve) => setTimeout(resolve, 25));
    expect(finalize).toHaveBeenCalledTimes(1);
  });
});
