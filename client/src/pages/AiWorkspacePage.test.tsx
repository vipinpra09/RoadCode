// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AiWorkspacePage } from './AiWorkspacePage';

const apiRequestMock = vi.fn();

vi.mock('../lib/api', () => ({
  apiRequest: (...args: unknown[]) => apiRequestMock(...args),
}));

vi.mock('../hooks/useToast', () => ({
  useToast: () => ({ toast: vi.fn() }),
}));

vi.mock('../components/panda', () => ({
  usePanda: () => ({ emitEvent: vi.fn() }),
}));

function renderWorkspace(initialEntry = '/ai?tab=resources') {
  const qc = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <MemoryRouter initialEntries={[initialEntry]}>
      <QueryClientProvider client={qc}>
        <AiWorkspacePage />
      </QueryClientProvider>
    </MemoryRouter>,
  );
}

describe('AiWorkspacePage hourly quota wording and API-reported limits', () => {
  beforeEach(() => {
    apiRequestMock.mockReset();
  });

  afterEach(() => {
    cleanup();
  });

  it('displays API-reported hourly limits for Gemini and TinyFish without hardcoded 5 or daily wording', async () => {
    apiRequestMock.mockImplementation((path: string) => {
      if (path === '/ai/status') {
        return Promise.resolve({
          configured: true,
          model: 'gemini-3.5-flash-lite',
          availableModels: [{ id: 'gemini-3.5-flash-lite', label: 'Gemini 3.5 Flash Lite' }],
          dailyLimit: 12,
          usedToday: 3,
          remainingToday: 9,
          unlimited: false,
          windowMinutes: 60,
          tinyfish: {
            configured: true,
            model: 'TinyFish Web Search',
            limit: 8,
            used: 2,
            remaining: 6,
            unlimited: false,
            windowMinutes: 60,
          },
        });
      }
      if (path.startsWith('/roadmaps')) return Promise.resolve({ items: [] });
      if (path === '/ai/quizzes') return Promise.resolve([]);
      if (path === '/ai/conversations') return Promise.resolve([]);
      return Promise.resolve({});
    });

    renderWorkspace('/ai?tab=resources');

    expect(await screen.findByText('6 / 8 left / hr')).toBeTruthy();
    expect(screen.getByText(/2 of 8 used this hour/i)).toBeTruthy();
    expect(
      screen.getByText(
        /up to 8 searches per hour, separate from your hourly Zuno AI quota of 12 requests per hour/i,
      ),
    ).toBeTruthy();
    expect(document.body.textContent).not.toMatch(/daily Gemini AI quota/i);
    expect(document.body.textContent).not.toMatch(/up to 5 searches per user/i);
  });

  it('shows hourly usage caption on Gemini tabs as well', async () => {
    apiRequestMock.mockImplementation((path: string) => {
      if (path === '/ai/status') {
        return Promise.resolve({
          configured: true,
          model: 'gemini-3.5-flash-lite',
          availableModels: [{ id: 'gemini-3.5-flash-lite', label: 'Gemini 3.5 Flash Lite' }],
          dailyLimit: 12,
          usedToday: 3,
          remainingToday: 9,
          unlimited: false,
          windowMinutes: 60,
        });
      }
      if (path.startsWith('/roadmaps')) return Promise.resolve({ items: [] });
      if (path === '/ai/quizzes') return Promise.resolve([]);
      if (path === '/ai/conversations') return Promise.resolve([]);
      return Promise.resolve({});
    });

    renderWorkspace('/ai?tab=generate');

    expect(await screen.findByText('9 / 12 left / hr')).toBeTruthy();
    expect(screen.getByText(/3 of 12 used this hour/i)).toBeTruthy();
  });
});
