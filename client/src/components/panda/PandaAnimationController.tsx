import { useQuery } from '@tanstack/react-query';
import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { useLocation } from 'react-router-dom';
import { useAuth } from '../../hooks/useAuth';
import { apiRequest } from '../../lib/api';
import { dispatchBambooCelebrate } from '../bamboo-jungle/preferences';
import { buildPandaMessage, getContextualIdleMessage } from './pandaMessages';
import { playPandaSound } from './pandaSounds';
import {
  DEFAULT_PANDA_PREFERENCES,
  PANDA_PREFS_STORAGE_KEY,
  PANDA_SEEN_EVENTS_STORAGE_KEY,
  PANDA_STATE_DURATION_MS,
  PANDA_STATE_PRIORITY,
  type PandaEventPayload,
  type PandaEventType,
  type PandaMessage,
  type PandaMoodState,
  type PandaPreferences,
  type PandaProgressSnapshot,
} from './types';

function loadPreferences(): PandaPreferences {
  if (typeof window === 'undefined') return DEFAULT_PANDA_PREFERENCES;
  try {
    const raw = window.localStorage.getItem(PANDA_PREFS_STORAGE_KEY);
    if (!raw) return DEFAULT_PANDA_PREFERENCES;
    const parsed = JSON.parse(raw) as Partial<PandaPreferences>;
    return {
      enabled: typeof parsed.enabled === 'boolean' ? parsed.enabled : true,
      minimized: typeof parsed.minimized === 'boolean' ? parsed.minimized : false,
      soundEnabled: typeof parsed.soundEnabled === 'boolean' ? parsed.soundEnabled : false,
      animationsEnabled:
        typeof parsed.animationsEnabled === 'boolean' ? parsed.animationsEnabled : true,
      inactivityMinutes:
        typeof parsed.inactivityMinutes === 'number' && parsed.inactivityMinutes >= 0.5
          ? parsed.inactivityMinutes
          : DEFAULT_PANDA_PREFERENCES.inactivityMinutes,
    };
  } catch {
    return DEFAULT_PANDA_PREFERENCES;
  }
}

function loadSeenEvents(): Set<string> {
  if (typeof window === 'undefined') return new Set();
  try {
    const raw = window.sessionStorage.getItem(PANDA_SEEN_EVENTS_STORAGE_KEY);
    if (!raw) return new Set();
    const parsed = JSON.parse(raw);
    return new Set(Array.isArray(parsed) ? parsed.filter((x) => typeof x === 'string') : []);
  } catch {
    return new Set();
  }
}

function saveSeenEvents(seen: Set<string>): void {
  if (typeof window === 'undefined') return;
  try {
    const arr = Array.from(seen).slice(-120);
    window.sessionStorage.setItem(PANDA_SEEN_EVENTS_STORAGE_KEY, JSON.stringify(arr));
  } catch {
    // Ignore storage quota errors
  }
}

function isUserTyping(): boolean {
  if (typeof document === 'undefined') return false;
  const el = document.activeElement as HTMLElement | null;
  if (!el) return false;
  const tag = el.tagName?.toLowerCase();
  return tag === 'input' || tag === 'textarea' || el.isContentEditable;
}

export function mapEventToState(type: PandaEventType): PandaMoodState {
  switch (type) {
    case 'LOGIN':
    case 'ROADMAP_STARTED':
      return 'EXCITED';
    case 'OPEN_DASHBOARD':
    case 'TOPIC_COMPLETED':
      return 'HAPPY';
    case 'MILESTONE_5':
    case 'ROADMAP_COMPLETED':
      return 'CELEBRATING';
    case 'STREAK_MISSED':
      return 'ENCOURAGING';
    case 'INACTIVE':
      return 'SLEEPING';
    case 'WAKE_UP':
      return 'WAKING_UP';
  }
}

interface PandaControllerValue {
  mood: PandaMoodState;
  activeMessage: PandaMessage | null;
  badge: string | null;
  panelOpen: boolean;
  setPanelOpen: (open: boolean) => void;
  dismissMessage: () => void;
  preferences: PandaPreferences;
  updatePreferences: (patch: Partial<PandaPreferences>) => void;
  progress: PandaProgressSnapshot | null;
  triggerEvent: (event: PandaEventPayload) => void;
  getIdlePrompt: () => string;
}

