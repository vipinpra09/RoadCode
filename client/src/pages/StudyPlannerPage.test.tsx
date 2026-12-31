import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, expect, it, vi } from 'vitest';
import * as api from '../lib/api';
import { StudyPlannerPage } from './StudyPlannerPage';

afterEach(() => { cleanup(); vi.restoreAllMocks(); });

it('shows and reschedules using local calendar dates, extending the plan only after confirmation', async () => {
  const oldTimezone = process.env.TZ;
  process.env.TZ = 'America/Los_Angeles';
  try {
    const plan = { id: 'p1', title: 'My plan', startDate: '2026-12-30T01:00:00.000Z', endDate: '2026-12-31T01:00:00.000Z', notes: '', items: [{ id: 'i1', topicId: null, title: 'Topic', scheduledDate: '2026-12-31T01:00:00.000Z', plannedMinutes: 30, completed: false, missed: true, notes: '' }] };
    const mock = vi.spyOn(api, 'apiRequest').mockImplementation(async (_url, options) => options?.method === 'PUT' ? {} : [plan]);
    vi.spyOn(window, 'confirm').mockReturnValue(true);
    render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><MemoryRouter><StudyPlannerPage /></MemoryRouter></QueryClientProvider>);
    const input = await screen.findByLabelText('Reschedule') as HTMLInputElement;
    expect(input.value).toBe('2026-12-30');
    fireEvent.change(input, { target: { value: '2027-01-01' } });
    await waitFor(() => expect(mock).toHaveBeenCalledWith('/study-plans/p1', expect.objectContaining({ method: 'PUT', body: JSON.stringify({ rescheduleItemId: 'i1', newScheduledDate: '2027-01-02T01:00:00.000Z', endDate: '2027-01-02T01:00:00.000Z' }) })));
  } finally { process.env.TZ = oldTimezone; }
});


it('sends only the edited item title', async () => {
  const plan = { id: 'p1', title: 'Plan', startDate: '2026-01-01T00:00:00.000Z', endDate: '2026-01-02T00:00:00.000Z', notes: '', items: [{ id: 'i1', topicId: null, title: 'Old', scheduledDate: '2026-01-01T00:00:00.000Z', plannedMinutes: 30, completed: false, missed: false, notes: '' }] };
  const mock = vi.spyOn(api, 'apiRequest').mockImplementation(async (_url, options) => options?.method === 'PUT' ? {} : [plan]);
  vi.spyOn(window, 'prompt').mockReturnValue('New');
  render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><MemoryRouter><StudyPlannerPage /></MemoryRouter></QueryClientProvider>);
  fireEvent.click(await screen.findByText('Edit title'));
  await waitFor(() => expect(mock).toHaveBeenCalledWith('/study-plans/p1', expect.objectContaining({ method: 'PUT', body: JSON.stringify({ editItemId: 'i1', itemTitle: 'New' }) })));
});
