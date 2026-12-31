import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useAuth } from '../../../hooks/useAuth';
import { activeTrackingDraftIds, drainTrackingQueue, hasTrackingEvent, isAppendableDraft, saveTrackingEvent, type TrackingEvent } from './studyTrackingQueue';
import {
  YOUTUBE_MESSAGE_ORIGINS,
  YOUTUBE_PLAYER_STATE,
  buildYouTubeEmbedUrl,
  parseYouTubePlayerState,
  type ParsedYouTubeResource,
} from '../../../lib/youtube';

export interface ActiveYouTubePreview {
  title: string;
  parsed: ParsedYouTubeResource;
  isSaved: boolean;
}

interface PlaybackBucket {
  key: string;
  roadmapId: string;
  isOwner: boolean;
  topicId: string | null;
  videoTitle: string;
  videoUrl: string | null;
  fallbackTitle: string;
  sessionSeconds: number;
  unsyncedSeconds: number;
  savedMinutes: number;
  startedAt: string | null;
  inFlight: boolean;
  draftId: string | null;
  accountId: string | null;
}

interface UseYouTubePlaybackTrackerOptions {
  roadmapId: string;
  roadmapTitle: string;
  isOwner: boolean;
  trackStudyTime: boolean;
  isPlayerLoaded: boolean;
  activePreview: ActiveYouTubePreview | null;
  initialTopicId?: string;
}

function makeBucketKey(
  roadmapId: string,
  isOwner: boolean,
  topicId: string | null,
  videoUrl: string | null,
): string {
  return JSON.stringify([roadmapId, isOwner ? 1 : 0, isOwner && topicId ? topicId : '', videoUrl ?? '']);
}