const PandaContext = createContext<PandaControllerValue | null>(null);

export function PandaMascotProvider({ children }: { children: React.ReactNode }) {
  const { user } = useAuth();
  const location = useLocation();

  const [preferences, setPreferences] = useState<PandaPreferences>(loadPreferences);
  const [mood, setMood] = useState<PandaMoodState>('IDLE');
  const [activeMessage, setActiveMessage] = useState<PandaMessage | null>(null);
  const [badge, setBadge] = useState<string | null>(null);
  const [panelOpen, setPanelOpen] = useState(false);

  const moodRef = useRef<PandaMoodState>('IDLE');
  moodRef.current = mood;

  const seenEventsRef = useRef<Set<string>>(loadSeenEvents());
  const revertTimerRef = useRef<number | null>(null);
  const inactivityTimerRef = useRef<number | null>(null);
  const lastUserIdRef = useRef<string | null>(null);

  // Persist preferences
  const updatePreferences = useCallback((patch: Partial<PandaPreferences>) => {
    setPreferences((prev) => {
      const next = { ...prev, ...patch };
      try {
        window.localStorage.setItem(PANDA_PREFS_STORAGE_KEY, JSON.stringify(next));
      } catch {
        // Ignore storage errors
      }
      return next;
    });
  }, []);

  // Fetch real learning progress only when authenticated
  const overviewQuery = useQuery({
    queryKey: ['analytics', 'overview'],
    queryFn: () => apiRequest<PandaProgressSnapshot>('/analytics/overview'),
    enabled: Boolean(user),
    staleTime: 60_000,
  });

  const progress = user ? overviewQuery.data ?? null : null;
  const progressRef = useRef<PandaProgressSnapshot | null>(null);
  progressRef.current = progress;

  const clearRevertTimer = useCallback(() => {
    if (revertTimerRef.current !== null) {
      window.clearTimeout(revertTimerRef.current);
      revertTimerRef.current = null;
    }
  }, []);

  const dismissMessage = useCallback(() => {
    setActiveMessage(null);
  }, []);

  const triggerEvent = useCallback(
    (event: PandaEventPayload) => {
      if (!preferences.enabled) return;

      // Prevent duplicate triggers for the same event key
      if (event.dedupeKey) {
        if (seenEventsRef.current.has(event.dedupeKey)) {
          return;
        }
        seenEventsRef.current.add(event.dedupeKey);
        saveSeenEvents(seenEventsRef.current);
      }

      const nextState = mapEventToState(event.type);
      const currentPriority = PANDA_STATE_PRIORITY[moodRef.current];
      const nextPriority = PANDA_STATE_PRIORITY[nextState];

      // Don't let lower-priority events clobber an active celebration
      if (nextPriority < currentPriority && moodRef.current !== 'SLEEPING') {
        return;
      }

      // Respect typing focus for non-celebration popups
      const shouldShowBubble =
        event.type === 'ROADMAP_COMPLETED' ||
        event.type === 'MILESTONE_5' ||
        event.type === 'INACTIVE' ||
        !isUserTyping();

      clearRevertTimer();
      setMood(nextState);
      moodRef.current = nextState;

      const msg = buildPandaMessage(event, progressRef.current);
      if (shouldShowBubble) {
        setActiveMessage(msg);
      }
      setBadge(event.type === 'ROADMAP_COMPLETED' || event.type === 'MILESTONE_5' ? msg.badge ?? null : null);

      playPandaSound(nextState, preferences.soundEnabled);

      if (
        event.type === 'TOPIC_COMPLETED' ||
        event.type === 'MILESTONE_5' ||
        event.type === 'ROADMAP_COMPLETED'
      ) {
        dispatchBambooCelebrate();
      }

      const duration = PANDA_STATE_DURATION_MS[nextState];
      if (duration) {
        revertTimerRef.current = window.setTimeout(() => {
          setMood('IDLE');
          moodRef.current = 'IDLE';
          setBadge(null);
          setActiveMessage((curr) => (curr?.id === msg.id ? null : curr));
        }, duration);
      }
    },
    [clearRevertTimer, preferences.enabled, preferences.soundEnabled],
  );

  // Trigger greeting on login / session transition
  useEffect(() => {
    const userId = user?.id ?? null;
    if (userId && lastUserIdRef.current !== userId) {
      const todayKey = new Date().toISOString().slice(0, 10);
      triggerEvent({
        type: 'LOGIN',
        dedupeKey: `login:${userId}:${todayKey}`,
        userName: user?.name || user?.username,
      });
    }
    lastUserIdRef.current = userId;
  }, [user?.id, user?.name, user?.username, triggerEvent]);

  // Trigger warm welcome when visiting dashboard
  useEffect(() => {
    if (!user || location.pathname !== '/dashboard') return;
    const todayKey = new Date().toISOString().slice(0, 10);
    triggerEvent({
      type: 'OPEN_DASHBOARD',
      dedupeKey: `dashboard:${user.id}:${todayKey}`,
      userName: user.name || user.username,
    });
  }, [location.pathname, user, triggerEvent]);

  // Detect genuine streak loss once real analytics load
  useEffect(() => {
    if (!user || !progress) return;
    if (progress.longestStreakDays > 0 && progress.currentStreakDays === 0) {
      const todayKey = new Date().toISOString().slice(0, 10);
      // Slight delay so it doesn't collide immediately with login greeting
      const t = window.setTimeout(() => {
        if (moodRef.current === 'IDLE') {
          triggerEvent({
            type: 'STREAK_MISSED',
            dedupeKey: `streak-missed:${user.id}:${todayKey}`,
          });
        }
      }, 4800);
      return () => window.clearTimeout(t);
    }
  }, [user, progress, triggerEvent]);

  // Inactivity timer -> SLEEPING; return activity -> WAKING_UP
  useEffect(() => {
    if (!preferences.enabled) return;
    const timeoutMs = Math.max(30_000, preferences.inactivityMinutes * 60_000);

    const scheduleSleep = () => {
      if (inactivityTimerRef.current !== null) {
        window.clearTimeout(inactivityTimerRef.current);
      }
      inactivityTimerRef.current = window.setTimeout(() => {
        if (moodRef.current === 'IDLE') {
          triggerEvent({ type: 'INACTIVE' });
        }
      }, timeoutMs);
    };

    const handleActivity = () => {
      if (moodRef.current === 'SLEEPING') {
        triggerEvent({ type: 'WAKE_UP' });
      }
      scheduleSleep();
    };

    scheduleSleep();
    const events: Array<keyof WindowEventMap> = ['pointerdown', 'keydown', 'scroll'];
    for (const evt of events) {
      window.addEventListener(evt, handleActivity, { passive: true });
    }

    return () => {
      if (inactivityTimerRef.current !== null) {
        window.clearTimeout(inactivityTimerRef.current);
      }
      for (const evt of events) {
        window.removeEventListener(evt, handleActivity);
      }
    };
  }, [preferences.enabled, preferences.inactivityMinutes, triggerEvent]);

  useEffect(() => () => clearRevertTimer(), [clearRevertTimer]);

  const getIdlePrompt = useCallback(
    () => getContextualIdleMessage(progressRef.current),
    [],
  );

  const value = useMemo<PandaControllerValue>(
    () => ({
      mood,
      activeMessage,
      badge,
      panelOpen,
      setPanelOpen,
      dismissMessage,
      preferences,
      updatePreferences,
      progress,
      triggerEvent,
      getIdlePrompt,
    }),
    [
      mood,
      activeMessage,
      badge,
      panelOpen,
      dismissMessage,
      preferences,
      updatePreferences,
      progress,
      triggerEvent,
      getIdlePrompt,
    ],
  );

  return <PandaContext.Provider value={value}>{children}</PandaContext.Provider>;
}

export function usePandaMascot() {
  const ctx = useContext(PandaContext);
  if (!ctx) {
    throw new Error('usePandaMascot must be used within PandaMascotProvider');
  }
  return ctx;
}
