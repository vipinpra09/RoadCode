// @vitest-environment jsdom

import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { LoginPage } from '../../pages/LoginPage';
import { RegisterPage } from '../../pages/RegisterPage';
import { PandaMascot, type PandaState } from './PandaMascot';

const mocks = vi.hoisted(() => ({
  navigate: vi.fn(),
  toast: vi.fn(),
  apiRequest: vi.fn(),
  setUser: vi.fn(),
  setCsrfToken: vi.fn(),
}));

vi.mock('react-router-dom', async () => {
  const actual = await vi.importActual<typeof import('react-router-dom')>('react-router-dom');
  return {
    ...actual,
    useNavigate: () => mocks.navigate,
  };
});

vi.mock('../../hooks/useAuth', () => ({
  useAuth: () => ({
    user: null,
    setUser: mocks.setUser,
  }),
}));

vi.mock('../../hooks/useToast', () => ({
  useToast: () => ({
    toast: mocks.toast,
  }),
}));

vi.mock('../../lib/api', () => ({
  apiRequest: mocks.apiRequest,
  setCsrfToken: mocks.setCsrfToken,
}));

function getPandaState(container: HTMLElement): string | null {
  return container.querySelector('[data-panda-state]')?.getAttribute('data-panda-state') ?? null;
}

describe('PandaMascot states', () => {
  afterEach(() => {
    cleanup();
  });

  const states: Array<{ state: PandaState; expectedLabel: string }> = [
    { state: 'idle', expectedLabel: 'Munching fresh bamboo' },
    { state: 'typing', expectedLabel: 'Following along closely' },
    { state: 'password', expectedLabel: 'No peeking — eyes covered' },
    { state: 'password-visible', expectedLabel: 'Oh, now I can see!' },
    { state: 'success', expectedLabel: 'Yay! Welcome to RoadCode' },
    { state: 'error', expectedLabel: 'Hmm, something went wrong' },
  ];

  it.each(states)('renders $state state with synced status caption', ({ state, expectedLabel }) => {
    const { container } = render(<PandaMascot state={state} />);
    expect(getPandaState(container)).toBe(state);
    expect(screen.getByText(expectedLabel)).toBeTruthy();
  });
});

describe('LoginPage interactive panda flow', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  afterEach(() => {
    vi.useRealTimers();
    cleanup();
  });

  it('transitions idle -> typing -> password -> password-visible -> password -> idle', () => {
    const { container } = render(
      <MemoryRouter>
        <LoginPage />
      </MemoryRouter>,
    );

    expect(getPandaState(container)).toBe('idle');

    const usernameInput = screen.getByLabelText(/username/i);
    const passwordInput = screen.getByLabelText(/^password$/i) as HTMLInputElement;
    const toggleBtn = screen.getByRole('button', { name: /show password/i });

    // State 2: typing username
    fireEvent.focus(usernameInput);
    fireEvent.change(usernameInput, { target: { value: 'panda_dev' } });
    expect(getPandaState(container)).toBe('typing');

    // State 3: focus password (hidden)
    fireEvent.blur(usernameInput);
    fireEvent.focus(passwordInput);
    expect(passwordInput.type).toBe('password');
    expect(getPandaState(container)).toBe('password');

    // State 4: toggle visibility ON while keeping password focused
    fireEvent.mouseDown(toggleBtn);
    fireEvent.click(toggleBtn);
    expect(passwordInput.type).toBe('text');
    expect(getPandaState(container)).toBe('password-visible');
    expect(screen.getByRole('button', { name: /hide password/i })).toBeTruthy();

    // Toggle visibility OFF while still focused -> covers eyes again
    const hideBtn = screen.getByRole('button', { name: /hide password/i });
    fireEvent.mouseDown(hideBtn);
    fireEvent.click(hideBtn);
    expect(passwordInput.type).toBe('password');
    expect(getPandaState(container)).toBe('password');

    // Leaving password field returns to idle
    fireEvent.blur(passwordInput);
    expect(getPandaState(container)).toBe('idle');
  });

  it('shows error state and returns to idle after API failure', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    mocks.apiRequest.mockRejectedValueOnce(new Error('Invalid username or password'));

    const { container } = render(
      <MemoryRouter>
        <LoginPage />
      </MemoryRouter>,
    );

    fireEvent.change(screen.getByLabelText(/username/i), { target: { value: 'alex' } });
    fireEvent.change(screen.getByLabelText(/^password$/i), { target: { value: 'wrongpass' } });
    fireEvent.click(screen.getByRole('button', { name: /sign in/i }));

    await waitFor(() => {
      expect(screen.getByRole('alert').textContent).toContain('Invalid username or password');
    });
    expect(getPandaState(container)).toBe('error');

    await act(async () => {
      vi.advanceTimersByTime(2500);
    });
    expect(getPandaState(container)).toBe('idle');
  });

  it('shows success state only after API resolves and then navigates', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    let resolveLogin!: (value: { user: { id: string; username: string; name: string }; csrfToken: string }) => void;
    mocks.apiRequest.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          resolveLogin = resolve;
        }),
    );

    const { container } = render(
      <MemoryRouter>
        <LoginPage />
      </MemoryRouter>,
    );

    fireEvent.change(screen.getByLabelText(/username/i), { target: { value: 'alex' } });
    fireEvent.change(screen.getByLabelText(/^password$/i), { target: { value: 'Secret123!' } });
    fireEvent.click(screen.getByRole('button', { name: /sign in/i }));

    // Wait for async react-hook-form submit to invoke API
    await waitFor(() => {
      expect(mocks.apiRequest).toHaveBeenCalledTimes(1);
    });

    // Before API resolves: never show success animation
    expect(getPandaState(container)).not.toBe('success');

    await act(async () => {
      resolveLogin({
        user: { id: 'u1', username: 'alex', name: 'Alex' },
        csrfToken: 'csrf-123',
      });
    });

    await waitFor(() => {
      expect(getPandaState(container)).toBe('success');
    });
    expect(mocks.setCsrfToken).toHaveBeenCalledWith('csrf-123');
    expect(mocks.navigate).not.toHaveBeenCalled();

    await act(async () => {
      vi.advanceTimersByTime(1000);
    });
    expect(mocks.setUser).toHaveBeenCalledWith({ id: 'u1', username: 'alex', name: 'Alex' });
    expect(mocks.navigate).toHaveBeenCalledWith('/dashboard');
  });
});

