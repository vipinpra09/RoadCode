// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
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

  it('opens the planner tab and links to saved plans', async () => {
    apiRequestMock.mockImplementation((path: string) => path.startsWith('/roadmaps') ? Promise.resolve({ items: [] }) : Promise.resolve({}));
    renderWorkspace('/ai?tab=planner');
    const link = await screen.findByRole('link', { name: 'View saved study plans' });
    expect(link.getAttribute('href')).toBe('/planner');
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

  it('never labels Gemini suggestions or invalid TinyFish URLs as verified and distinguishes search-retrieved links', async () => {
    const savedBodies: Array<Record<string, unknown>> = [];
    apiRequestMock.mockImplementation((path: string, init?: RequestInit) => {
      if (path === '/ai/status') {
        return Promise.resolve({
          configured: true,
          model: 'gemini-3.5-flash-lite',
          availableModels: [{ id: 'gemini-3.5-flash-lite', label: 'Gemini 3.5 Flash Lite' }],
          dailyLimit: 12,
          usedToday: 0,
          remainingToday: 12,
          unlimited: false,
          windowMinutes: 60,
          tinyfish: {
            configured: true,
            model: 'TinyFish Web Search',
            limit: 8,
            used: 0,
            remaining: 8,
            unlimited: false,
            windowMinutes: 60,
          },
        });
      }
      if (path === '/ai/find-resources') {
        return Promise.resolve({
          result: {
            topic: 'React',
            provider: 'tinyfish',
            verificationNotice:
              'Links retrieved via TinyFish Search API. Search-retrieved links are not independently verified—review before relying on them.',
            resources: [
              {
                title: 'React Docs Search Hit',
                type: 'DOCUMENTATION',
                url: 'https://react.dev/learn',
                searchHint: 'React docs',
                description: 'Official docs from search',
                whyUseful: 'Search hit',
                verified: false,
                provider: 'tinyfish',
                verificationStatus: 'SEARCH_RETRIEVED',
              },
              {
                title: 'TinyFish Bad URL',
                type: 'ARTICLE',
                url: 'javascript:alert(1)',
                searchHint: 'Use React docs instead',
                description: 'Rejected URL',
                whyUseful: 'Invalid link',
                verified: true,
                provider: 'tinyfish',
                verificationStatus: 'SEARCH_RETRIEVED',
              },
              {
                title: 'Gemini Spoofed Suggestion',
                type: 'COURSE',
                url: 'https://example.com/spoof',
                searchHint: 'Search official course',
                description: 'Spoofed verified flag from Gemini',
                whyUseful: 'Unverified',
                verified: true,
                provider: 'gemini',
                verificationStatus: 'UNVERIFIED',
              },
              {
                title: 'Legacy No-Provenance Result',
                type: 'OTHER',
                url: 'https://example.com/legacy',
                searchHint: 'Search docs',
                description: 'Missing provider metadata',
                whyUseful: 'Legacy',
                verified: true,
              },
            ],
          },
        });
      }
      if (path === '/resources' && init?.method === 'POST') {
        savedBodies.push(JSON.parse(String(init.body)));
        return Promise.resolve({ id: 'res-1' });
      }
      if (path.startsWith('/roadmaps')) return Promise.resolve({ items: [] });
      return Promise.resolve({});
    });

    renderWorkspace('/ai?tab=resources');

    fireEvent.change(
      await screen.findByPlaceholderText(/Distributed Systems consensus algorithms/i),
      { target: { value: 'React hooks' } },
    );
    fireEvent.click(screen.getByRole('button', { name: /Find Resources/i }));

    expect(await screen.findByText('Search Result · TinyFish')).toBeTruthy();
    expect(screen.getByText('Unverified Link · TinyFish')).toBeTruthy();
    expect(screen.getAllByText('Unverified AI Suggestion')).toHaveLength(2);
    expect(document.body.textContent).not.toContain('Verified via TinyFish');
    expect(document.body.textContent).not.toContain('Independently Verified');

    const saveButtons = screen.getAllByRole('button', { name: /Save to Library/i });
    fireEvent.click(saveButtons[0]);
    await waitFor(() => expect(savedBodies).toHaveLength(1));
    expect(savedBodies[0].verified).toBe(false);
  });
});