export function useYouTubePlaybackTracker({
  roadmapId,
  roadmapTitle,
  isOwner,
  trackStudyTime,
  isPlayerLoaded,
  activePreview,
  initialTopicId = '',
}: UseYouTubePlaybackTrackerOptions) {
  const { user } = useAuth();
  const accountId = user?.id ?? null;
  const activeDraftIdsRef = useRef(activeTrackingDraftIds);
  const [trackingEnabled, setTrackingEnabled] = useState(true);
  const [selectedTopicId, setSelectedTopicId] = useState(initialTopicId);
  const [isPlaying, setIsPlaying] = useState(false);
  const [sessionSeconds, setSessionSeconds] = useState(0);
  const [unsyncedSeconds, setUnsyncedSeconds] = useState(0);
  const [totalUnsyncedSeconds, setTotalUnsyncedSeconds] = useState(0);
  const [savedMinutes, setSavedMinutes] = useState(0);
  const [isSavingTime, setIsSavingTime] = useState(false);
  const [storageUnavailable, setStorageUnavailable] = useState(false);

  const iframeRef = useRef<HTMLIFrameElement | null>(null);
  const handshakeTimerRef = useRef<number | null>(null);
  const lastTickRef = useRef<number | null>(null);
  const unsyncedSecondsRef = useRef(0);
  const bucketsRef = useRef<Map<string, PlaybackBucket>>(new Map());
  const inFlightCountRef = useRef(0);
  const isMountedRef = useRef(true);
  const prevRoadmapIdRef = useRef(roadmapId);

  const activeVideoUrl = activePreview?.parsed.canonicalWatchUrl ?? null;
  const activeVideoTitle = activePreview?.title ?? roadmapTitle;
  const activeTopicId = isOwner && selectedTopicId ? selectedTopicId : null;
  const activeKey = `${accountId ?? 'anonymous'}:${makeBucketKey(roadmapId, isOwner, activeTopicId, activeVideoUrl)}`;
  const activeKeyRef = useRef(activeKey);
  const trackingActive = trackStudyTime && trackingEnabled;
  const trackingActiveRef = useRef(trackingActive);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
      for (const bucket of bucketsRef.current.values()) {
        if (bucket.draftId) activeDraftIdsRef.current.delete(bucket.draftId);
      }
    };
  }, []);

  const ensureBucket = useCallback(
    (
      key: string,
      meta?: {
        roadmapId: string;
        isOwner: boolean;
        topicId: string | null;
        videoTitle: string;
        videoUrl: string | null;
        fallbackTitle: string;
      },
    ): PlaybackBucket => {
      const existing = bucketsRef.current.get(key);
      if (existing) {
        if (meta && meta.videoUrl === existing.videoUrl && meta.videoTitle) {
          existing.videoTitle = meta.videoTitle;
        }
        return existing;
      }
      const next: PlaybackBucket = {
        key,
        roadmapId: meta?.roadmapId ?? roadmapId,
        isOwner: meta?.isOwner ?? isOwner,
        topicId: meta?.topicId ?? activeTopicId,
        videoTitle: meta?.videoTitle ?? activeVideoTitle,
        videoUrl: meta?.videoUrl ?? activeVideoUrl,
        fallbackTitle: meta?.fallbackTitle ?? roadmapTitle,
        sessionSeconds: 0,
        unsyncedSeconds: 0,
        savedMinutes: 0,
        startedAt: null,
        inFlight: false,
        draftId: null,
        accountId,
      };
      bucketsRef.current.set(key, next);
      return next;
    },
    [roadmapId, isOwner, activeTopicId, activeVideoTitle, activeVideoUrl, roadmapTitle, accountId],
  );

  const syncDisplayedCounters = useCallback(() => {
    let totalPending = 0;
    let totalSaved = 0;
    for (const bucket of bucketsRef.current.values()) {
      totalPending += bucket.unsyncedSeconds;
      totalSaved += bucket.savedMinutes;
    }
    const activeBucket = bucketsRef.current.get(activeKeyRef.current);
    const activePending = activeBucket?.unsyncedSeconds ?? 0;
    unsyncedSecondsRef.current = activePending;
    if (!isMountedRef.current) return;
    setSessionSeconds(activeBucket?.sessionSeconds ?? 0);
    setUnsyncedSeconds(activePending);
    setTotalUnsyncedSeconds(totalPending);
    setSavedMinutes(totalSaved);
  }, []);

  const commitElapsedToKey = useCallback(
    (targetKey: string, now = Date.now()) => {
      if (lastTickRef.current === null) return 0;
      const prev = lastTickRef.current;
      lastTickRef.current = now;
      const deltaSec = Math.min(5, Math.max(0, (now - prev) / 1000));
      if (deltaSec <= 0) return 0;

      const bucket = bucketsRef.current.get(targetKey);
      if (!bucket) return 0;

      if (!bucket.startedAt) {
        bucket.startedAt = new Date(prev).toISOString();
      }
      if (!bucket.accountId) return 0;
      // A stale draft may be recovered by another tab. Never append to it after
      // a long timer suspension; leave it for retry and start a fresh event.
      if (bucket.draftId && now - prev >= 10_000) {
        activeDraftIdsRef.current.delete(bucket.draftId);
        bucket.draftId = null;
        bucket.unsyncedSeconds = 0;
        bucket.startedAt = new Date(prev).toISOString();
      }
      if (bucket.draftId) {
        try {
          if (!isAppendableDraft(bucket.accountId, bucket.draftId)) {
            activeDraftIdsRef.current.delete(bucket.draftId);
            bucket.draftId = null;
            bucket.unsyncedSeconds = 0;
            bucket.startedAt = new Date(prev).toISOString();
          }
        } catch {
          if (isMountedRef.current) setStorageUnavailable(true);
          return 0;
        }
      }
      const seconds = bucket.unsyncedSeconds + deltaSec;
      const draftId = bucket.draftId ?? crypto.randomUUID();
      const event: TrackingEvent = {
        id: draftId, accountId: bucket.accountId, seconds, startedAt: bucket.startedAt!,
        updatedAt: now, sealed: false,
        roadmapId: bucket.isOwner ? bucket.roadmapId : null,
        topicId: bucket.isOwner ? bucket.topicId : null,
        notes: bucket.videoUrl ? `YouTube study: ${bucket.videoTitle} (${bucket.videoUrl})` : `YouTube study: ${bucket.fallbackTitle}`,
      };
      if (!saveTrackingEvent(event)) {
        if (isMountedRef.current) setStorageUnavailable(true);
        return 0;
      }
      if (isMountedRef.current) setStorageUnavailable(false);
      bucket.draftId = draftId;
      activeDraftIdsRef.current.add(draftId);
      bucket.unsyncedSeconds = seconds;
      bucket.sessionSeconds += deltaSec;
      syncDisplayedCounters();
      return deltaSec;
    },
    [syncDisplayedCounters],
  );

  const flushBucket = useCallback(async (key: string, minSeconds = 1, keepalive = false) => {
    const bucket = bucketsRef.current.get(key);
    if (!bucket || !bucket.accountId || !bucket.draftId || bucket.unsyncedSeconds < minSeconds || bucket.unsyncedSeconds < 1) return;
    const seconds = Math.floor(bucket.unsyncedSeconds);
    const event: TrackingEvent = {
      id: bucket.draftId, accountId: bucket.accountId, seconds, startedAt: bucket.startedAt!,
      updatedAt: Date.now(), sealed: true,
      roadmapId: bucket.isOwner ? bucket.roadmapId : null,
      topicId: bucket.isOwner ? bucket.topicId : null,
      notes: bucket.videoUrl ? `YouTube study: ${bucket.videoTitle} (${bucket.videoUrl})` : `YouTube study: ${bucket.fallbackTitle}`,
    };
    if (!saveTrackingEvent(event)) {
      if (isMountedRef.current) setStorageUnavailable(true);
      return;
    }
    if (isMountedRef.current) setStorageUnavailable(false);
    activeDraftIdsRef.current.delete(bucket.draftId);
    bucket.draftId = null;
    bucket.unsyncedSeconds = 0;
    bucket.startedAt = null;
    inFlightCountRef.current += 1;
    if (isMountedRef.current) setIsSavingTime(true);
    syncDisplayedCounters();
    try {
      const delivered = await drainTrackingQueue(bucket.accountId, activeDraftIdsRef.current, keepalive);
      if (delivered && !hasTrackingEvent(event)) bucket.savedMinutes += seconds / 60;
    } catch {
      // The sealed event remains in local storage for a later retry.
    } finally {
      inFlightCountRef.current -= 1;
      if (isMountedRef.current) setIsSavingTime(inFlightCountRef.current > 0);
      syncDisplayedCounters();
    }
  }, [syncDisplayedCounters]);

  const flushStudyTime = useCallback(
    async (minSeconds = 1, keepalive = false) => {
      if (isPlaying && trackingActiveRef.current) {
        commitElapsedToKey(activeKeyRef.current);
      }
      const keysToFlush = Array.from(bucketsRef.current.entries())
        .filter(([, bucket]) => !bucket.inFlight && bucket.unsyncedSeconds >= minSeconds)
        .map(([key]) => key);
      if (keysToFlush.length === 0) return;
      await Promise.all(keysToFlush.map((key) => flushBucket(key, minSeconds, keepalive)));
    },
    [commitElapsedToKey, flushBucket, isPlaying],
  );

  useEffect(() => {
    if (trackingActiveRef.current && !trackingActive) {
      if (lastTickRef.current !== null) commitElapsedToKey(activeKeyRef.current);
      lastTickRef.current = null;
      void flushBucket(activeKeyRef.current, 1);
    }
    trackingActiveRef.current = trackingActive;
  }, [trackingActive, commitElapsedToKey, flushBucket]);

  // Reset selected topic when switching to a different roadmap
  useEffect(() => {
    if (prevRoadmapIdRef.current !== roadmapId) {
      prevRoadmapIdRef.current = roadmapId;
      setSelectedTopicId(initialTopicId);
    }
  }, [roadmapId, initialTopicId]);

  // Switch active context bucket safely while committing and flushing the prior bucket
  useEffect(() => {
    const previousKey = activeKeyRef.current;
    if (previousKey !== activeKey) {
      if (lastTickRef.current !== null && trackingActiveRef.current) {
        commitElapsedToKey(previousKey);
      }
      lastTickRef.current = isPlaying && trackingActiveRef.current ? Date.now() : null;
      const prevBucket = bucketsRef.current.get(previousKey);
      if (prevBucket && prevBucket.unsyncedSeconds >= 1) {
        void flushBucket(previousKey, 1, false);
      }
      activeKeyRef.current = activeKey;
    }

    ensureBucket(activeKey, {
      roadmapId,
      isOwner,
      topicId: activeTopicId,
      videoTitle: activeVideoTitle,
      videoUrl: activeVideoUrl,
      fallbackTitle: roadmapTitle,
    });
    syncDisplayedCounters();
  }, [
    activeKey,
    roadmapId,
    isOwner,
    activeTopicId,
    activeVideoTitle,
    activeVideoUrl,
    roadmapTitle,
    isPlaying,
    commitElapsedToKey,
    ensureBucket,
    flushBucket,
    syncDisplayedCounters,
  ]);

  const clearHandshakeTimer = useCallback(() => {
    if (handshakeTimerRef.current !== null) {
      window.clearInterval(handshakeTimerRef.current);
      handshakeTimerRef.current = null;
    }
  }, []);

  useEffect(() => {
    if (!isPlayerLoaded) {
      if (lastTickRef.current !== null && trackingActiveRef.current) {
        commitElapsedToKey(activeKeyRef.current);
      }
      setIsPlaying(false);
      lastTickRef.current = null;
      clearHandshakeTimer();
      return;
    }

    const handleMessage = (event: MessageEvent) => {
      if (!YOUTUBE_MESSAGE_ORIGINS.has(event.origin)) return;
      if (iframeRef.current?.contentWindow && event.source !== iframeRef.current.contentWindow) {
        return;
      }

      const state = parseYouTubePlayerState(event.data);
      if (state === null) return;

      clearHandshakeTimer();
      if (state === YOUTUBE_PLAYER_STATE.PLAYING) {
        const now = Date.now();
        const bucket = ensureBucket(activeKeyRef.current);
        if (!bucket.startedAt && trackingActiveRef.current) {
          bucket.startedAt = new Date(now).toISOString();
        }
        setIsPlaying(true);
        if (!lastTickRef.current && document.visibilityState === 'visible') lastTickRef.current = now;
      } else {
        if (lastTickRef.current !== null && trackingActiveRef.current) {
          commitElapsedToKey(activeKeyRef.current);
        }
        setIsPlaying(false);
        lastTickRef.current = null;
        const activeBucket = bucketsRef.current.get(activeKeyRef.current);
        if (activeBucket && activeBucket.unsyncedSeconds >= 1) {
          void flushBucket(activeKeyRef.current, 1, false);
        }
      }
    };

    window.addEventListener('message', handleMessage);
    return () => {
      window.removeEventListener('message', handleMessage);
      clearHandshakeTimer();
    };
  }, [isPlayerLoaded, clearHandshakeTimer, commitElapsedToKey, ensureBucket, flushBucket]);

  useEffect(() => {
    if (!isPlayerLoaded || !isPlaying || !trackingActive) {
      if (lastTickRef.current !== null && !trackingActive) {
        lastTickRef.current = null;
      }
      return;
    }

    if (!lastTickRef.current && document.visibilityState === 'visible') lastTickRef.current = Date.now();
    const timer = window.setInterval(() => {
      if (document.visibilityState !== 'visible') { lastTickRef.current = null; return; }
      const targetKey = activeKeyRef.current;
      if (lastTickRef.current === null) { lastTickRef.current = Date.now(); return; }
      ensureBucket(targetKey);
      commitElapsedToKey(targetKey);

      const bucket = bucketsRef.current.get(targetKey);
      if (bucket && bucket.unsyncedSeconds >= 60) {
        void flushBucket(targetKey, 60, false);
      }
    }, 1000);

    return () => window.clearInterval(timer);
  }, [isPlayerLoaded, isPlaying, trackingActive, ensureBucket, commitElapsedToKey, flushBucket]);

  useEffect(() => {
    const flushAllOnExit = () => {
      if (lastTickRef.current !== null && trackingActiveRef.current) {
        commitElapsedToKey(activeKeyRef.current);
      }
      const keys = Array.from(bucketsRef.current.entries())
        .filter(([, bucket]) => !bucket.inFlight && bucket.unsyncedSeconds >= 1)
        .map(([key]) => key);
      for (const key of keys) {
        void flushBucket(key, 1, true);
      }
    };
    const onVisibility = () => {
      if (document.visibilityState === 'hidden') { flushAllOnExit(); lastTickRef.current = null; }
      else if (trackingActiveRef.current && isPlaying) lastTickRef.current = Date.now();
    };

    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('pagehide', flushAllOnExit);
    return () => {
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('pagehide', flushAllOnExit);
      flushAllOnExit();
    };
  }, [commitElapsedToKey, flushBucket, isPlaying]);

  const sendYouTubeListeningHandshake = useCallback(() => {
    const target = iframeRef.current?.contentWindow;
    if (!target) return;
    target.postMessage(
      JSON.stringify({ event: 'listening', id: 'roadcode-yt-player', channel: 'widget' }),
      'https://www.youtube-nocookie.com',
    );
    target.postMessage(
      JSON.stringify({
        event: 'command',
        func: 'addEventListener',
        args: ['onStateChange'],
        id: 'roadcode-yt-player',
        channel: 'widget',
      }),
      'https://www.youtube-nocookie.com',
    );
  }, []);

  const handleIframeLoad = useCallback(() => {
    sendYouTubeListeningHandshake();
    clearHandshakeTimer();
    let attempts = 0;
    handshakeTimerRef.current = window.setInterval(() => {
      attempts += 1;
      sendYouTubeListeningHandshake();
      if (attempts >= 6) {
        clearHandshakeTimer();
      }
    }, 500);
  }, [sendYouTubeListeningHandshake, clearHandshakeTimer]);

  const trackedEmbedUrl = useMemo(() => {
    if (!activePreview) return null;
    const origin = typeof window !== 'undefined' ? window.location.origin : undefined;
    return (
      buildYouTubeEmbedUrl(activePreview.parsed.videoId, activePreview.parsed.playlistId, {
        enableJsApi: true,
        origin,
      }) ?? activePreview.parsed.embedUrl
    );
  }, [activePreview]);

  return {
    trackingEnabled,
    setTrackingEnabled,
    selectedTopicId,
    setSelectedTopicId,
    isPlaying,
    setIsPlaying,
    sessionSeconds,
    unsyncedSeconds,
    totalUnsyncedSeconds,
    unsyncedSecondsRef,
    savedMinutes,
    isSavingTime,
    storageUnavailable,
    iframeRef,
    trackingActive,
    flushStudyTime,
    handleIframeLoad,
    trackedEmbedUrl,
  };
}
