import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { apiRequest } from '../../../lib/api';
import { queryClient } from '../../../lib/queryClient';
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

interface UseYouTubePlaybackTrackerOptions {
  roadmapId: string;
  roadmapTitle: string;
  isOwner: boolean;
  trackStudyTime: boolean;
  isPlayerLoaded: boolean;
  activePreview: ActiveYouTubePreview | null;
  initialTopicId?: string;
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
  const [trackingEnabled, setTrackingEnabled] = useState(true);
  const [selectedTopicId, setSelectedTopicId] = useState(initialTopicId);
  const [isPlaying, setIsPlaying] = useState(false);
  const [sessionSeconds, setSessionSeconds] = useState(0);
  const [unsyncedSeconds, setUnsyncedSeconds] = useState(0);
  const [savedMinutes, setSavedMinutes] = useState(0);
  const [isSavingTime, setIsSavingTime] = useState(false);

  const iframeRef = useRef<HTMLIFrameElement | null>(null);
  const handshakeTimerRef = useRef<number | null>(null);
  const lastTickRef = useRef<number | null>(null);
  const sessionStartedAtRef = useRef<string | null>(null);
  const unsyncedSecondsRef = useRef(0);
  const isFlushingRef = useRef(false);
  const activePreviewRef = useRef<ActiveYouTubePreview | null>(null);
  const selectedTopicIdRef = useRef('');
  const trackingActive = trackStudyTime && trackingEnabled;
  const trackingActiveRef = useRef(trackingActive);

  useEffect(() => {
    activePreviewRef.current = activePreview;
  }, [activePreview]);

  useEffect(() => {
    selectedTopicIdRef.current = selectedTopicId;
  }, [selectedTopicId]);

  useEffect(() => {
    trackingActiveRef.current = trackingActive;
  }, [trackingActive]);

  const flushStudyTime = useCallback(
    async (minSeconds = 60, keepalive = false) => {
      if (!trackingActiveRef.current || isFlushingRef.current) return;
      const pending = unsyncedSecondsRef.current;
      if (pending < minSeconds) return;

      const minutesToLog = Math.max(1, Math.floor(pending >= 60 ? pending / 60 : 1));
      const secondsConsumed = pending >= 60 ? minutesToLog * 60 : pending;
      const preview = activePreviewRef.current;
      const startedAt =
        sessionStartedAtRef.current || new Date(Date.now() - secondsConsumed * 1000).toISOString();
      const endedAt = new Date().toISOString();

      isFlushingRef.current = true;
      setIsSavingTime(true);
      unsyncedSecondsRef.current = Math.max(0, pending - secondsConsumed);
      setUnsyncedSeconds(unsyncedSecondsRef.current);
      sessionStartedAtRef.current = unsyncedSecondsRef.current > 0 ? endedAt : null;

      try {
        const payload = {
          roadmapId: isOwner ? roadmapId : null,
          topicId: isOwner && selectedTopicIdRef.current ? selectedTopicIdRef.current : null,
          startedAt,
          endedAt,
          durationMinutes: minutesToLog,
          notes: preview
            ? `YouTube study: ${preview.title} (${preview.parsed.canonicalWatchUrl})`
            : `YouTube study: ${roadmapTitle}`,
          completed: true,
        };
        await apiRequest('/study-sessions', {
          method: 'POST',
          body: JSON.stringify(payload),
          ...(keepalive ? { keepalive: true } : {}),
        });
        setSavedMinutes((prev) => prev + minutesToLog);
        queryClient.invalidateQueries({ queryKey: ['study-sessions'] });
        queryClient.invalidateQueries({ queryKey: ['analytics'] });
        if (isOwner) {
          queryClient.invalidateQueries({ queryKey: ['roadmaps'] });
          queryClient.invalidateQueries({ queryKey: ['roadmap', roadmapId] });
        }
      } catch {
        // Restore unsynced seconds so playback time can retry on the next sync
        unsyncedSecondsRef.current += secondsConsumed;
        setUnsyncedSeconds(unsyncedSecondsRef.current);
      } finally {
        isFlushingRef.current = false;
        setIsSavingTime(false);
      }
    },
    [isOwner, roadmapId, roadmapTitle],
  );

  const clearHandshakeTimer = useCallback(() => {
    if (handshakeTimerRef.current !== null) {
      window.clearInterval(handshakeTimerRef.current);
      handshakeTimerRef.current = null;
    }
  }, []);

  useEffect(() => {
    if (!isPlayerLoaded) {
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
        setIsPlaying(true);
        if (!lastTickRef.current) lastTickRef.current = Date.now();
        if (!sessionStartedAtRef.current) sessionStartedAtRef.current = new Date().toISOString();
      } else {
        setIsPlaying(false);
        lastTickRef.current = null;
      }
    };

    window.addEventListener('message', handleMessage);
    return () => {
      window.removeEventListener('message', handleMessage);
      clearHandshakeTimer();
    };
  }, [isPlayerLoaded, clearHandshakeTimer]);

  useEffect(() => {
    if (!isPlayerLoaded || !isPlaying || !trackingActive) {
      lastTickRef.current = null;
      return;
    }

    if (!lastTickRef.current) lastTickRef.current = Date.now();
    const timer = window.setInterval(() => {
      const now = Date.now();
      const prev = lastTickRef.current ?? now;
      lastTickRef.current = now;
      const deltaSec = Math.min(5, Math.max(0, (now - prev) / 1000));
      if (deltaSec <= 0) return;

      unsyncedSecondsRef.current += deltaSec;
      setUnsyncedSeconds(unsyncedSecondsRef.current);
      setSessionSeconds((s) => s + deltaSec);

      if (unsyncedSecondsRef.current >= 60) {
        void flushStudyTime(60, false);
      }
    }, 1000);

    return () => window.clearInterval(timer);
  }, [isPlayerLoaded, isPlaying, trackingActive, flushStudyTime]);

  useEffect(() => {
    const flushOnExit = () => {
      if (unsyncedSecondsRef.current >= 30) {
        void flushStudyTime(30, true);
      }
    };
    const onVisibility = () => {
      if (document.visibilityState === 'hidden') flushOnExit();
    };

    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('pagehide', flushOnExit);
    return () => {
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('pagehide', flushOnExit);
      flushOnExit();
    };
  }, [flushStudyTime]);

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
    unsyncedSecondsRef,
    savedMinutes,
    isSavingTime,
    iframeRef,
    trackingActive,
    flushStudyTime,
    handleIframeLoad,
    trackedEmbedUrl,
  };
}
