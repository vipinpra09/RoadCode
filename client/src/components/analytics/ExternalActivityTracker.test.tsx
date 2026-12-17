// @vitest-environment jsdom

import { QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ExternalActivityTracker } from './ExternalActivityTracker';
import { queryClient } from '../../lib/queryClient';

const mocks = vi.hoisted(() => ({
  apiRequest: vi.fn(),
  consentGranted: false,
}));

vi.mock('../../lib/api', () => ({ apiRequest: mocks.apiRequest }));
vi.mock('../../hooks/useToast', () => ({
  useToast: () => ({ toast: vi.fn() }),
}));

describe('ExternalActivityTracker consent', () => {
  beforeEach(() => {
    queryClient.clear();
    mocks.consentGranted = false;
    mocks.apiRequest.mockReset();
    mocks.apiRequest.mockImplementation((path: string, options?: RequestInit) => {
      if (path === '/integrations/activity') return Promise.resolve([]);
      if (path === '/privacy/consent' && options?.method === 'PUT') {
        mocks.consentGranted = true;
        return Promise.resolve({});
      }
      if (path === '/privacy/consent') {
        return Promise.resolve({
          current: { EXTERNAL_INTEGRATIONS: { granted: mocks.consentGranted } },
        });
      }
      throw new Error(`Unexpected request: ${path}`);
    });
  });

  it('requires explicit consent before enabling profile tracking', async () => {
    render(
      <QueryClientProvider client={queryClient}>
        <ExternalActivityTracker />
      </QueryClientProvider>,
    );

    const trackButton = (await screen.findByRole('button', {
      name: 'Detect & Track Heatmap',
    })) as HTMLButtonElement;
    const grantButton = screen.getByRole('button', {
      name: 'Allow integrations',
    }) as HTMLButtonElement;
    await waitFor(() => expect(grantButton.disabled).toBe(false));
    fireEvent.change(screen.getByRole('textbox'), {
      target: { value: 'https://github.com/example-user' },
    });
    expect(trackButton.disabled).toBe(true);

    fireEvent.click(grantButton);

    await waitFor(() =>
      expect(mocks.apiRequest).toHaveBeenCalledWith(
        '/privacy/consent',
        expect.objectContaining({ method: 'PUT' }),
      ),
    );
    await waitFor(() => {
      const consent = queryClient.getQueryData<{
        current: { EXTERNAL_INTEGRATIONS: { granted: boolean } };
      }>(['privacy', 'consent']);
      expect(consent?.current.EXTERNAL_INTEGRATIONS.granted).toBe(true);
      expect(trackButton.disabled).toBe(false);
    });
  });
});
