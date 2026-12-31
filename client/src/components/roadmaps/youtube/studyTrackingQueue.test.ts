// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import * as api from '../../../lib/api';
import { queryClient } from '../../../lib/queryClient';
import { drainTrackingQueue, saveTrackingEvent, type TrackingEvent } from './studyTrackingQueue';

afterEach(() => { localStorage.clear(); vi.restoreAllMocks(); vi.useRealTimers(); });

describe('durable YouTube tracking queue', () => {
  const accountId = '11111111-1111-4111-8111-111111111111';
  const event = (): TrackingEvent => ({ id: '22222222-2222-4222-8222-222222222222', accountId, seconds: 30, startedAt: '2026-01-01T00:00:00.000Z', updatedAt: Date.now(), sealed: true, roadmapId: null, topicId: null, notes: 'Video' });
  it('retries an ambiguous failure with the same key after backoff and reload', async () => {
    vi.useFakeTimers();
    const request = vi.spyOn(api, 'apiRequest').mockRejectedValueOnce(new Error('offline')).mockImplementation(async (_path, options) => { const body = JSON.parse(String(options?.body)); return { id: 'saved', userId: body.expectedAccountId, idempotencyKey: body.idempotencyKey }; });
    expect(saveTrackingEvent(event())).toBe(true);
    expect(await drainTrackingQueue(accountId, new Set())).toBe(false);
    expect(localStorage.length).toBe(1);
    await drainTrackingQueue(accountId, new Set());
    expect(request).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(2000);
    await drainTrackingQueue(accountId, new Set());
    expect(request).toHaveBeenCalledTimes(2);
    expect(JSON.parse(String(request.mock.calls[0][1]?.body)).idempotencyKey).toBe(JSON.parse(String(request.mock.calls[1][1]?.body)).idempotencyKey);
    expect(localStorage.length).toBe(0);
  });
  it('retains events after an incomplete success response', async () => {
    vi.useFakeTimers();
    const request = vi.spyOn(api, 'apiRequest').mockResolvedValue({});
    saveTrackingEvent(event());
    expect(await drainTrackingQueue(accountId, new Set())).toBe(false);
    expect(localStorage.length).toBe(1);
    expect(request).toHaveBeenCalledTimes(1);
  });
  it('refreshes roadmap and analytics caches after a background retry succeeds', async () => {
    const invalidate = vi.spyOn(queryClient, 'invalidateQueries').mockResolvedValue();
    vi.spyOn(api, 'apiRequest').mockImplementation(async (_path, options) => { const body = JSON.parse(String(options?.body)); return { id: 'saved', userId: body.expectedAccountId, idempotencyKey: body.idempotencyKey }; });
    saveTrackingEvent({ ...event(), roadmapId: 'roadmap-1' });
    await drainTrackingQueue(accountId, new Set());
    expect(invalidate).toHaveBeenCalledWith({ queryKey: ['roadmap', 'roadmap-1'] });
    expect(invalidate).toHaveBeenCalledWith({ queryKey: ['roadmaps'] });
    expect(invalidate).toHaveBeenCalledWith({ queryKey: ['analytics'] });
  });
  it('never delivers another account’s events', async () => {
    const request = vi.spyOn(api, 'apiRequest').mockResolvedValue({});
    saveTrackingEvent(event());
    await drainTrackingQueue('33333333-3333-4333-8333-333333333333', new Set());
    expect(request).not.toHaveBeenCalled();
    expect(localStorage.length).toBe(1);
  });
});