describe('RegisterPage interactive panda flow', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  afterEach(() => {
    cleanup();
  });

  it('tracks both password and confirm password fields and celebrates on success', async () => {
    mocks.apiRequest.mockResolvedValueOnce({
      user: { id: 'u2', username: 'maya_dev', name: 'Maya' },
      recoveryCode: 'ROADCODE-1111-2222-3333-4444',
      csrfToken: 'csrf-reg',
    });

    const { container } = render(
      <MemoryRouter>
        <RegisterPage />
      </MemoryRouter>,
    );

    expect(getPandaState(container)).toBe('idle');

    const nameInput = screen.getByLabelText(/full name/i);
    fireEvent.focus(nameInput);
    fireEvent.change(nameInput, { target: { value: 'Maya' } });
    expect(getPandaState(container)).toBe('typing');

    const usernameInput = screen.getByLabelText(/^username$/i);
    fireEvent.focus(usernameInput);
    fireEvent.change(usernameInput, { target: { value: 'maya_dev' } });
    expect(getPandaState(container)).toBe('typing');

    const passwordInput = screen.getByLabelText(/^password$/i) as HTMLInputElement;
    const confirmInput = screen.getByLabelText(/confirm password/i) as HTMLInputElement;

    fireEvent.focus(passwordInput);
    expect(getPandaState(container)).toBe('password');
    fireEvent.change(passwordInput, { target: { value: 'StrongPass1!' } });

    const toggleButtons = screen.getAllByRole('button', { name: /show password/i });
    fireEvent.mouseDown(toggleButtons[0]);
    fireEvent.click(toggleButtons[0]);
    expect(passwordInput.type).toBe('text');
    expect(getPandaState(container)).toBe('password-visible');

    fireEvent.blur(passwordInput);
    fireEvent.focus(confirmInput);
    expect(getPandaState(container)).toBe('password');
    fireEvent.change(confirmInput, { target: { value: 'StrongPass1!' } });
    fireEvent.blur(confirmInput);

    // Check required DPDP checkboxes
    fireEvent.click(screen.getByLabelText(/18 years or older/i));
    fireEvent.click(screen.getByLabelText(/consent to roadcode processing/i));

    fireEvent.click(screen.getByRole('button', { name: /create account/i }));

    await waitFor(() => {
      expect(screen.getByText(/save your recovery code/i)).toBeTruthy();
    });
    expect(getPandaState(container)).toBe('success');
    expect(screen.getByText('ROADCODE-1111-2222-3333-4444')).toBeTruthy();
  });
});
