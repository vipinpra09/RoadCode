import { apiRequest } from '../../../lib/api';
import { queryClient } from '../../../lib/queryClient';

const PREFIX = 'roadcode:youtube-study:v1:';
const inFlight = new Set<string>();
export type TrackingEvent = {
  id: string;
  accountId: string;
  seconds: number;
  startedAt: string;
  updatedAt: number;
  sealed: boolean;
  roadmapId: string | null;
  topicId: string | null;
  notes: string;
  attempts?: number;
  nextAttemptAt?: number;
};

const keyFor = (event: TrackingEvent) => `${PREFIX}${event.accountId}:${event.id}`;

export function hasTrackingEvent(event: TrackingEvent): boolean {
  return localStorage.getItem(keyFor(event)) !== null;
}

export function isAppendableDraft(accountId: string, id: string): boolean {
  const raw = localStorage.getItem(`${PREFIX}${accountId}:${id}`);
  if (!raw) return false;
  const event = JSON.parse(raw) as TrackingEvent;
  return event.accountId === accountId && event.id === id && !event.sealed;
}

export function saveTrackingEvent(event: TrackingEvent): boolean {
  try {
    localStorage.setItem(keyFor(event), JSON.stringify(event));
    return true;
  } catch {
    return false;
  }
}

export async function drainTrackingQueue(accountId: string, activeIds: Set<string>, keepalive = false): Promise<boolean> {
  let failed = false;
  const prefix = `${PREFIX}${accountId}:`;
  const keys = Array.from({ length: localStorage.length }, (_, i) => localStorage.key(i))
    .filter((key): key is string => Boolean(key?.startsWith(prefix)));
  for (const key of keys) {
    let event: TrackingEvent | null = null;
    if (inFlight.has(key)) continue;
    try {
      event = JSON.parse(localStorage.getItem(key) || 'null') as TrackingEvent | null;
      if (!event || event.accountId !== accountId || activeIds.has(event.id)) continue;
      if ((!event.sealed && Date.now() - event.updatedAt < 10_000) || (event.nextAttemptAt ?? 0) > Date.now()) continue;
      const seconds = Math.floor(event.seconds);
      if (seconds < 1) continue;
      event.sealed = true;
      event.seconds = seconds;
      if (!saveTrackingEvent(event)) { failed = true; continue; }
      inFlight.add(key);
      const result = await apiRequest<{ id?: string; userId?: string; idempotencyKey?: string }>('/study-sessions', { method: 'POST', keepalive, body: JSON.stringify({
        expectedAccountId: accountId,
        idempotencyKey: event.id,
        roadmapId: event.roadmapId,
        topicId: event.topicId,
        startedAt: event.startedAt,
        endedAt: new Date(event.updatedAt).toISOString(),
        durationSeconds: seconds,
        notes: event.notes,
        completed: true,
      }) });
      if (!result?.id || result.userId !== accountId || result.idempotencyKey !== event.id) {
        throw new Error('Study event acknowledgement was incomplete.');
      }
      localStorage.removeItem(key);
      void queryClient.invalidateQueries({ queryKey: ['study-sessions'] });
      void queryClient.invalidateQueries({ queryKey: ['analytics'] });
      if (event.roadmapId) {
        void queryClient.invalidateQueries({ queryKey: ['roadmaps'] });
        void queryClient.invalidateQueries({ queryKey: ['roadmap', event.roadmapId] });
      }
    } catch {
      failed = true;
      if (event) {
        event.attempts = (event.attempts ?? 0) + 1;
        event.nextAttemptAt = Date.now() + Math.min(1000 * 2 ** Math.min(event.attempts, 6), 60_000);
        saveTrackingEvent(event);
      }
    } finally {
      inFlight.delete(key);
    }
  }
  return !failed;
}

// Shared with active players so the account-wide retry worker does not seal live drafts.
export const activeTrackingDraftIds = new Set<string>();

export function startTrackingQueue(accountId: string): () => void {
  let cancelled = false;
  let timer: number | undefined;
  let delay = 1000;
  const retry = async () => {
    if (cancelled) return;
    let ok = false;
    try { ok = await drainTrackingQueue(accountId, activeTrackingDraftIds); } catch { /* storage unavailable */ }
    delay = ok ? 10_000 : Math.min(delay * 2, 60_000);
    if (!cancelled) timer = window.setTimeout(retry, delay);
  };
  const online = () => { if (timer !== undefined) window.clearTimeout(timer); void retry(); };
  void retry();
  window.addEventListener('online', online);
  return () => { cancelled = true; if (timer !== undefined) window.clearTimeout(timer); window.removeEventListener('online', online); };
}
