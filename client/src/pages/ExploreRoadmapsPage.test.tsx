import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, useLocation } from 'react-router-dom';
import { afterEach, expect, it, vi } from 'vitest';
import { ExploreRoadmapsPage } from './ExploreRoadmapsPage';

vi.mock('../hooks/useAuth', () => ({ useAuth: () => ({ user: null }) }));
vi.mock('../hooks/useTheme', () => ({ useTheme: () => ({ isDark: false, toggleTheme: vi.fn() }) }));
vi.mock('../hooks/useToast', () => ({ useToast: () => ({ toast: vi.fn() }) }));
vi.mock('../lib/api', () => ({
  apiRequest: vi.fn().mockResolvedValue({ items: [], pagination: { total: 0, page: 1, totalPages: 1 } }),
}));

function Location() {
  const location = useLocation();
  return <output data-testid="location">{location.search}</output>;
}

afterEach(cleanup);

it('keeps rapid search input and the URL in sync', async () => {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={['/explore']}>
        <ExploreRoadmapsPage />
        <Location />
      </MemoryRouter>
    </QueryClientProvider>,
  );
  const input = screen.getByRole('searchbox', { name: 'Search roadmaps' });
  act(() => {
    for (const value of ['J', 'Ja', 'Jav', 'Java']) {
      fireEvent.change(input, { target: { value } });
    }
  });
  expect((input as HTMLInputElement).value).toBe('Java');
  await waitFor(() => expect(screen.getByTestId('location').textContent).toBe('?q=Java'));
});
