// @vitest-environment jsdom
import { QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, expect, it, vi } from 'vitest';
import { queryClient } from '../../lib/queryClient';
import { DpdpRightsCenter } from './DpdpRightsCenter';

const mocks = vi.hoisted(() => ({ apiRequest: vi.fn(), refreshUser: vi.fn() }));
vi.mock('../../hooks/useAuth', () => ({ useAuth: () => ({ user: { id: 'user-1' }, setUser: vi.fn(), refreshUser: mocks.refreshUser }) }));
vi.mock('../../hooks/useToast', () => ({ useToast: () => ({ toast: vi.fn() }) }));
vi.mock('../../lib/api', () => ({ apiRequest: mocks.apiRequest, ApiError: class extends Error {}, setCsrfToken: vi.fn() }));

afterEach(() => { cleanup(); queryClient.clear(); mocks.apiRequest.mockReset(); mocks.refreshUser.mockReset(); });

it('explains the age requirement and keeps adult confirmation separate from AI consent', async () => {
  const summary = (ageAttestation: string | null) => ({ ageAttestation, current: { AI_PROCESSING: { granted: false }, EXTERNAL_INTEGRATIONS: { granted: false } }, history: [] });
  let adult = false;
  mocks.apiRequest.mockImplementation(async (path: string, options?: RequestInit) => {
    if (path === '/privacy/age-confirmation' && options?.method === 'POST') { adult = true; return summary('ADULT'); }
    if (path === '/privacy/consent') return summary(adult ? 'ADULT' : null);
    if (path === '/privacy/nominee') return { nominee: null };
    if (path === '/privacy/grievances') return { tickets: [] };
    return {};
  });
  render(<QueryClientProvider client={queryClient}><MemoryRouter><DpdpRightsCenter /></MemoryRouter></QueryClientProvider>);
  expect(await screen.findByText(/Confirm your age in the age confirmation section above before granting AI consent/)).toBeTruthy();
  expect((screen.getByRole('button', { name: 'Grant AI Consent' }) as HTMLButtonElement).disabled).toBe(true);
  const checkbox = screen.getByLabelText('I confirm that I am 18 years of age or older.') as HTMLInputElement;
  expect(checkbox.checked).toBe(false);
  expect((screen.getByRole('button', { name: 'Confirm age' }) as HTMLButtonElement).disabled).toBe(true);
  fireEvent.click(checkbox);
  fireEvent.click(screen.getByRole('button', { name: 'Confirm age' }));
  await waitFor(() => expect(mocks.apiRequest).toHaveBeenCalledWith('/privacy/age-confirmation', expect.objectContaining({ method: 'POST', body: '{"confirmed":true}' })));
  expect(await screen.findByText('Age confirmation: Adult confirmed')).toBeTruthy();
  expect((screen.getByRole('button', { name: 'Grant AI Consent' }) as HTMLButtonElement).disabled).toBe(false);
  expect(mocks.apiRequest.mock.calls.some(([path, options]) => path === '/privacy/consent' && options?.method === 'PUT')).toBe(false);
});
